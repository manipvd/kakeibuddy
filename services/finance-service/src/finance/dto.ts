import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ACCOUNT_TYPES,
  CATEGORY_TYPES,
  KAKEIBO_PILLARS,
  TRANSACTION_TYPES,
  TRIP_ASSIGNMENTS,
  SPLIT_MODES,
  type Account,
  type Category,
  type CreateAccountInput,
  type CreateCategoryInput,
  type BillSplit,
  type CreateBillSplitInput,
  type CreateTransactionInput,
  type CreateTripInput,
  type SetBillSplitShareInput,
  type Transaction,
  type Trip,
  type TripSummary,
  type UpdateAccountInput,
  type UpdateBillSplitInput,
  type UpdateCategoryInput,
  type UpdateTransactionInput,
  type UpdateTripInput,
  type WorkspaceBalances,
} from '@kbuddy/types';
import { PageQueryDto } from '@kbuddy/service-kit';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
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

const DATE = /^\d{4}-\d{2}-\d{2}$/;

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const emptyToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? null : value;
const int = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() !== '' ? Number(value) : value;

export class AccountDto implements Account {
  id!: string;
  workspaceId!: string;
  name!: string;
  type!: Account['type'];
  institution!: string | null;
  balanceMinor!: number;
  currency!: string;
  creditLimitMinor!: number | null;
  interestRateBps!: number | null;
  color!: string;
  icon!: string;
  notes!: string | null;
  includeInNetWorth!: boolean;
  excludeFromStats!: boolean;
  isActive!: boolean;
  sortOrder!: number;
  accountNumber!: string | null;
  isJoint!: boolean;
  totalLoanAmountMinor!: number | null;
  paymentDueDay!: number | null;
  maturityDate!: string | null;
  monthlyContributionMinor!: number | null;
  createdAt!: string;
  updatedAt!: string;
}

export class CategoryDto implements Category {
  id!: string;
  workspaceId!: string | null;
  name!: string;
  type!: Category['type'];
  parentId!: string | null;
  icon!: string;
  color!: string;
  kakeiboPillar!: Category['kakeiboPillar'];
  isSystem!: boolean;
  isActive!: boolean;
  sortOrder!: number;
  createdAt!: string;
  updatedAt!: string;
}

export class TransactionSplitInputDto {
  @IsUUID()
  categoryId!: string;

  @IsInt()
  @Min(1)
  amountMinor!: number;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(1000)
  notes?: string | null;
}

export class ExpenseItemInputDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name!: string;

  @IsInt()
  @Min(0)
  priceMinor!: number;

  @IsInt()
  @Min(1)
  @Max(10000)
  quantity!: number;
}

export class ReceiptImageInputDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  fileName!: string;

  @IsString()
  @Matches(/^image\//)
  mimeType!: string;

  /// Base64 data URL — capped well under Postgres TEXT limits per image.
  @IsString()
  @MinLength(12)
  @MaxLength(4_500_000)
  dataUrl!: string;
}

export class TransactionSplitDto {
  id!: string;
  transactionId!: string;
  categoryId!: string;
  amountMinor!: number;
  notes!: string | null;
}

export class TransactionDto implements Transaction {
  id!: string;
  workspaceId!: string;
  accountId!: string;
  transferAccountId!: string | null;
  categoryId!: string | null;
  type!: Transaction['type'];
  amountMinor!: number;
  currency!: string;
  occurredOn!: string;
  payee!: string | null;
  notes!: string | null;
  origin!: Transaction['origin'];
  labels!: string[];
  goalId!: string | null;
  tripId!: string | null;
  tripAssignment!: Transaction['tripAssignment'];
  expenseItems!: { name: string; priceMinor: number; quantity: number }[];
  receipts!: { fileName: string; mimeType: string; sizeBytes: number }[];
  isReviewed!: boolean;
  excludeFromStats!: boolean;
  hasBillSplit!: boolean;
  splits!: TransactionSplitDto[];
  createdBy!: string;
  createdAt!: string;
  updatedAt!: string;
}

export class TripPersonInputDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  id!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  avatarColor?: string;

  @ApiPropertyOptional({ maxLength: 30 })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(30)
  contactPhone?: string | null;
}

