import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  INVITATION_STATUSES,
  ORG_ROLES,
  SLUG_PATTERN,
  type AcceptInvitationInput,
  type CreatedInvitation,
  type CreateInvitationInput,
  type CreateOrganizationInput,
  type CreateWorkspaceInput,
  type UpdateWorkspaceInput,
  type Invitation,
  type InvitationStatus,
  type Membership,
  type OrganizationWithRole,
  type OrgRole,
  SendMailInput,
  type Paginated,
  type UpdateMemberRoleInput,
  type UpdateOrganizationInput,
  type Workspace,
} from '@kbuddy/types';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const SLUG_MESSAGE = 'slug may contain lowercase letters, numbers and single hyphens';

export class CreateOrganizationDto implements CreateOrganizationInput {
  @ApiProperty({ minLength: 2, maxLength: 80 })
  @Transform(trim)
  @IsString()
  @Length(2, 80)
  name!: string;

  @ApiPropertyOptional({
    description: 'Derived from the name when omitted',
    example: 'acme-studio',
  })
  @IsOptional()
  @Length(2, 48)
  @Matches(SLUG_PATTERN, { message: SLUG_MESSAGE })
  slug?: string;
}

export class SmtpSettingsDto {
  @ApiProperty({ required: false, nullable: true })
  @IsOptional()
  @IsString()
  @Length(1, 200)
  host?: string | null;

  @ApiProperty({ required: false, nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  port?: number | null;

  @ApiProperty({ required: false, nullable: true })
  @IsOptional()
  @IsBoolean()
  secure?: boolean | null;

  @ApiProperty({ required: false, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  username?: string | null;

  @ApiProperty({ required: false, nullable: true, description: 'Write-only — never returned' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  password?: string | null;

  @ApiProperty({ required: false, nullable: true })
  @IsOptional()
  @IsEmail()
  @MaxLength(200)
  fromEmail?: string | null;

  @ApiProperty({ required: false, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  fromName?: string | null;
}

export class UpdateOrganizationDto implements UpdateOrganizationInput {
  @ApiProperty({ required: false, minLength: 2, maxLength: 80 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(2, 80)
  name?: string;

  @ApiProperty({ required: false, nullable: true, description: 'Image data URL, max ~256 KB' })
  @IsOptional()
  @IsString()
  @MaxLength(350_000)
  logoDataUrl?: string | null;

  @ApiProperty({ required: false, nullable: true, description: 'ISO 3166-1 alpha-2' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z]{2}$/)
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  country?: string | null;

  @ApiProperty({ required: false, type: SmtpSettingsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => SmtpSettingsDto)
  smtp?: SmtpSettingsDto | null;
}

export class CreateWorkspaceDto implements CreateWorkspaceInput {
  @ApiProperty({ minLength: 2, maxLength: 80 })
  @Transform(trim)
  @IsString()
  @Length(2, 80)
  name!: string;

  @ApiPropertyOptional({ description: 'Derived from the name when omitted' })
  @IsOptional()
  @Length(2, 48)
  @Matches(SLUG_PATTERN, { message: SLUG_MESSAGE })
  slug?: string;
}

export class UpdateWorkspaceDto implements UpdateWorkspaceInput {
  @ApiProperty({ minLength: 2, maxLength: 80 })
  @Transform(trim)
  @IsString()
  @Length(2, 80)
  name!: string;

  @ApiPropertyOptional({ description: 'Derived from the name when omitted' })
  @IsOptional()
  @Length(2, 48)
  @Matches(SLUG_PATTERN, { message: SLUG_MESSAGE })
  slug?: string;
}

export class CreateInvitationDto implements CreateInvitationInput {
  @ApiProperty({ format: 'email' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ enum: ['admin', 'member'] })
  @IsIn(['admin', 'member'])
  role!: 'admin' | 'member';
}

export class UpdateMemberRoleDto implements UpdateMemberRoleInput {
  @ApiProperty({ enum: ORG_ROLES })
  @IsIn(ORG_ROLES)
  role!: OrgRole;
}

export class AcceptInvitationDto implements AcceptInvitationInput {
  @ApiProperty()
  @IsString()
  @Length(1, 256)
  token!: string;
}

export class OrganizationSmtpViewDto {
  @ApiProperty({ nullable: true }) host!: string | null;
  @ApiProperty({ nullable: true }) port!: number | null;
  @ApiProperty({ nullable: true }) secure!: boolean | null;
  @ApiProperty({ nullable: true }) username!: string | null;
  @ApiProperty({ nullable: true }) fromEmail!: string | null;
  @ApiProperty({ nullable: true }) fromName!: string | null;
  @ApiProperty({ description: 'True when a password is stored; the password is never returned' })
  hasPassword!: boolean;
}

export class OrganizationDto implements OrganizationWithRole {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() slug!: string;
  @ApiProperty({ enum: ORG_ROLES, description: "The caller's role in this organization" })
  role!: OrgRole;
  @ApiProperty({ nullable: true }) logoDataUrl!: string | null;
  @ApiProperty({ nullable: true, description: 'ISO 3166-1 alpha-2; null = unset' })
  country!: string | null;
  @ApiProperty({ type: OrganizationSmtpViewDto }) smtp!: OrganizationSmtpViewDto;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
}

export class WorkspaceDto implements Workspace {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) organizationId!: string;
  @ApiProperty() name!: string;
  @ApiProperty() slug!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class MembershipDto implements Membership {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) organizationId!: string;
  @ApiProperty() userId!: string;
  @ApiProperty() email!: string;
  @ApiProperty() displayName!: string;
  @ApiProperty({ enum: ORG_ROLES }) role!: OrgRole;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class InvitationDto implements Invitation {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) organizationId!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ enum: ORG_ROLES }) role!: OrgRole;
  @ApiProperty({ enum: INVITATION_STATUSES }) status!: InvitationStatus;
  @ApiProperty({ format: 'date-time' }) expiresAt!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class CreatedInvitationDto extends InvitationDto implements CreatedInvitation {
  @ApiProperty({
    description: 'Shown once. Share it with the invitee; it cannot be retrieved later.',
  })
  token!: string;
}

abstract class PageDto {
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
  @ApiProperty() total!: number;
}

export class OrganizationPageDto extends PageDto implements Paginated<OrganizationWithRole> {
  @ApiProperty({ type: [OrganizationDto] }) items!: OrganizationDto[];
}

export class MembershipPageDto extends PageDto implements Paginated<Membership> {
  @ApiProperty({ type: [MembershipDto] }) items!: MembershipDto[];
}

export class SendMailDto implements SendMailInput {
  @ApiProperty({ format: 'email' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  @MaxLength(254)
  to!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  subject!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50_000)
  text!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100_000)
  html?: string;
}
