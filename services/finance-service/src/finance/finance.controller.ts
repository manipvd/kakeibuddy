import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { extractBearerToken, type AuthUser } from '@kbuddy/auth';
import { CorrelationId, CurrentUser, type ServiceRequest } from '@kbuddy/service-kit';
import { AccessService } from './access.service.js';
import { FinanceService } from './finance.service.js';
import {
  AccountDto,
  BalancesDto,
  BillSplitDto,
  CategoryDto,
  CreateAccountDto,
  CreateBillSplitDto,
  CreateCategoryDto,
  CreateTransactionDto,
  CreateTripDto,
  ListTransactionsQueryDto,
  SetBillSplitShareDto,
  SpendingQueryDto,
  TransactionDto,
  TripDto,
  TripSummaryDto,
  UpdateAccountDto,
  UpdateBillSplitDto,
  UpdateCategoryDto,
  UpdateTransactionDto,
  UpdateTripDto,
} from './dto.js';

import type { MonthSpending } from '@kbuddy/types';

const bearer = (request: ServiceRequest) => {
  const token = extractBearerToken(request.headers.authorization);
  if (!token) throw new Error('Authenticated request missing bearer token');
  return token;
};

@ApiTags('finance')
@Controller({ path: 'finance/organizations/:orgId/workspaces/:workspaceId', version: '1' })
export class FinanceController {
  constructor(
    private readonly finance: FinanceService,
    private readonly access: AccessService,
  ) {}

  // ------------------------------------------------------------------ accounts

  @Get('accounts')
  @ApiOkResponse({ type: [AccountDto] })
  listAccounts(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
  ) {
    return this.finance.listAccounts(orgId, workspaceId, bearer(request));
  }

  @Post('accounts')
  @ApiCreatedResponse({ type: AccountDto })
  createAccount(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Body() body: CreateAccountDto,
  ) {
    return this.finance.createAccount(orgId, workspaceId, bearer(request), body);
  }

  @Patch('accounts/:accountId')
  @ApiOkResponse({ type: AccountDto })
  updateAccount(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Body() body: UpdateAccountDto,
  ) {
    return this.finance.updateAccount(orgId, workspaceId, accountId, bearer(request), body);
  }

  @Delete('accounts/:accountId')
  @ApiOperation({ summary: 'Delete an account with no transactions' })
  deleteAccount(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('accountId', ParseUUIDPipe) accountId: string,
  ) {
    return this.finance.deleteAccount(orgId, workspaceId, accountId, bearer(request));
  }

  // ----------------------------------------------------------------- categories

  @Get('categories')
  @ApiOkResponse({ type: [CategoryDto] })
  listCategories(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
  ) {
    return this.finance.listCategories(orgId, workspaceId, bearer(request));
  }

  @Post('categories')
  @ApiCreatedResponse({ type: CategoryDto })
  createCategory(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Body() body: CreateCategoryDto,
  ) {
    return this.finance.createCategory(orgId, workspaceId, bearer(request), body);
  }

  @Patch('categories/:categoryId')
  @ApiOkResponse({ type: CategoryDto })
  updateCategory(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('categoryId', ParseUUIDPipe) categoryId: string,
    @Body() body: UpdateCategoryDto,
  ) {
    return this.finance.updateCategory(orgId, workspaceId, categoryId, bearer(request), body);
  }

  @Delete('categories/:categoryId')
  deleteCategory(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('categoryId', ParseUUIDPipe) categoryId: string,
  ) {
    return this.finance.deleteCategory(orgId, workspaceId, categoryId, bearer(request));
  }

  // --------------------------------------------------------------- transactions

  @Get('transactions')
  @ApiOkResponse()
  listTransactions(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Query() query: ListTransactionsQueryDto,
  ) {
    return this.finance.listTransactions(orgId, workspaceId, bearer(request), query);
  }

  @Post('transactions')
  @ApiCreatedResponse({ type: TransactionDto })
  createTransaction(
    @Req() request: ServiceRequest,
    @CurrentUser() user: AuthUser,
    @CorrelationId() correlationId: string | undefined,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Body() body: CreateTransactionDto,
  ) {
    return this.finance.createTransaction(
      orgId,
      workspaceId,
      bearer(request),
      user,
      correlationId,
      body,
    );
  }

  @Get('transactions/:transactionId')
  @ApiOkResponse({ type: TransactionDto })
  getTransaction(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
  ) {
    return this.finance.getTransaction(orgId, workspaceId, transactionId, bearer(request));
  }

