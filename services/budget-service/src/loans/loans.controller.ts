import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { extractBearerToken } from '@kbuddy/auth';
import { type ServiceRequest } from '@kbuddy/service-kit';
import { LoansService } from './loans.service.js';
import { CreateLoanDto, LoanDto, SetInstallmentPaidDto, UpdateLoanDto } from './loans.dto.js';
import type { Loan } from '@kbuddy/types';

const bearer = (request: ServiceRequest) => {
  const token = extractBearerToken(request.headers.authorization);
  if (!token) throw new Error('Authenticated request missing bearer token');
  return token;
};

@ApiTags('loans')
@Controller({ path: 'budget/organizations/:orgId/workspaces/:workspaceId/loans', version: '1' })
export class LoansController {
  constructor(private readonly loans: LoansService) {}

  @Get()
  @ApiOkResponse({ type: [LoanDto] })
  list(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
  ): Promise<Loan[]> {
    return this.loans.listLoans(orgId, workspaceId, bearer(request));
  }

  @Post()
  @ApiCreatedResponse({ type: LoanDto })
  create(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Body() body: CreateLoanDto,
  ): Promise<Loan> {
    return this.loans.createLoan(orgId, workspaceId, bearer(request), body);
  }

  @Patch(':loanId')
  @ApiOkResponse({ type: LoanDto })
  update(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('loanId', ParseUUIDPipe) loanId: string,
    @Body() body: UpdateLoanDto,
  ): Promise<Loan> {
    return this.loans.updateLoan(orgId, workspaceId, loanId, bearer(request), body);
  }

  @Delete(':loanId')
  @ApiOperation({ summary: 'Delete a loan and its schedule' })
  remove(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('loanId', ParseUUIDPipe) loanId: string,
  ) {
    return this.loans.deleteLoan(orgId, workspaceId, loanId, bearer(request));
  }

  @Patch(':loanId/installments/:installmentNo')
  @ApiOkResponse({ type: LoanDto })
  @ApiOperation({ summary: 'Mark an installment paid or unpaid' })
  setPaid(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('loanId', ParseUUIDPipe) loanId: string,
    @Param('installmentNo', ParseIntPipe) installmentNo: number,
    @Body() body: SetInstallmentPaidDto,
  ): Promise<Loan> {
    return this.loans.setInstallmentPaid(
      orgId,
      workspaceId,
      loanId,
      installmentNo,
      bearer(request),
      body.paid,
      body.paidFromAccountId,
      body.paidOn,
    );
  }
}
