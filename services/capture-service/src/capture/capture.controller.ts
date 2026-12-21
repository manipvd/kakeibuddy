import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiConsumes,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { extractBearerToken, type AuthUser } from '@kbuddy/auth';
import { CorrelationId, CurrentUser, type ServiceRequest } from '@kbuddy/service-kit';
import { AppError, ERROR_CODES } from '@kbuddy/utilities';
import { CaptureService } from './capture.service.js';
import {
  CaptureJobDto,
  ConfirmCaptureJobDto,
  ConfirmCaptureJobResultDto,
  CreateCaptureJobDto,
} from './dto.js';
import type { CaptureJob, ConfirmCaptureJobResult } from '@kbuddy/types';

const bearer = (request: ServiceRequest) => {
  const token = extractBearerToken(request.headers.authorization);
  if (!token) throw new Error('Authenticated request missing bearer token');
  return token;
};

/** Minimal multer file shape (avoids depending on @types/multer). */
interface UploadedImage {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const IMAGE_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);

@ApiTags('capture')
@Controller({ path: 'capture/organizations/:orgId/workspaces/:workspaceId', version: '1' })
export class CaptureController {
  constructor(private readonly capture: CaptureService) {}

  @Post('jobs')
  @ApiOperation({ summary: 'Parse pasted SMS/receipt text into transaction drafts' })
  @ApiCreatedResponse({ type: CaptureJobDto })
  createJob(
    @Req() request: ServiceRequest,
    @CurrentUser() user: AuthUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Body() body: CreateCaptureJobDto,
  ): Promise<CaptureJob> {
    return this.capture.createJob(orgId, workspaceId, bearer(request), user.id, body);
  }

  @Post('jobs/image')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a receipt photo — OCR extracts text into transaction drafts' })
  @ApiCreatedResponse({ type: CaptureJobDto })
  @UseInterceptors(
    FileInterceptor('image', {
      limits: { fileSize: MAX_IMAGE_BYTES },
      fileFilter: (_req, file, cb) => {
        cb(null, IMAGE_MIME.has(file.mimetype));
      },
    }),
  )
  createImageJob(
    @Req() request: ServiceRequest,
    @CurrentUser() user: AuthUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @UploadedFile() file?: UploadedImage,
  ): Promise<CaptureJob> {
    if (!file?.buffer?.length) {
      throw new AppError(
        400,
        ERROR_CODES.VALIDATION_FAILED,
        'An image file field named "image" is required',
      );
    }
    return this.capture.createImageJob(orgId, workspaceId, bearer(request), user.id, {
      buffer: file.buffer,
      mimeType: file.mimetype,
    });
  }

  @Get('jobs')
  @ApiOkResponse({ type: [CaptureJobDto] })
  listJobs(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
  ): Promise<CaptureJob[]> {
    return this.capture.listJobs(orgId, workspaceId, bearer(request));
  }

  @Get('jobs/:jobId')
  @ApiOkResponse({ type: CaptureJobDto })
  getJob(
    @Req() request: ServiceRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('jobId', ParseUUIDPipe) jobId: string,
  ): Promise<CaptureJob> {
    return this.capture.getJob(orgId, workspaceId, jobId, bearer(request));
  }

  @Post('jobs/:jobId/confirm')
  @ApiOperation({ summary: 'Post selected drafts to the ledger as transactions' })
  @ApiOkResponse({ type: ConfirmCaptureJobResultDto })
  confirmJob(
    @Req() request: ServiceRequest,
    @CorrelationId() correlationId: string | undefined,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('jobId', ParseUUIDPipe) jobId: string,
    @Body() body: ConfirmCaptureJobDto,
  ): Promise<ConfirmCaptureJobResult> {
    return this.capture.confirmJob(orgId, workspaceId, jobId, bearer(request), correlationId, body);
  }
}