  @Get('transactions/:transactionId/split')
  @ApiOkResponse({ type: BillSplitDto })
  getBillSplit(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
  ) {
    return this.finance.getBillSplit(orgId, workspaceId, transactionId, bearer(request));
  }

  @Put('transactions/:transactionId/split')
  @ApiOkResponse({ type: BillSplitDto })
  createBillSplit(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
    @Body() body: CreateBillSplitDto,
  ) {
    return this.finance.createBillSplit(orgId, workspaceId, transactionId, bearer(request), body);
  }

  @Patch('transactions/:transactionId/split')
  @ApiOkResponse({ type: BillSplitDto })
  updateBillSplit(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
    @Body() body: UpdateBillSplitDto,
  ) {
    return this.finance.updateBillSplit(orgId, workspaceId, transactionId, bearer(request), body);
  }

  @Delete('transactions/:transactionId/split')
  deleteBillSplit(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
  ) {
    return this.finance.deleteBillSplit(orgId, workspaceId, transactionId, bearer(request));
  }

  @Patch('transactions/:transactionId/split/shares/:personId')
  @ApiOkResponse({ type: BillSplitDto })
  setBillSplitShare(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
    @Param('personId') personId: string,
    @Body() body: SetBillSplitShareDto,
  ) {
    return this.finance.setBillSplitShare(
      orgId,
      workspaceId,
      transactionId,
      personId,
      bearer(request),
      body,
    );
  }

  @Get('transactions/:transactionId/split/share-summary')
  @ApiOperation({ summary: 'Plain-text share summary for one person' })
  billSplitShareSummary(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
    @Query('personId') personId: string,
  ) {
    return this.finance.billSplitShareSummary(
      orgId,
      workspaceId,
      transactionId,
      personId,
      bearer(request),
    );
  }

  @Patch('transactions/:transactionId')
  @ApiOkResponse({ type: TransactionDto })
  updateTransaction(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
    @Body() body: UpdateTransactionDto,
  ) {
    return this.finance.updateTransaction(orgId, workspaceId, transactionId, bearer(request), body);
  }

  @Delete('transactions/:transactionId')
  deleteTransaction(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
  ) {
    return this.finance.deleteTransaction(orgId, workspaceId, transactionId, bearer(request));
  }

  @Get('transactions/:transactionId/receipts')
  @ApiOperation({ summary: 'Receipt images (with data URLs) for a transaction' })
  transactionReceipts(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
  ) {
    return this.finance.transactionReceipts(orgId, workspaceId, transactionId, bearer(request));
  }

  // -------------------------------------------------------------------- trips

  @Get('trips')
  @ApiOkResponse({ type: [TripDto] })
  listTrips(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
  ) {
    return this.finance.listTrips(orgId, workspaceId, bearer(request));
  }

  @Post('trips')
  @ApiCreatedResponse({ type: TripDto })
  createTrip(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Body() body: CreateTripDto,
  ) {
    return this.finance.createTrip(orgId, workspaceId, bearer(request), body);
  }

  @Patch('trips/:tripId')
  @ApiOkResponse({ type: TripDto })
  updateTrip(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('tripId', ParseUUIDPipe) tripId: string,
    @Body() body: UpdateTripDto,
  ) {
    return this.finance.updateTrip(orgId, workspaceId, tripId, bearer(request), body);
  }

  @Delete('trips/:tripId')
  deleteTrip(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('tripId', ParseUUIDPipe) tripId: string,
  ) {
    return this.finance.deleteTrip(orgId, workspaceId, tripId, bearer(request));
  }

  @Get('trips/:tripId/summary')
  @ApiOkResponse({ type: TripSummaryDto })
  tripSummary(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('tripId', ParseUUIDPipe) tripId: string,
  ) {
    return this.finance.tripSummary(orgId, workspaceId, tripId, bearer(request));
  }

  // ------------------------------------------------------------------ spending

  @Get('spending')
  @ApiOkResponse()
  spending(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Query() query: SpendingQueryDto,
  ): Promise<MonthSpending> {
    return this.finance.monthSpending(orgId, workspaceId, bearer(request), query.month);
  }

  // ------------------------------------------------------------------- balances

  @Get('balances')
  @ApiOkResponse({ type: BalancesDto })
  balances(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
  ) {
    return this.finance.balances(orgId, workspaceId, bearer(request));
  }
}
