import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  BUDGET_SCOPES,
  GOAL_STATUSES,
  INSIGHT_KINDS,
  INSIGHT_SEVERITIES,
  KAKEIBO_PILLARS,
  RECURRENCE_FREQUENCIES,
  type Budget,
  type BudgetProgress,
  type CreateGoalInput,
  type CreateRecurringRuleInput,
  type Goal,
  type InsightItem,
  type KakeiboMonth,
  type KakeiboSummary,
  type RecurringRule,
  type UpdateGoalInput,
  type UpdateKakeiboMonthInput,
  type UpdateRecurringRuleInput,
  type UpsertBudgetInput,
  type UpsertKakeiboMonthInput,
  type WorkspaceInsights,
} from '@kbuddy/types';
import { Transform, Type } from 'class-transformer';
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
  ValidateNested,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const emptyToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? null : value;
const int = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const CURRENCY = /^[A-Z]{3}$/;
const COLOR = /^#[0-9a-fA-F]{6}$/;

export class MonthQueryDto {
  @ApiProperty({ example: '2026-12' })
  @Matches(MONTH)
  month!: string;
}

export class BudgetDto implements Budget {
  id!: string;
  workspaceId!: string;
  month!: string;
  scope!: Budget['scope'];
  name!: string | null;
  categoryId!: string | null;
  kakeiboPillar!: Budget['kakeiboPillar'];
  limitMinor!: number;
  currency!: string;
  color!: string;
  alertThresholdPct!: number | null;
  createdAt!: string;
  updatedAt!: string;
}

export class BudgetProgressDto implements BudgetProgress {
  @ValidateNested()
  @Type(() => BudgetDto)
  budget!: BudgetDto;

  @ApiProperty()
  spentMinor!: number;

  @ApiProperty()
  remainingMinor!: number;

  @ApiProperty()
  ratio!: number;
}

export class KakeiboPillarSummaryDto {
  @ApiProperty()
  spentMinor!: number;

  @ApiProperty({ nullable: true })
  budgetedMinor!: number | null;
}

export class KakeiboSummaryDto implements KakeiboSummary {
  workspaceId!: string;
  month!: string;
  currency!: string;
  incomeMinor!: number;
  pillars!: Record<string, KakeiboPillarSummaryDto>;
  savingsMinor!: number;
}

export class KakeiboMonthDto implements KakeiboMonth {
  id!: string;
  workspaceId!: string;
  month!: string;
  incomeMinor!: number;
  fixedExpensesMinor!: number;
  savingsGoalMinor!: number;
  reflectionNotes!: string | null;
  isSetupComplete!: boolean;
  isReflectionComplete!: boolean;
  createdAt!: string;
  updatedAt!: string;
}

export class UpsertKakeiboMonthDto implements UpsertKakeiboMonthInput {
  @ApiProperty({ example: '2026-12' })
  @Matches(MONTH)
  month!: string;

  @ApiProperty({ description: 'Planned income in minor units' })
  @IsInt()
  @Min(0)
  @Max(1_000_000_000_000)
  incomeMinor!: number;

  @ApiProperty({ description: 'Fixed monthly costs in minor units' })
  @IsInt()
  @Min(0)
  @Max(1_000_000_000_000)
  fixedExpensesMinor!: number;

  @ApiProperty({ description: 'Savings goal in minor units' })
  @IsInt()
  @Min(0)
  @Max(1_000_000_000_000)
  savingsGoalMinor!: number;

  @ApiPropertyOptional({ example: 'USD' })
  @IsOptional()
  @Matches(CURRENCY)
  currency?: string;

  @ApiPropertyOptional({ description: 'Copy this setup into the following N months', default: 12 })
  @IsOptional()
  @Transform(int)
  @IsInt()
  @Min(0)
  @Max(24)
  copyForwardMonths!: number;
}

export class UpdateKakeiboMonthDto implements UpdateKakeiboMonthInput {
  @ApiPropertyOptional({ nullable: true, maxLength: 4000 })
  @IsOptional()
  @Transform(trim)
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(4000)
  reflectionNotes?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isReflectionComplete?: boolean;
}

export class GoalDto implements Goal {
  id!: string;
  workspaceId!: string;
  name!: string;
  targetMinor!: number;
  savedMinor!: number;
  currency!: string;
  targetDate!: string | null;
  linkedAccountId!: string | null;
  status!: Goal['status'];
  color!: string;
  icon!: string;
  notes!: string | null;
  createdAt!: string;
  updatedAt!: string;
}

