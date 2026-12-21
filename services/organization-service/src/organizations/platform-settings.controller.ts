import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiProperty } from '@nestjs/swagger';
import type { PlatformSmtpSettings } from '@kbuddy/types';
import { SmtpSettingsDto } from './dto.js';
import { PlatformSettingsService } from './platform-settings.service.js';

class PlatformSmtpViewDto implements PlatformSmtpSettings {
  @ApiProperty({ nullable: true }) host!: string | null;
  @ApiProperty({ nullable: true }) port!: number | null;
  @ApiProperty({ nullable: true }) secure!: boolean | null;
  @ApiProperty({ nullable: true }) username!: string | null;
  @ApiProperty({ nullable: true }) fromEmail!: string | null;
  @ApiProperty({ nullable: true }) fromName!: string | null;
  @ApiProperty() hasPassword!: boolean;
  @ApiProperty({ nullable: true }) updatedAt!: string | null;
}

@ApiTags('platform-settings')
@Controller({ path: 'platform/settings', version: '1' })
export class PlatformSettingsController {
  constructor(private readonly settings: PlatformSettingsService) {}

  @Get('smtp')
  @ApiOperation({ summary: 'Read the platform-wide default SMTP settings' })
  @ApiOkResponse({ type: PlatformSmtpViewDto })
  getSmtp() {
    return this.settings.getSmtp();
  }

  @Put('smtp')
  @ApiOperation({
    summary: 'Update the platform-wide default SMTP settings (organizations inherit per-field)',
  })
  @ApiOkResponse({ type: PlatformSmtpViewDto })
  updateSmtp(@Body() body: SmtpSettingsDto) {
    return this.settings.updateSmtp(body);
  }
}
