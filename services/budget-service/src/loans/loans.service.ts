import { Injectable } from '@nestjs/common';
import { AppError, ERROR_CODES } from '@kbuddy/utilities';
import { LOAN_ACCOUNT_TYPES } from '@kbuddy/types';
import type { Account, Loan, LoanScheduleEntry } from '@kbuddy/types';
import { AccessService, FinanceApi } from '../budget/access.service.js';
import { PrismaService } from '../prisma.service.js';
import type { Loan as LoanRow, LoanScheduleEntry as EntryRow } from '../generated/prisma/client.js';
import type { CreateLoanDto, UpdateLoanDto } from './loans.dto.js';

const emptyToNull = (value: string | null | undefined) =>
  typeof value === 'string' && value.trim() === '' ? null : (value ?? null);

const num = (value: bigint | number | null | undefined): number => Number(value ?? 0);
const day = (value: Date | null | undefined): string | null =>
  value ? value.toISOString().slice(0, 10) : null;

interface ScheduleLine {
  installmentNo: number;
  dueOn: Date;
  principalMinor: number;
  interestMinor: number;
  totalMinor: number;
}

/** Adds months to an ISO date, clamping the day to the target month's length. */
function addMonthsClamped(date: Date, months: number): Date {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + months;
  const target = new Date(Date.UTC(year, month, 1));
  const daysInMonth = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(date.getUTCDate(), daysInMonth));
  return target;
}

/**
 * Standard amortizing schedule in minor units. The final installment absorbs
 * rounding drift so the balance always lands on zero.
 */
export function buildLoanSchedule(
  principalMinor: number,
  interestRateBps: number,
  termMonths: number,
  startDate: string,
): { emiMinor: number; entries: ScheduleLine[] } {
  const monthlyRate = interestRateBps / 10_000 / 12;
  let emiMinor: number;
  if (monthlyRate === 0) {
    emiMinor = Math.round(principalMinor / termMonths);
  } else {
    const factor = Math.pow(1 + monthlyRate, termMonths);
    emiMinor = Math.round((principalMinor * monthlyRate * factor) / (factor - 1));
  }
  emiMinor = Math.max(emiMinor, 1);

  const start = new Date(`${startDate}T00:00:00.000Z`);
  const entries: ScheduleLine[] = [];
  let balance = principalMinor;
  for (let i = 1; i <= termMonths; i++) {
    const interestMinor = Math.round(balance * monthlyRate);
    let principalPart = emiMinor - interestMinor;
    let totalMinor = emiMinor;
    if (i === termMonths || principalPart >= balance) {
      principalPart = balance;
      totalMinor = balance + interestMinor;
    }
    balance -= principalPart;
    entries.push({
      installmentNo: i,
      dueOn: addMonthsClamped(start, i - 1),
      principalMinor: principalPart,
      interestMinor,
      totalMinor,
    });
  }
  return { emiMinor, entries };
}

const toEntry = (row: EntryRow): LoanScheduleEntry => ({
  installmentNo: row.installmentNo,
  dueOn: day(row.dueOn)!,
  principalMinor: num(row.principalMinor),
  interestMinor: num(row.interestMinor),
  totalMinor: num(row.totalMinor),
  paidAt: row.paidAt ? row.paidAt.toISOString() : null,
  paidFromAccountId: row.paidFromAccountId,
  transactionId: row.transactionId,
});