export class TripDto implements Trip {
  id!: string;
  workspaceId!: string;
  name!: string;
  icon!: string | null;
  startDate!: string;
  endDate!: string;
  budgetMinor!: number | null;
  currency!: string | null;
  color!: string;
  notes!: string | null;
  people!: Trip['people'];
  createdAt!: string;
  updatedAt!: string;
}

export class TripSummaryDto implements TripSummary {
  tripId!: string;
  spentByCurrency!: { currency: string; spentMinor: number }[];
  transactionCount!: number;
  categories!: { categoryId: string | null; name: string | null; spentMinor: number }[];
}

// -------------------------------------------------------------- bill split

export class SplitPersonInputDto {
  @ApiPropertyOptional({ description: 'Stable id; generated when omitted' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  id?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  avatarColor?: string;

  @ApiPropertyOptional({ maxLength: 30 })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(30)
  contactPhone?: string | null;

  @ApiPropertyOptional({ description: 'Marks this person as "me" — share always settled' })
  @IsOptional()
  @IsBoolean()
  isSelf?: boolean;
}

export class SplitItemAssignmentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  receiptItemId!: string;

  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(30)
  personIds!: string[];

  @IsIn(SPLIT_MODES)
  splitMode!: 'equal' | 'share';

  @ApiPropertyOptional({ description: 'personId → amountMinor for share mode' })
  @IsOptional()
  customAmounts?: Record<string, number>;
}

export class BillSplitDto implements BillSplit {
  id!: string;
  transactionId!: string;
  people!: BillSplit['people'];
  assignments!: BillSplit['assignments'];
  shares!: BillSplit['shares'];
  excludedItemIds!: string[];
  totalAmountMinor!: number;
  currency!: string;
  createdAt!: string;
  updatedAt!: string;
}

export class CreateBillSplitDto implements CreateBillSplitInput {
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => SplitPersonInputDto)
  people!: SplitPersonInputDto[];
}

