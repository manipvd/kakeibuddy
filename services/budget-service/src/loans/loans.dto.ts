import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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
  principalMinor!: number;
  interestRateBps!: number;
  termMonths!: number;
  emiMinor!: number;
  startDate!: string;
  currency!: string;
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
