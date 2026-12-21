import { Body, Controller, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '@kbuddy/auth';
import { CorrelationId, CurrentUser } from '@kbuddy/service-kit';
import type {
  ConfirmVerificationInput,
  RequestEmailChangeInput,
  RequestPasswordChangeInput,
  RequestPhoneChangeInput,
} from '@kbuddy/types';
import { IsEmail, IsIn, IsString, Length, Matches, MaxLength, ValidateIf } from 'class-validator';
import { VerificationService } from './verification.service.js';

export class RequestEmailChangeDto implements RequestEmailChangeInput {
  @ApiProperty({ format: 'email' })
  @IsEmail({}, { message: 'Enter a valid email address' })
  @MaxLength(320)
  email!: string;
}

export class RequestPhoneChangeDto implements RequestPhoneChangeInput {
  @ApiProperty({ type: String, nullable: true, example: '+1 555 010 2233' })
  @ValidateIf((_, value) => value !== null)
  @Matches(/^\+?[0-9][0-9\s()-]{4,30}$/, { message: 'Enter a valid phone number' })
  phone!: string | null;
}

export class RequestPasswordChangeDto implements RequestPasswordChangeInput {
  @ApiProperty({ minLength: 8, maxLength: 128, format: 'password' })
  @IsString()
  @Length(8, 128, { message: 'Use at least 8 characters' })
  password!: string;
}

export class ConfirmVerificationDto implements ConfirmVerificationInput {
  @ApiProperty({ enum: ['email', 'phone', 'password'] })
  @IsIn(['email', 'phone', 'password'])
  type!: ConfirmVerificationInput['type'];

  @ApiProperty({ example: '123456' })
  @Matches(/^[0-9]{6}$/, { message: 'Enter the 6-digit code' })
  code!: string;
}

@ApiTags('verification')
@Controller({ path: 'users/me', version: '1' })
export class VerificationController {
  constructor(private readonly verification: VerificationService) {}

  @Post('email-change')
  @ApiOperation({ summary: 'Request an OTP to change the sign-in email' })
  @ApiOkResponse({ description: 'Challenge created and code sent' })
  requestEmailChange(
    @CurrentUser() user: AuthUser,
    @Body() body: RequestEmailChangeDto,
    @CorrelationId() correlationId: string,
  ) {
    return this.verification.request(
      user,
      'email',
      { email: body.email.trim().toLowerCase() },
      correlationId,
    );
  }

  @Post('phone-change')
  @ApiOperation({ summary: 'Request an OTP to change the phone number' })
  requestPhoneChange(
    @CurrentUser() user: AuthUser,
    @Body() body: RequestPhoneChangeDto,
    @CorrelationId() correlationId: string,
  ) {
    return this.verification.request(user, 'phone', { phone: body.phone }, correlationId);
  }

  @Post('password-change')
  @ApiOperation({ summary: 'Request an OTP to change the password' })
  requestPasswordChange(
    @CurrentUser() user: AuthUser,
    @Body() body: RequestPasswordChangeDto,
    @CorrelationId() correlationId: string,
  ) {
    return this.verification.request(user, 'password', { password: body.password }, correlationId);
  }

  @Post('verification/confirm')
  @ApiOperation({ summary: 'Confirm an OTP challenge — applies the pending change' })
  async confirm(
    @CurrentUser() user: AuthUser,
    @Body() body: ConfirmVerificationDto,
    @CorrelationId() correlationId: string,
  ) {
    await this.verification.confirm(user, body.type, body.code, correlationId);
    return { confirmed: true };
  }
}
