import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  CAPTURE_JOB_KINDS,
  type CaptureDraft,
  type CaptureJob,
  type ConfirmCaptureEntry,
  type ConfirmCaptureJobInput,
  type CreateCaptureJobInput,
} from '@kbuddy/types';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class CreateCaptureJobDto implements CreateCaptureJobInput {
  @ApiProperty({ enum: CAPTURE_JOB_KINDS })
  @IsIn(CAPTURE_JOB_KINDS)
  kind!: CreateCaptureJobInput['kind'];

  @ApiProperty({ description: 'Raw SMS body or receipt text' })
  @IsString()
  @MinLength(1)
  @MaxLength(50_000)
  text!: string;
}

export class CaptureDraftDto implements CaptureDraft {
  @ApiProperty({ example: '2026-12-21' })
  occurredOn!: string;

  @ApiProperty({ description: 'Amount in minor units (cents)' })
  amountMinor!: number;

  @ApiPropertyOptional({ example: 'INR' })
  currency?: string;

  @ApiProperty({ enum: ['expense', 'income'] })
  type!: CaptureDraft['type'];

  @ApiPropertyOptional()
  payee?: string;

  @ApiPropertyOptional()
  notes?: string;
}

export class CaptureJobDto implements CaptureJob {
  id!: string;
  workspaceId!: string;
  kind!: CaptureJob['kind'];
  status!: CaptureJob['status'];

  @ApiProperty({ type: [CaptureDraftDto] })
  drafts!: CaptureDraft[];

  @ApiProperty({ type: [String] })
  transactionIds!: string[];

  createdBy!: string;
  createdAt!: string;
  updatedAt!: string;
  confirmedAt!: string | null;
}

export class ConfirmCaptureEntryDto implements ConfirmCaptureEntry {
  @ApiProperty({ description: 'Index into the job drafts array' })
  @IsInt()
  @Min(0)
  draftIndex!: number;

  @ApiProperty()
  @IsUUID()
  accountId!: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;
}

export class ConfirmCaptureJobDto implements ConfirmCaptureJobInput {
  @ApiProperty({ type: [ConfirmCaptureEntryDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ConfirmCaptureEntryDto)
  entries!: ConfirmCaptureEntry[];
}

export class ConfirmCaptureJobResultDto {
  @ApiProperty()
  jobId!: string;

  @ApiProperty({ type: [String] })
  transactionIds!: string[];
}