export class UpdateBillSplitDto implements UpdateBillSplitInput {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => SplitPersonInputDto)
  people?: SplitPersonInputDto[];

  @ApiPropertyOptional({ type: [SplitItemAssignmentDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => SplitItemAssignmentDto)
  assignments?: SplitItemAssignmentDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(200)
  excludedItemIds?: string[];
}

export class SetBillSplitShareDto implements SetBillSplitShareInput {
  @IsBoolean()
  settled!: boolean;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  settlementTransactionId?: string | null;
}

export class CreateTripDto implements CreateTripInput {
  @ApiProperty({ minLength: 1, maxLength: 120 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({ nullable: true, maxLength: 16 })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(16)
  icon?: string | null;

  @ApiProperty({ example: '2026-12-24' })
  @IsString()
  @Matches(DATE)
  startDate!: string;

  @ApiProperty({ example: '2027-01-05' })
  @IsString()
  @Matches(DATE)
  endDate!: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(int)
  @IsInt()
  @Min(0)
  budgetMinor?: number | null;

  @ApiPropertyOptional({ nullable: true, example: 'INR' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  color!: string;

  @ApiPropertyOptional({ nullable: true, maxLength: 4000 })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(4000)
  notes?: string | null;

  @ApiPropertyOptional({ type: [TripPersonInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => TripPersonInputDto)
  people?: TripPersonInputDto[];
}

export class UpdateTripDto implements UpdateTripInput {
  @ApiPropertyOptional({ minLength: 1, maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ nullable: true, maxLength: 16 })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(16)
  icon?: string | null;

  @ApiPropertyOptional({ example: '2026-12-24' })
  @IsOptional()
  @IsString()
  @Matches(DATE)
  startDate?: string;

  @ApiPropertyOptional({ example: '2027-01-05' })
  @IsOptional()
  @IsString()
  @Matches(DATE)
  endDate?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(int)
  @IsInt()
  @Min(0)
  budgetMinor?: number | null;

  @ApiPropertyOptional({ nullable: true, example: 'INR' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  color?: string;

  @ApiPropertyOptional({ nullable: true, maxLength: 4000 })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(4000)
  notes?: string | null;

  @ApiPropertyOptional({ type: [TripPersonInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => TripPersonInputDto)
  people?: TripPersonInputDto[];
}

export class BalancesDto implements WorkspaceBalances {
  workspaceId!: string;
  currency!: string;
  netWorthMinor!: number;
  accounts!: { accountId: string; balanceMinor: number }[];
}

export class CreateAccountDto implements CreateAccountInput {
  @ApiProperty({ minLength: 1, maxLength: 120 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ enum: ACCOUNT_TYPES })
  @IsIn(ACCOUNT_TYPES)
  type!: CreateAccountInput['type'];

  @ApiPropertyOptional({ nullable: true, maxLength: 120 })
  @Transform(emptyToNull)
  @IsOptional()
  @IsString()
  @MaxLength(120)
  institution?: string | null;

  @ApiPropertyOptional({ description: 'Opening balance in minor units' })
  @IsOptional()
  @IsInt()
  balanceMinor!: number;

  @ApiProperty({ example: 'USD', minLength: 3, maxLength: 3 })
  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency!: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(int)
  @IsInt()
  @Min(0)
  creditLimitMinor?: number | null;

  @ApiPropertyOptional({ nullable: true, description: 'Basis points' })
  @IsOptional()
  @Transform(int)
  @IsInt()
  @Min(0)
  interestRateBps?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  color!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  icon!: string;

  @ApiPropertyOptional({ nullable: true, maxLength: 2000 })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(2000)
  notes?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  includeInNetWorth!: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  excludeFromStats!: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(int)
  @IsInt()
  sortOrder!: number;

  @ApiPropertyOptional({ nullable: true, maxLength: 60 })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(60)
  accountNumber?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isJoint!: boolean;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(int)
  @IsInt()
  @Min(0)
  totalLoanAmountMinor?: number | null;

  @ApiPropertyOptional({ nullable: true, minimum: 1, maximum: 31 })
  @IsOptional()
  @Transform(int)
  @IsInt()
  @Min(1)
  @Max(31)
  paymentDueDay?: number | null;

  @ApiPropertyOptional({ nullable: true, example: '2030-12-31' })
  @IsOptional()
  @Matches(DATE)
  maturityDate?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(int)
  @IsInt()
  @Min(0)
  monthlyContributionMinor?: number | null;
}

export class UpdateAccountDto implements UpdateAccountInput {
  @ApiPropertyOptional({ minLength: 1, maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ enum: ACCOUNT_TYPES })
  @IsOptional()
  @IsIn(ACCOUNT_TYPES)
  type?: CreateAccountInput['type'];

  @ApiPropertyOptional({ nullable: true, maxLength: 120 })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(120)
  institution?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(int)
  @IsInt()
  balanceMinor?: number;

  @ApiPropertyOptional({ example: 'USD' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(int)
  @IsInt()
  @Min(0)
  creditLimitMinor?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(int)
  @IsInt()
  @Min(0)
  interestRateBps?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  color?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  icon?: string;

  @ApiPropertyOptional({ nullable: true, maxLength: 2000 })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(2000)
  notes?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  includeInNetWorth?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  excludeFromStats?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(int)
  @IsInt()
  sortOrder?: number;

  @ApiPropertyOptional({ nullable: true, maxLength: 60 })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(60)
  accountNumber?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isJoint?: boolean;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(int)
  @IsInt()
  @Min(0)
  totalLoanAmountMinor?: number | null;

  @ApiPropertyOptional({ nullable: true, minimum: 1, maximum: 31 })
  @IsOptional()
  @Transform(int)
  @IsInt()
  @Min(1)
  @Max(31)
  paymentDueDay?: number | null;

  @ApiPropertyOptional({ nullable: true, example: '2030-12-31' })
  @IsOptional()
  @Matches(DATE)
  maturityDate?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(int)
  @IsInt()
  @Min(0)
  monthlyContributionMinor?: number | null;
}

export class CreateCategoryDto implements CreateCategoryInput {
  @ApiProperty({ minLength: 1, maxLength: 120 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ enum: CATEGORY_TYPES })
  @IsIn(CATEGORY_TYPES)
  type!: CreateCategoryInput['type'];

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  parentId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  icon!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  color!: string;

  @ApiPropertyOptional({ enum: KAKEIBO_PILLARS, nullable: true })
  @IsOptional()
  @IsIn([...KAKEIBO_PILLARS, null])
  kakeiboPillar?: CreateCategoryInput['kakeiboPillar'];

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(int)
  @IsInt()
  sortOrder!: number;
}

export class UpdateCategoryDto implements UpdateCategoryInput {
  @ApiPropertyOptional({ minLength: 1, maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ enum: CATEGORY_TYPES })
  @IsOptional()
  @IsIn(CATEGORY_TYPES)
  type?: CreateCategoryInput['type'];

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  parentId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  icon?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  color?: string;

  @ApiPropertyOptional({ enum: KAKEIBO_PILLARS, nullable: true })
  @IsOptional()
  @IsIn([...KAKEIBO_PILLARS, null])
  kakeiboPillar?: CreateCategoryInput['kakeiboPillar'];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(int)
  @IsInt()
  sortOrder?: number;
}

export class CreateTransactionDto implements CreateTransactionInput {
  @IsUUID()
  accountId!: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  transferAccountId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @ApiProperty({ enum: TRANSACTION_TYPES })
  @IsIn(TRANSACTION_TYPES)
  type!: CreateTransactionInput['type'];

  @ApiProperty({ description: 'Amount in minor units (cents)' })
  @IsInt()
  @Min(1)
  amountMinor!: number;

  @ApiPropertyOptional({ example: 'USD' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency?: string;

  @ApiProperty({ example: '2026-12-21' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  occurredOn!: string;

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

  @ApiPropertyOptional({
    enum: ['manual', 'recurring', 'import', 'capture'],
    default: 'manual',
  })
  @IsOptional()
  @IsIn(['manual', 'recurring', 'import', 'capture'])
  origin?: 'manual' | 'recurring' | 'import' | 'capture';

  @ApiPropertyOptional({ type: [String], maxItems: 20 })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  labels?: string[];

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  goalId?: string | null;

  @ApiPropertyOptional({ nullable: true, description: 'Trip to count this transaction toward' })
  @IsOptional()
  @IsUUID()
  tripId?: string | null;

  @ApiPropertyOptional({
    enum: TRIP_ASSIGNMENTS,
    nullable: true,
    description:
      "Defaults to 'manual' when tripId is set; 'exempted' keeps the link but excludes from trip totals",
  })
  @IsOptional()
  @IsIn([...TRIP_ASSIGNMENTS, null])
  tripAssignment?: CreateTransactionInput['tripAssignment'];

  @ApiPropertyOptional({ type: [TransactionSplitInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => TransactionSplitInputDto)
  splits?: TransactionSplitInputDto[];

  @ApiPropertyOptional({ type: [ExpenseItemInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ExpenseItemInputDto)
  expenseItems?: ExpenseItemInputDto[];

  @ApiPropertyOptional({ type: [ReceiptImageInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => ReceiptImageInputDto)
  receiptImages?: ReceiptImageInputDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isReviewed?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  excludeFromStats?: boolean;
}

export class UpdateTransactionDto implements UpdateTransactionInput {
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  amountMinor?: number;

  @ApiPropertyOptional({ example: 'USD' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency?: string;

  @ApiPropertyOptional({ example: '2026-12-21' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  occurredOn?: string;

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

  @ApiPropertyOptional({ type: [String], maxItems: 20 })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  labels?: string[];

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  goalId?: string | null;

  @ApiPropertyOptional({ nullable: true, description: 'Trip to count this transaction toward' })
  @IsOptional()
  @IsUUID()
  tripId?: string | null;

  @ApiPropertyOptional({ enum: TRIP_ASSIGNMENTS, nullable: true })
  @IsOptional()
  @IsIn([...TRIP_ASSIGNMENTS, null])
  tripAssignment?: UpdateTransactionInput['tripAssignment'];

  @ApiPropertyOptional({ type: [TransactionSplitInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => TransactionSplitInputDto)
  splits?: TransactionSplitInputDto[];

  @ApiPropertyOptional({ type: [ExpenseItemInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ExpenseItemInputDto)
  expenseItems?: ExpenseItemInputDto[];

  @ApiPropertyOptional({ type: [ReceiptImageInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => ReceiptImageInputDto)
  receiptImages?: ReceiptImageInputDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isReviewed?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  excludeFromStats?: boolean;
}

export class SpendingQueryDto {
  @ApiProperty({ example: '2026-12' })
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  month!: string;
}

export class ListTransactionsQueryDto extends PageQueryDto {
  @IsOptional()
  @IsUUID()
  accountId?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsUUID()
  tripId?: string;

  @IsOptional()
  @IsIn(TRANSACTION_TYPES)
  type?: Transaction['type'];

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to?: string;
}