export class RecurringRuleDto implements RecurringRule {
  id!: string;
  workspaceId!: string;
  name!: string | null;
  accountId!: string;
  transferAccountId!: string | null;
  categoryId!: string | null;
  type!: RecurringRule['type'];
  amountMinor!: number;
  currency!: string;
  payee!: string | null;
  notes!: string | null;
  frequency!: RecurringRule['frequency'];
  nextRunOn!: string;
  endsOn!: string | null;
  isActive!: boolean;
  autopay!: boolean;
  weekdaysOnly!: boolean;
  createdAt!: string;
  updatedAt!: string;
}

export class RunRecurringResultDto {
  @ApiProperty()
  generated!: number;
}

// ------------------------------------------------------------------ budgets

export class UpsertBudgetDto implements UpsertBudgetInput {
  @ApiProperty({ example: '2026-12' })
  @Matches(MONTH)
  month!: string;

  @ApiProperty({ enum: BUDGET_SCOPES })
  @IsIn(BUDGET_SCOPES)
  scope!: UpsertBudgetInput['scope'];

  @ApiPropertyOptional({ minLength: 1, maxLength: 120, nullable: true })
  @IsOptional()
  @Transform(trim)
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(120)
  name?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @ApiPropertyOptional({ enum: KAKEIBO_PILLARS, nullable: true })
  @IsOptional()
  @IsIn([...KAKEIBO_PILLARS, null])
  kakeiboPillar?: UpsertBudgetInput['kakeiboPillar'];

  @ApiProperty({ description: 'Limit in minor units' })
  @IsInt()
  @Min(1)
  limitMinor!: number;

  @ApiPropertyOptional({ example: 'USD' })
  @IsOptional()
  @Matches(CURRENCY)
  currency?: string;

  @ApiPropertyOptional({ example: '#0f766e' })
  @IsOptional()
  @Matches(COLOR)
  color?: string;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Warn when spend passes this % of the limit',
  })
  @IsOptional()
  @Transform(int)
  @IsInt()
  @Min(1)
  @Max(100)
  alertThresholdPct?: number | null;
}

export class DeleteBudgetQueryDto {
  @ApiProperty({ example: '2026-12' })
  @Matches(MONTH)
  month!: string;

  @ApiProperty({ enum: BUDGET_SCOPES })
  @IsIn(BUDGET_SCOPES)
  scope!: 'overall' | 'pillar' | 'category';

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @ApiPropertyOptional({ enum: KAKEIBO_PILLARS, nullable: true })
  @IsOptional()
  @IsIn([...KAKEIBO_PILLARS, null])
  kakeiboPillar?: 'needs' | 'wants' | 'cultural' | 'unexpected' | null;
}

// -------------------------------------------------------------------- goals

export class CreateGoalDto implements CreateGoalInput {
  @ApiProperty({ minLength: 1, maxLength: 120 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ description: 'Target in minor units' })
  @IsInt()
  @Min(1)
  targetMinor!: number;

  @ApiPropertyOptional({ example: 'USD' })
  @IsOptional()
  @Matches(CURRENCY)
  currency?: string;

  @ApiPropertyOptional({ nullable: true, example: '2027-12-31' })
  @IsOptional()
  @Matches(DATE)
  targetDate?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  linkedAccountId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(COLOR)
  color!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  icon!: string;

  @ApiPropertyOptional({ nullable: true, maxLength: 2000 })
  @IsOptional()
  @Transform(trim)
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}

export class UpdateGoalDto implements UpdateGoalInput {
  @ApiPropertyOptional({ minLength: 1, maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(int)
  @IsInt()
  @Min(1)
  targetMinor?: number;

  @ApiPropertyOptional({ nullable: true, example: '2027-12-31' })
  @IsOptional()
  @Matches(DATE)
  targetDate?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  linkedAccountId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(COLOR)
  color?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  icon?: string;

  @ApiPropertyOptional({ example: 'USD' })
  @IsOptional()
  @Matches(CURRENCY)
  currency?: string;

  @ApiPropertyOptional({ description: 'Progress so far in minor units' })
  @IsOptional()
  @Transform(int)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000_000)
  savedMinor?: number;

  @ApiPropertyOptional({ enum: GOAL_STATUSES })
  @IsOptional()
  @IsIn(GOAL_STATUSES)
  status?: Goal['status'];

  @ApiPropertyOptional({ nullable: true, maxLength: 2000 })
  @IsOptional()
  @Transform(trim)
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}

// --------------------------------------------------------------- recurring

const RECURRING_TYPES = ['expense', 'income', 'transfer'] as const;

export class CreateRecurringRuleDto implements CreateRecurringRuleInput {
  @ApiPropertyOptional({ minLength: 1, maxLength: 120, nullable: true })
  @IsOptional()
  @Transform(trim)
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(120)
  name?: string | null;

