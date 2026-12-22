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
import { BudgetService, currentMonth } from './budget.service.js';
import {
  BudgetDto,
  BudgetProgressDto,
  CreateGoalDto,
  CreateRecurringRuleDto,
  DeleteBudgetQueryDto,
  GoalDto,
  InsightsQueryDto,
  KakeiboMonthDto,
  KakeiboSummaryDto,
  MonthQueryDto,
  RecurringRuleDto,
  RunRecurringResultDto,
  UpdateGoalDto,
  UpdateKakeiboMonthDto,
  UpdateRecurringRuleDto,
  UpsertBudgetDto,
  UpsertKakeiboMonthDto,
  WorkspaceInsightsDto,
} from './dto.js';
import type {
  Budget,
  BudgetProgress,
  Goal,
  KakeiboMonth,
  KakeiboSummary,
  RecurringRule,
  WorkspaceInsights,
} from '@kbuddy/types';

const bearer = (request: ServiceRequest) => {
  const token = extractBearerToken(request.headers.authorization);
  if (!token) throw new Error('Authenticated request missing bearer token');
  return token;
};

@ApiTags('budget')
@Controller({ path: 'budget/organizations/:orgId/workspaces/:workspaceId', version: '1' })
export class BudgetController {
  constructor(
    private readonly budget: BudgetService,
    private readonly access: AccessService,
  ) {}

  // ------------------------------------------------------------------ budgets

  @Get('budgets')
  @ApiOkResponse({ type: [BudgetDto] })
  listBudgets(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Query() query: MonthQueryDto,
  ): Promise<Budget[]> {
    return this.budget.listBudgets(orgId, workspaceId, bearer(request), query);
  }

  @Put('budgets')
  @ApiOkResponse({ type: BudgetDto })
  upsertBudget(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Body() body: UpsertBudgetDto,
  ): Promise<Budget> {
    return this.budget.upsertBudget(orgId, workspaceId, bearer(request), body);
  }

  @Delete('budgets')
  @ApiOperation({ summary: 'Remove a budget for a month and scope' })
  deleteBudget(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Query() query: DeleteBudgetQueryDto,
  ) {
    return this.budget.deleteBudget(orgId, workspaceId, bearer(request), query);
  }

  @Get('budgets/progress')
  @ApiOkResponse({ type: [BudgetProgressDto] })
  budgetProgress(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Query() query: MonthQueryDto,
  ): Promise<BudgetProgress[]> {
    return this.budget.budgetProgress(orgId, workspaceId, bearer(request), query);
  }

  @Get('kakeibo')
  @ApiOkResponse({ type: KakeiboSummaryDto })
  kakeibo(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Query() query: MonthQueryDto,
  ): Promise<KakeiboSummary> {
    return this.budget.kakeiboSummary(orgId, workspaceId, bearer(request), query);
  }

  // ------------------------------------------------------------ kakeibo months

  @Get('kakeibo/months')
  @ApiOkResponse({ type: [KakeiboMonthDto] })
  listKakeiboMonths(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
  ): Promise<KakeiboMonth[]> {
    return this.budget.listKakeiboMonths(orgId, workspaceId, bearer(request));
  }

  @Put('kakeibo/months')
  @ApiOkResponse({ type: KakeiboMonthDto })
  upsertKakeiboMonth(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Body() body: UpsertKakeiboMonthDto,
  ): Promise<KakeiboMonth> {
    return this.budget.upsertKakeiboMonth(orgId, workspaceId, bearer(request), body);
  }

  @Patch('kakeibo/months/:month')
  @ApiOkResponse({ type: KakeiboMonthDto })
  updateKakeiboMonth(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('month') month: string,
    @Body() body: UpdateKakeiboMonthDto,
  ): Promise<KakeiboMonth> {
    return this.budget.updateKakeiboMonth(orgId, workspaceId, month, bearer(request), body);
  }

  @Get('insights')
  @ApiOperation({ summary: 'Deterministic spending insights for a month' })
  @ApiOkResponse({ type: WorkspaceInsightsDto })
  insights(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Query() query: InsightsQueryDto,
  ): Promise<WorkspaceInsights> {
    return this.budget.insights(orgId, workspaceId, bearer(request), query.month ?? currentMonth());
  }

  // -------------------------------------------------------------------- goals

  @Get('goals')
  @ApiOkResponse({ type: [GoalDto] })
  listGoals(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
  ): Promise<Goal[]> {
    return this.budget.listGoals(orgId, workspaceId, bearer(request));
  }

  @Post('goals')
  @ApiCreatedResponse({ type: GoalDto })
  createGoal(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Body() body: CreateGoalDto,
  ): Promise<Goal> {
    return this.budget.createGoal(orgId, workspaceId, bearer(request), body);
  }

  @Patch('goals/:goalId')
  @ApiOkResponse({ type: GoalDto })
  updateGoal(
    @Req() request: ServiceRequest,
    @CorrelationId() correlationId: string | undefined,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('goalId', ParseUUIDPipe) goalId: string,
    @Body() body: UpdateGoalDto,
  ): Promise<Goal> {
    return this.budget.updateGoal(orgId, workspaceId, goalId, bearer(request), correlationId, body);
  }

  @Delete('goals/:goalId')
  @ApiOperation({ summary: 'Archive a goal' })
  deleteGoal(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('goalId', ParseUUIDPipe) goalId: string,
  ) {
    return this.budget.deleteGoal(orgId, workspaceId, goalId, bearer(request));
  }

  // --------------------------------------------------------------- recurring

  @Get('recurring')
  @ApiOkResponse({ type: [RecurringRuleDto] })
  listRecurring(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
  ): Promise<RecurringRule[]> {
    return this.budget.listRecurring(orgId, workspaceId, bearer(request));
  }

  @Post('recurring')
  @ApiCreatedResponse({ type: RecurringRuleDto })
  createRecurring(
    @Req() request: ServiceRequest,
    @CurrentUser() user: AuthUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Body() body: CreateRecurringRuleDto,
  ): Promise<RecurringRule> {
    return this.budget.createRecurring(orgId, workspaceId, bearer(request), user.id, body);
  }

  @Patch('recurring/:ruleId')
  @ApiOkResponse({ type: RecurringRuleDto })
  updateRecurring(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('ruleId', ParseUUIDPipe) ruleId: string,
    @Body() body: UpdateRecurringRuleDto,
  ): Promise<RecurringRule> {
    return this.budget.updateRecurring(orgId, workspaceId, ruleId, bearer(request), body);
  }

  @Delete('recurring/:ruleId')
  @ApiOperation({ summary: 'Deactivate a recurring rule' })
  deleteRecurring(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('ruleId', ParseUUIDPipe) ruleId: string,
  ) {
    return this.budget.deleteRecurring(orgId, workspaceId, ruleId, bearer(request));
  }

  @Post('recurring/run')
  @ApiOperation({ summary: 'Materialize all due recurring occurrences now' })
  @ApiOkResponse({ type: RunRecurringResultDto })
  runRecurring(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
  ) {
    return this.budget.runRecurring(orgId, workspaceId, bearer(request));
  }
}
