import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthUser } from '@kbuddy/auth';
import { CorrelationId, CurrentUser, PageQueryDto } from '@kbuddy/service-kit';
import {
  CreatedInvitationDto,
  CreateInvitationDto,
  CreateOrganizationDto,
  CreateWorkspaceDto,
  UpdateWorkspaceDto,
  InvitationDto,
  MembershipDto,
  SendMailDto,
  MembershipPageDto,
  OrganizationDto,
  OrganizationPageDto,
  UpdateMemberRoleDto,
  UpdateOrganizationDto,
  WorkspaceDto,
} from './dto.js';
import { InvitationsService } from './invitations.service.js';
import { MembersService } from './members.service.js';
import { OrganizationsService } from './organizations.service.js';

const OrgId = () => Param('orgId', ParseUUIDPipe);

@ApiTags('organizations')
@Controller({ path: 'organizations', version: '1' })
export class OrganizationsController {
  constructor(
    private readonly organizations: OrganizationsService,
    private readonly members: MembersService,
    private readonly invitations: InvitationsService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Create an organization owned by the caller' })
  @ApiCreatedResponse({ type: OrganizationDto })
  create(
    @CurrentUser() user: AuthUser,
    @Body() body: CreateOrganizationDto,
    @CorrelationId() correlationId: string,
  ) {
    return this.organizations.create(user, body, correlationId);
  }

  @Get()
  @ApiOperation({ summary: 'List organizations the caller belongs to' })
  @ApiOkResponse({ type: OrganizationPageDto })
  list(@CurrentUser() user: AuthUser, @Query() query: PageQueryDto) {
    return this.organizations.listForUser(user.id, query);
  }

  @Get(':orgId')
  @ApiOkResponse({ type: OrganizationDto })
  get(@CurrentUser() user: AuthUser, @OrgId() orgId: string) {
    return this.organizations.get(orgId, user.id);
  }

  @Patch(':orgId')
  @ApiOkResponse({ type: OrganizationDto })
  update(
    @CurrentUser() user: AuthUser,
    @OrgId() orgId: string,
    @Body() body: UpdateOrganizationDto,
  ) {
    return this.organizations.update(orgId, user.id, body);
  }

  @Get(':orgId/workspaces')
  @ApiOkResponse({ type: [WorkspaceDto] })
  listWorkspaces(@CurrentUser() user: AuthUser, @OrgId() orgId: string) {
    return this.organizations.listWorkspaces(orgId, user.id);
  }

  @Post(':orgId/workspaces')
  @ApiCreatedResponse({ type: WorkspaceDto })
  createWorkspace(
    @CurrentUser() user: AuthUser,
    @OrgId() orgId: string,
    @Body() body: CreateWorkspaceDto,
  ) {
    return this.organizations.createWorkspace(orgId, user.id, body);
  }

  @Patch(':orgId/workspaces/:workspaceId')
  @ApiOkResponse({ type: WorkspaceDto })
  updateWorkspace(
    @CurrentUser() user: AuthUser,
    @OrgId() orgId: string,
    @Param('workspaceId') workspaceId: string,
    @Body() body: UpdateWorkspaceDto,
  ) {
    return this.organizations.updateWorkspace(orgId, user.id, workspaceId, body);
  }

  @Delete(':orgId/workspaces/:workspaceId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a workspace — product data scoped to it becomes unreachable' })
  @ApiNoContentResponse()
  deleteWorkspace(
    @CurrentUser() user: AuthUser,
    @OrgId() orgId: string,
    @Param('workspaceId') workspaceId: string,
  ) {
    return this.organizations.deleteWorkspace(orgId, user.id, workspaceId);
  }

  @Get(':orgId/members')
  @ApiOkResponse({ type: MembershipPageDto })
  listMembers(@CurrentUser() user: AuthUser, @OrgId() orgId: string, @Query() query: PageQueryDto) {
    return this.members.list(orgId, user.id, query);
  }

  @Patch(':orgId/members/:userId')
  @ApiOperation({ summary: "Change a member's role" })
  @ApiOkResponse({ type: MembershipDto })
  updateMemberRole(
    @CurrentUser() user: AuthUser,
    @OrgId() orgId: string,
    @Param('userId') userId: string,
    @Body() body: UpdateMemberRoleDto,
  ) {
    return this.members.updateRole(orgId, user.id, userId, body.role);
  }

  @Delete(':orgId/members/:userId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Remove a member, or leave the organization' })
  @ApiNoContentResponse()
  removeMember(
    @CurrentUser() user: AuthUser,
    @OrgId() orgId: string,
    @Param('userId') userId: string,
    @CorrelationId() correlationId: string,
  ) {
    return this.members.remove(orgId, user.id, userId, correlationId);
  }

  @Get(':orgId/invitations')
  @ApiOperation({ summary: 'List pending invitations' })
  @ApiOkResponse({ type: [InvitationDto] })
  listInvitations(@CurrentUser() user: AuthUser, @OrgId() orgId: string) {
    return this.invitations.listPending(orgId, user.id);
  }

  @Post(':orgId/invitations')
  @ApiOperation({ summary: 'Invite someone by email; replaces any pending invitation for them' })
  @ApiCreatedResponse({ type: CreatedInvitationDto })
  createInvitation(
    @CurrentUser() user: AuthUser,
    @OrgId() orgId: string,
    @Body() body: CreateInvitationDto,
    @CorrelationId() correlationId: string,
  ) {
    return this.invitations.create(orgId, user, body, correlationId);
  }

  @Delete(':orgId/invitations/:invitationId')
  @HttpCode(204)
  @ApiNoContentResponse()
  revokeInvitation(
    @CurrentUser() user: AuthUser,
    @OrgId() orgId: string,
    @Param('invitationId', ParseUUIDPipe) invitationId: string,
  ) {
    return this.invitations.revoke(orgId, user.id, invitationId);
  }

  @Post(':orgId/mail')
  @ApiOperation({
    summary: 'Send transactional email through the organization SMTP settings (product services)',
  })
  sendMail(@CurrentUser() user: AuthUser, @OrgId() orgId: string, @Body() body: SendMailDto) {
    return this.organizations.sendMail(orgId, user.id, body);
  }
}
