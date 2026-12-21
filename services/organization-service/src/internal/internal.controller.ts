import {
  Body,
  Controller,
  Get,
  Headers,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '@kbuddy/service-kit';
import type { SendMailInput } from '@kbuddy/types';
import { SendMailDto } from '../organizations/dto.js';
import { OrganizationsService } from '../organizations/organizations.service.js';
import { MailService } from '../organizations/mail.service.js';

export const INTERNAL_SERVICE_KEY = Symbol('INTERNAL_SERVICE_KEY');

/**
 * Service-to-service endpoints — never routed through the gateway, reachable only on the
 * service's own port. Every route requires the shared INTERNAL_SERVICE_KEY header; when the
 * key is unset the endpoints are disabled entirely.
 */
@ApiTags('internal')
@Public()
@Controller({ path: 'internal', version: '1' })
export class InternalController {
  constructor(
    private readonly mail: MailService,
    private readonly organizations: OrganizationsService,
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

  @Get('workspaces/:workspaceId')
  @ApiOperation({ summary: 'Resolve which organization owns a workspace' })
  workspaceOrganization(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Headers('x-service-key') key: string | undefined,
  ) {
    this.checkKey(key);
    return this.organizations.workspaceOrganization(workspaceId);
  }

  @Post('organizations/:orgId/mail')
  @ApiOperation({ summary: 'Send transactional email on behalf of a product service' })
  sendMail(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Headers('x-service-key') key: string | undefined,
    @Body() body: SendMailDto,
  ) {
    this.checkKey(key);
    return this.mail.send(orgId, body as SendMailInput);
  }
}