  @IsUUID()
  accountId!: string;

  @ApiPropertyOptional({ nullable: true, description: 'Required when type is transfer' })
  @IsOptional()
  @IsUUID()
  transferAccountId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @ApiProperty({ enum: RECURRING_TYPES })
  @IsIn(RECURRING_TYPES)
  type!: CreateRecurringRuleInput['type'];

  @ApiProperty({ description: 'Amount in minor units' })
  @IsInt()
  @Min(1)
  amountMinor!: number;

  @ApiPropertyOptional({ example: 'USD' })
  @IsOptional()
  @Matches(CURRENCY)
  currency?: string;

  @ApiPropertyOptional({ nullable: true, maxLength: 200 })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(200)
  payee?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 4000 })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(4000)
  notes?: string | null;

  @ApiProperty({ enum: RECURRENCE_FREQUENCIES })
  @IsIn(RECURRENCE_FREQUENCIES)
  frequency!: CreateRecurringRuleInput['frequency'];

  @ApiProperty({ example: '2026-12-01' })
  @Matches(DATE)
  nextRunOn!: string;

  @ApiPropertyOptional({ nullable: true, example: '2027-12-01' })
  @IsOptional()
  @Matches(DATE)
  endsOn?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autopay!: boolean;

  @ApiPropertyOptional({ description: 'Post weekend occurrences on the following Monday' })
  @IsOptional()
  @IsBoolean()
  weekdaysOnly!: boolean;
}

export class UpdateRecurringRuleDto implements UpdateRecurringRuleInput {
  @ApiPropertyOptional({ minLength: 1, maxLength: 120, nullable: true })
  @IsOptional()
  @Transform(trim)
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(120)
  name?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  accountId?: string;

  @ApiPropertyOptional({ nullable: true, description: 'Required when type is transfer' })
  @IsOptional()
  @IsUUID()
  transferAccountId?: string | null;

  @ApiPropertyOptional({ example: 'USD' })
  @IsOptional()
  @Matches(CURRENCY)
  currency?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @ApiPropertyOptional({ enum: RECURRING_TYPES })
  @IsOptional()
  @IsIn(RECURRING_TYPES)
  type?: CreateRecurringRuleInput['type'];

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(int)
  @IsInt()
  @Min(1)
  amountMinor?: number;

  @ApiPropertyOptional({ nullable: true, maxLength: 200 })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(200)
  payee?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 4000 })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(4000)
  notes?: string | null;

  @ApiPropertyOptional({ enum: RECURRENCE_FREQUENCIES })
  @IsOptional()
  @IsIn(RECURRENCE_FREQUENCIES)
  frequency?: CreateRecurringRuleInput['frequency'];

  @ApiPropertyOptional({ example: '2026-12-01' })
  @IsOptional()
  @Matches(DATE)
  nextRunOn?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Matches(DATE)
  endsOn?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autopay?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  weekdaysOnly?: boolean;
}

export class InsightsQueryDto {
  @ApiPropertyOptional({ example: '2026-12', description: 'Defaults to the current month' })
  @IsOptional()
  @Matches(MONTH)
  month?: string;
}

export class InsightItemDto implements InsightItem {
  @ApiProperty({ enum: INSIGHT_KINDS })
  kind!: InsightItem['kind'];

  @ApiProperty({ enum: INSIGHT_SEVERITIES })
  severity!: InsightItem['severity'];

  @ApiProperty()
  title!: string;

  @ApiProperty()
  detail!: string;

  @ApiPropertyOptional()
  amountMinor?: number;
}

export class WorkspaceInsightsDto implements WorkspaceInsights {
  workspaceId!: string;
  month!: string;
  currency!: string;
  incomeMinor!: number;
  totalSpentMinor!: number;
  savingsRateBps!: number | null;

  @ApiProperty({ type: [InsightItemDto] })
  items!: InsightItem[];
}
