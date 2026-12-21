import { Controller, Get, Param } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '@kbuddy/service-kit';
import { OrganizationsService } from './organizations.service.js';

@ApiTags('public')
@Public()
@Controller({ path: 'public/organizations', version: '1' })
export class PublicOrganizationsController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Get(':orgSlug/workspaces/:workspaceSlug')
  @ApiOperation({
    summary: 'Resolve an organization and workspace by slug for public booking pages',
  })
  @ApiOkResponse({ description: 'Public-safe organization, workspace, and staff names' })
  workspaceInfo(@Param('orgSlug') orgSlug: string, @Param('workspaceSlug') workspaceSlug: string) {
    return this.organizations.publicWorkspaceInfo(orgSlug, workspaceSlug);
  }
}