const toLoan = (row: LoanRow & { entries: EntryRow[] }): Loan => ({
  id: row.id,
  workspaceId: row.workspaceId,
  accountId: row.accountId,
  name: row.name,
  loanType: (row.loanType as Loan['loanType']) ?? null,
  lenderName: row.lenderName,
  notes: row.notes,
  principalMinor: num(row.principalMinor),
  interestRateBps: row.interestRateBps,
  termMonths: row.termMonths,
  emiMinor: num(row.emiMinor),
  startDate: day(row.startDate)!,
  currency: row.currency,
  defaultPaidFromAccountId: row.defaultPaidFromAccountId,
  schedule: row.entries
    .slice()
    .sort((a, b) => a.installmentNo - b.installmentNo)
    .map(toEntry),
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

@Injectable()
export class LoansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly finance: FinanceApi,
  ) {}

  private async requireWorkspace(orgId: string, workspaceId: string, accessToken: string) {
    await this.access.requireWorkspace(orgId, workspaceId, accessToken);
  }

  private async requireLoanAccount(
    orgId: string,
    workspaceId: string,
    accessToken: string,
    accountId: string,
  ): Promise<Account> {
    const accounts = await this.finance.accounts(orgId, workspaceId, accessToken);
    const account = accounts.find((a) => a.id === accountId && a.isActive);
    if (!account) throw AppError.notFound('Account');
    if (!LOAN_ACCOUNT_TYPES.includes(account.type as (typeof LOAN_ACCOUNT_TYPES)[number])) {
      throw AppError.badRequest(
        ERROR_CODES.VALIDATION_FAILED,
        `Loans require a loan, credit line or mortgage account — "${account.name}" is ${account.type}`,
      );
    }
    return account;
  }

  async listLoans(orgId: string, workspaceId: string, accessToken: string): Promise<Loan[]> {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    const rows = await this.prisma.loan.findMany({
      where: { workspaceId },
      include: { entries: true },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toLoan);
  }

  async createLoan(
    orgId: string,
    workspaceId: string,
    accessToken: string,
    input: CreateLoanDto,
  ): Promise<Loan> {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    const account = await this.requireLoanAccount(orgId, workspaceId, accessToken, input.accountId);
    const existing = await this.prisma.loan.findUnique({
      where: { workspaceId_accountId: { workspaceId, accountId: account.id } },
    });
    if (existing) {
      throw AppError.conflict(
        ERROR_CODES.BUDGET_PERIOD_CONFLICT,
        'This account already has a loan schedule',
      );
    }
    const { emiMinor, entries } = buildLoanSchedule(
      input.principalMinor,
      input.interestRateBps,
      input.termMonths,
      input.startDate,
    );
    const row = await this.prisma.loan.create({
      data: {
        workspaceId,
        accountId: account.id,
        name: input.name,
        loanType: input.loanType ?? null,
        lenderName: emptyToNull(input.lenderName),
        notes: emptyToNull(input.notes),
        principalMinor: BigInt(input.principalMinor),
        interestRateBps: input.interestRateBps,
        termMonths: input.termMonths,
        emiMinor: BigInt(emiMinor),
        startDate: new Date(`${input.startDate}T00:00:00.000Z`),
        currency: account.currency,
        defaultPaidFromAccountId: input.defaultPaidFromAccountId ?? null,
        entries: {
          create: entries.map((entry) => ({
            installmentNo: entry.installmentNo,
            dueOn: entry.dueOn,
            principalMinor: BigInt(entry.principalMinor),
            interestMinor: BigInt(entry.interestMinor),
            totalMinor: BigInt(entry.totalMinor),
          })),
        },
      },
      include: { entries: true },
    });
    return toLoan(row);
  }

  async updateLoan(
    orgId: string,
    workspaceId: string,
    loanId: string,
    accessToken: string,
    input: UpdateLoanDto,
  ): Promise<Loan> {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    const existing = await this.prisma.loan.findFirst({
      where: { id: loanId, workspaceId },
      include: { entries: true },
    });
    if (!existing) throw AppError.notFound('Loan');

    const accountId = input.accountId ?? existing.accountId;
    let currency = existing.currency;
    if (input.accountId !== undefined) {
      const account = await this.requireLoanAccount(orgId, workspaceId, accessToken, accountId);
      currency = account.currency;
      const clash = await this.prisma.loan.findFirst({
        where: { workspaceId, accountId, id: { not: loanId } },
      });
      if (clash) {
        throw AppError.conflict(
          ERROR_CODES.BUDGET_PERIOD_CONFLICT,
          'This account already has a loan schedule',
        );
      }
    }

    const principalMinor = input.principalMinor ?? num(existing.principalMinor);
    const interestRateBps = input.interestRateBps ?? existing.interestRateBps;
    const termMonths = input.termMonths ?? existing.termMonths;
    const startDate = input.startDate ?? day(existing.startDate)!;
    const scheduleChanged =
      input.principalMinor !== undefined ||
      input.interestRateBps !== undefined ||
      input.termMonths !== undefined ||
      input.startDate !== undefined;

    // Paid installments keep their payment state when the schedule is regenerated,
    // matched by installment number.
    const paidByInstallment = new Map(
      existing.entries
        .filter((e) => e.paidAt)
        .map((e) => [
          e.installmentNo,
          {
            paidAt: e.paidAt,
            paidFromAccountId: e.paidFromAccountId,
            transactionId: e.transactionId,
          },
        ]),
    );
    const { emiMinor, entries } = scheduleChanged
      ? buildLoanSchedule(principalMinor, interestRateBps, termMonths, startDate)
      : { emiMinor: num(existing.emiMinor), entries: [] };

    const row = await this.prisma.$transaction(async (tx) => {
      if (scheduleChanged) {
        await tx.loanScheduleEntry.deleteMany({ where: { loanId } });
      }
      return tx.loan.update({
        where: { id: loanId },
        data: {
          accountId,
          currency,
          ...(input.name !== undefined && { name: input.name }),
          ...(input.loanType !== undefined && { loanType: input.loanType }),
          ...(input.lenderName !== undefined && { lenderName: emptyToNull(input.lenderName) }),
          ...(input.notes !== undefined && { notes: emptyToNull(input.notes) }),
          ...(input.defaultPaidFromAccountId !== undefined && {
            defaultPaidFromAccountId: input.defaultPaidFromAccountId,
          }),
          ...(scheduleChanged && {
            principalMinor: BigInt(principalMinor),
            interestRateBps,
            termMonths,
            emiMinor: BigInt(emiMinor),
            startDate: new Date(`${startDate}T00:00:00.000Z`),
            entries: {
              create: entries.map((entry) => ({
                installmentNo: entry.installmentNo,
                dueOn: entry.dueOn,
                principalMinor: BigInt(entry.principalMinor),
                interestMinor: BigInt(entry.interestMinor),
                totalMinor: BigInt(entry.totalMinor),
                paidAt: paidByInstallment.get(entry.installmentNo)?.paidAt ?? null,
                paidFromAccountId:
                  paidByInstallment.get(entry.installmentNo)?.paidFromAccountId ?? null,
                transactionId: paidByInstallment.get(entry.installmentNo)?.transactionId ?? null,
              })),
            },
          }),
        },
        include: { entries: true },
      });
    });
    return toLoan(row);
  }

  async deleteLoan(orgId: string, workspaceId: string, loanId: string, accessToken: string) {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    const existing = await this.prisma.loan.findFirst({ where: { id: loanId, workspaceId } });
    if (!existing) throw AppError.notFound('Loan');
    await this.prisma.loan.delete({ where: { id: loanId } });
  }

  async setInstallmentPaid(
    orgId: string,
    workspaceId: string,
    loanId: string,
    installmentNo: number,
    accessToken: string,
    paid: boolean,
    paidFromAccountId?: string,
    paidOn?: string,
  ): Promise<Loan> {
    await this.requireWorkspace(orgId, workspaceId, accessToken);
    const loan = await this.prisma.loan.findFirst({
      where: { id: loanId, workspaceId },
      include: { entries: true },
    });
    if (!loan) throw AppError.notFound('Loan');
    const entry = loan.entries.find((e) => e.installmentNo === installmentNo);
    if (!entry) throw AppError.notFound('Installment');

    const alreadyPaid = entry.paidAt !== null;
    if (paid === alreadyPaid) {
      const row = await this.prisma.loan.findUniqueOrThrow({
        where: { id: loanId },
        include: { entries: true },
      });
      return toLoan(row);
    }

    if (paid) {
      if (!paidFromAccountId) {
        throw AppError.badRequest(
          ERROR_CODES.VALIDATION_FAILED,
          'paidFromAccountId is required to record a loan payment',
        );
      }
      const accounts = await this.finance.accounts(orgId, workspaceId, accessToken);
      const funding = accounts.find((a) => a.id === paidFromAccountId && a.isActive);
      if (!funding) throw AppError.notFound('Account');
      if (funding.id === loan.accountId) {
        throw AppError.badRequest(
          ERROR_CODES.VALIDATION_FAILED,
          'Payments must come from a different account than the loan account',
        );
      }
      if (funding.currency !== loan.currency) {
        throw AppError.badRequest(
          ERROR_CODES.VALIDATION_FAILED,
          `Payment account currency ${funding.currency} does not match loan currency ${loan.currency}`,
        );
      }
      // The loan account carries a negative balance (amount owed); the transfer
      // moves it toward zero while debiting the funding account.
      const tx = await this.finance.createTransaction(orgId, workspaceId, accessToken, {
        accountId: funding.id,
        transferAccountId: loan.accountId,
        type: 'transfer',
        amountMinor: num(entry.totalMinor),
        currency: loan.currency,
        occurredOn: paidOn ?? new Date().toISOString().slice(0, 10),
        payee: loan.name,
        origin: 'manual',
      });
      await this.prisma.loanScheduleEntry.update({
        where: { id: entry.id },
        data: {
          paidAt: new Date(),
          paidFromAccountId: funding.id,
          transactionId: tx.id,
        },
      });
    } else {
      if (entry.transactionId) {
        await this.finance.deleteTransaction(orgId, workspaceId, accessToken, entry.transactionId);
      }
      await this.prisma.loanScheduleEntry.update({
        where: { id: entry.id },
        data: { paidAt: null, paidFromAccountId: null, transactionId: null },
      });
    }

    const row = await this.prisma.loan.findUniqueOrThrow({
      where: { id: loanId },
      include: { entries: true },
    });
    return toLoan(row);
  }
}
