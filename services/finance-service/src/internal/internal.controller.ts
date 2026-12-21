import {
  Body,
  Controller,
  Headers,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { Public } from '@kbuddy/service-kit';
import { CreateTransactionDto } from '../finance/dto.js';
import { FinanceService } from '../finance/finance.service.js';

export const INTERNAL_SERVICE_KEY = Symbol('INTERNAL_SERVICE_KEY');

/** Internal create accepts an explicit creator — there is no user token to derive one from. */
export class InternalCreateTransactionDto extends CreateTransactionDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  createdBy?: string;
}

/**
 * Service-to-service endpoints — never routed through the gateway, reachable only on the
 * service's own port. Every route requires the shared INTERNAL_SERVICE_KEY header; when the
 * key is unset the endpoints are disabled entirely.
 */
@ApiTags('internal')
@Public()
@Controller({ path: 'internal/finance', version: '1' })
export class InternalController {
  constructor(
    private readonly finance: FinanceService,
    @Inject(INTERNAL_SERVICE_KEY) private readonly serviceKey: string | undefined,
  ) {}

  private checkKey(key: string | undefined) {
    if (!this.serviceKey) {
      throw new ServiceUnavailableException('Internal endpoints are not configured');
    }
    if (key !== this.serviceKey) {
      throw new UnauthorizedException('Invalid service key');
    }
  }

  @Post('organizations/:orgId/workspaces/:workspaceId/transactions')
  @ApiOperation({ summary: 'Create a transaction on behalf of a trusted service' })
  createTransaction(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Headers('x-service-key') key: string | undefined,
    @Body() body: InternalCreateTransactionDto,
  ) {
    this.checkKey(key);
    const { createdBy, ...input } = body;
    return this.finance.createTransactionInternal(
      orgId,
      workspaceId,
      createdBy ?? 'service',
      undefined,
      input,
    );
  }
}
