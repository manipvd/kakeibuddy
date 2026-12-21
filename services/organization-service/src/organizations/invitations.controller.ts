import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '@kbuddy/auth';
import { CorrelationId, CurrentUser } from '@kbuddy/service-kit';
import { AcceptInvitationDto, OrganizationDto } from './dto.js';
import { InvitationsService } from './invitations.service.js';

@ApiTags('invitations')
@Controller({ path: 'invitations', version: '1' })
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @Post('accept')
  @HttpCode(200)
  @ApiOperation({ summary: 'Join an organization using an invitation token' })
  @ApiOkResponse({ type: OrganizationDto })
  accept(
    @CurrentUser() user: AuthUser,
    @Body() body: AcceptInvitationDto,
    @CorrelationId() correlationId: string,
  ) {
    return this.invitations.accept(user, body.token, correlationId);
  }
}
