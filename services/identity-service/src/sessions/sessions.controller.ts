import { Controller, Delete, Get, HttpCode, Param } from '@nestjs/common';
import {
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthUser } from '@kbuddy/auth';
import { CurrentUser } from '@kbuddy/service-kit';
import type { UserSession } from '@kbuddy/types';
import { AppError } from '@kbuddy/utilities';
import { KeycloakAdminClient } from './keycloak-admin.client.js';

export class UserSessionDto implements UserSession {
  @ApiProperty() id!: string;
  @ApiProperty({ type: String, nullable: true }) ipAddress!: string | null;
  @ApiProperty({ format: 'date-time' }) startedAt!: string;
  @ApiProperty({ format: 'date-time' }) lastAccessAt!: string;
  @ApiProperty({ type: [String] }) clients!: string[];
  @ApiProperty() current!: boolean;
}

@ApiTags('sessions')
@Controller({ path: 'sessions', version: '1' })
export class SessionsController {
  constructor(private readonly keycloak: KeycloakAdminClient) {}

  @Get()
  @ApiOperation({ summary: "List the caller's active sign-in sessions" })
  @ApiOkResponse({ type: [UserSessionDto] })
  async list(@CurrentUser() user: AuthUser): Promise<UserSession[]> {
    const sessions = await this.keycloak.listUserSessions(user.id);
    return sessions.map((s) => ({
      id: s.id,
      ipAddress: s.ipAddress ?? null,
      startedAt: new Date(s.start).toISOString(),
      lastAccessAt: new Date(s.lastAccess).toISOString(),
      clients: Object.values(s.clients ?? {}),
      current: s.id === user.sessionId,
    }));
  }

  @Delete(':sessionId')
  @HttpCode(204)
  @ApiOperation({ summary: "Sign out one of the caller's sessions" })
  @ApiNoContentResponse()
  async revoke(@CurrentUser() user: AuthUser, @Param('sessionId') sessionId: string) {
    const sessions = await this.keycloak.listUserSessions(user.id);
    if (!sessions.some((s) => s.id === sessionId)) throw AppError.notFound('Session');
    await this.keycloak.deleteSession(sessionId);
  }
}
