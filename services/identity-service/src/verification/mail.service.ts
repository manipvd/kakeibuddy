import { Logger } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import type { Env } from '../env.js';

/**
 * Platform-level mail delivery for verification codes. Unlike organization mail, this is
 * configured from the environment — a user verifying their profile is not yet tied to any
 * organization. In development without SMTP configured, codes are logged instead of sent
 * so the flow stays exercisable.
 */
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter?: Transporter | null;

  constructor(private readonly env: Env) {}

  private transport(): Transporter | null {
    if (this.transporter !== undefined) return this.transporter;
    if (!this.env.SMTP_HOST || !this.env.SMTP_PORT || !this.env.SMTP_FROM_EMAIL) {
      this.transporter = null;
      return null;
    }
    this.transporter = nodemailer.createTransport({
      host: this.env.SMTP_HOST,
      port: this.env.SMTP_PORT,
      secure: this.env.SMTP_SECURE ?? this.env.SMTP_PORT === 465,
      auth: this.env.SMTP_USERNAME
        ? { user: this.env.SMTP_USERNAME, pass: this.env.SMTP_PASSWORD ?? '' }
        : undefined,
      connectionTimeout: 10_000,
      socketTimeout: 15_000,
    });
    return this.transporter;
  }

  /** Returns false when mail is not configured — the caller surfaces that delivery didn't happen. */
  async sendVerificationCode(to: string, code: string, subject: string): Promise<boolean> {
    const transporter = this.transport();
    if (!transporter) {
      this.logger.warn(`verification code for ${to}: ${code} (SMTP not configured — dev fallback)`);
      return false;
    }
    await transporter.sendMail({
      from: this.env.SMTP_FROM_NAME
        ? `"${this.env.SMTP_FROM_NAME}" <${this.env.SMTP_FROM_EMAIL}>`
        : this.env.SMTP_FROM_EMAIL,
      to,
      subject,
      text: `Your KakeiBuddy verification code is ${code}. It expires in 10 minutes. If you did not request it, ignore this email.`,
    });
    return true;
  }
}
