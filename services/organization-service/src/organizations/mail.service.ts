import { Injectable, Logger } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import { PlatformSettingsService } from './platform-settings.service.js';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export type MailSendResult = { sent: boolean; reason?: 'smtp_not_configured' | 'delivery_failed' };

/**
 * Organization-scoped mail delivery. Config resolves org-level SMTP over the
 * platform default per field; a fully-unconfigured org simply skips sending
 * (returns { sent: false }) so invite flows degrade to copy-link gracefully.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporters = new Map<string, Transporter>();

  constructor(private readonly settings: PlatformSettingsService) {}

  async send(organizationId: string, message: MailMessage): Promise<MailSendResult> {
    const smtp = await this.settings.resolveSmtp(organizationId).catch(() => null);
    if (!smtp?.host || !smtp.port || !smtp.fromEmail) {
      return { sent: false, reason: 'smtp_not_configured' };
    }

    const key = `${smtp.host}:${smtp.port}:${smtp.username ?? ''}:${smtp.secure}`;
    let transporter = this.transporters.get(key);
    if (!transporter) {
      transporter = nodemailer.createTransport({
        host: smtp.host,
        port: smtp.port,
        secure: smtp.secure ?? smtp.port === 465,
        auth: smtp.username ? { user: smtp.username, pass: smtp.password ?? '' } : undefined,
        connectionTimeout: 10_000,
        socketTimeout: 15_000,
      });
      this.transporters.set(key, transporter);
    }

    try {
      await transporter.sendMail({
        from: smtp.fromName ? `"${smtp.fromName}" <${smtp.fromEmail}>` : smtp.fromEmail,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      });
      return { sent: true };
    } catch (error) {
      this.transporters.delete(key);
      this.logger.warn(`mail delivery failed for org ${organizationId}: ${String(error)}`);
      return { sent: false, reason: 'delivery_failed' };
    }
  }
}
