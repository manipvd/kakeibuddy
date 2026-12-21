import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '@kbuddy/auth';
import { CorrelationId, CurrentUser } from '@kbuddy/service-kit';
import { UpdateProfileDto, UserProfileDto } from './users.dto.js';
import { UsersService } from './users.service.js';

@ApiTags('users')
@Controller({ path: 'users', version: '1' })
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: "Get the caller's profile, provisioning it on first use" })
  @ApiOkResponse({ type: UserProfileDto })
  me(@CurrentUser() user: AuthUser, @CorrelationId() correlationId: string) {
    return this.users.getOrProvision(user, correlationId);
  }

  @Patch('me')
  @ApiOperation({ summary: "Update the caller's profile" })
  @ApiOkResponse({ type: UserProfileDto })
  updateMe(
    @CurrentUser() user: AuthUser,
    @Body() body: UpdateProfileDto,
    @CorrelationId() correlationId: string,
  ) {
    return this.users.update(user, body, correlationId);
  }
}
