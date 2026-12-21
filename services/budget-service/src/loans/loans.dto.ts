import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LOAN_TYPES } from '@kbuddy/types';
import type {
  CreateLoanInput,
  Loan,
  LoanScheduleEntry,
  SetInstallmentPaidInput,
  UpdateLoanInput,
} from '@kbuddy/types';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const emptyToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? null : value;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class LoanScheduleEntryDto implements LoanScheduleEntry {
  installmentNo!: number;
  dueOn!: string;
  principalMinor!: number;
  interestMinor!: number;
  totalMinor!: number;
  paidAt!: string | null;
  paidFromAccountId!: string | null;
  transactionId!: string | null;
}

export class LoanDto implements Loan {
  id!: string;
  workspaceId!: string;
  accountId!: string;
  name!: string;
  loanType!: Loan['loanType'];
  lenderName!: string | null;
  notes!: string | null;
  principalMinor!: number;
  interestRateBps!: number;
  termMonths!: number;
  emiMinor!: number;
  startDate!: string;
  currency!: string;
  defaultPaidFromAccountId!: string | null;
  schedule!: LoanScheduleEntryDto[];
  createdAt!: string;
  updatedAt!: string;
}

export class CreateLoanDto implements CreateLoanInput {
  @ApiProperty()
  @IsUUID()
  accountId!: string;

  @ApiProperty({ minLength: 1, maxLength: 120 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({ enum: LOAN_TYPES, nullable: true })
  @IsOptional()
  @IsIn([...LOAN_TYPES, null])
  loanType?: CreateLoanInput['loanType'];

  @ApiPropertyOptional({ nullable: true, maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(120)
  lenderName?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 2000 })
  @IsOptional()
  @Transform(trim)
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(2000)
  notes?: string | null;

  @ApiProperty({ description: 'Principal in minor units' })
  @IsInt()
  @Min(1)
  principalMinor!: number;

  @ApiProperty({ description: 'Annual interest rate in basis points' })
  @IsInt()
  @Min(0)
  @Max(100_000)
  interestRateBps!: number;

  @ApiProperty({ minimum: 1, maximum: 600 })
  @IsInt()
  @Min(1)
  @Max(600)
  termMonths!: number;

  @ApiProperty({ example: '2026-12-01' })
  @Matches(DATE)
  startDate!: string;

  @ApiPropertyOptional({ description: 'Preferred funding account for installment payments' })
  @IsOptional()
  @IsUUID()
  defaultPaidFromAccountId?: string | null;
}

export class UpdateLoanDto implements UpdateLoanInput {
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  accountId?: string;

  @ApiPropertyOptional({ minLength: 1, maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ enum: LOAN_TYPES, nullable: true })
  @IsOptional()
  @IsIn([...LOAN_TYPES, null])
  loanType?: UpdateLoanInput['loanType'];

  @ApiPropertyOptional({ nullable: true, maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(120)
  lenderName?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 2000 })
  @IsOptional()
  @Transform(trim)
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(2000)
  notes?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  defaultPaidFromAccountId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  principalMinor?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  interestRateBps?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(600)
  termMonths?: number;

  @ApiPropertyOptional({ example: '2026-12-01' })
  @IsOptional()
  @Matches(DATE)
  startDate?: string;
}

export class SetInstallmentPaidDto implements SetInstallmentPaidInput {
  @ApiProperty()
  @IsBoolean()
  paid!: boolean;

  @ApiPropertyOptional({ description: 'Funding account for the payment transfer' })
  @IsOptional()
  @IsUUID()
  paidFromAccountId?: string;

  @ApiPropertyOptional({ example: '2026-12-21' })
  @IsOptional()
  @Matches(DATE)
  paidOn?: string;
}
