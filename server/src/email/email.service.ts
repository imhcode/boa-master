import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class EmailService {
  private transporter: nodemailer.Transporter | null = null;
  private devMode: boolean;

  constructor(private readonly configService: ConfigService) {
    const smtpPass = this.configService.get<string>('SMTP_PASS') ?? '';

    this.devMode =
      !smtpPass || smtpPass === 'app-password-here' || !smtpPass.length;

    if (this.devMode) {
      console.log('[EmailService] DEV MODE: emails will be logged to console');
      return;
    }

    this.transporter = nodemailer.createTransport({
      host: this.configService.get<string>('SMTP_HOST'),
      port: this.configService.get<number>('SMTP_PORT') ?? 587,
      secure: false,
      auth: {
        user: this.configService.get<string>('SMTP_USER'),
        pass: smtpPass,
      },
    });
  }

  async sendVerificationPin(
    email: string,
    pin: string,
    displayName: string,
  ): Promise<void> {
    const html = `
      <div style="max-width: 480px; margin: 0 auto; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0a0a0a; border-radius: 16px; overflow: hidden;">
        <div style="background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%); padding: 32px 24px; text-align: center;">
          <h1 style="color: #fff; margin: 0; font-size: 24px; font-weight: 700;">BY ONE AYO</h1>
          <p style="color: rgba(255,255,255,0.8); margin: 8px 0 0; font-size: 14px;">Train your thinking through AI debate</p>
        </div>
        <div style="padding: 32px 24px; background: #111;">
          <p style="color: #e5e5e5; font-size: 16px; margin: 0 0 24px;">Hi <strong style="color: #fff;">${displayName}</strong>,</p>
          <p style="color: #a3a3a3; font-size: 14px; margin: 0 0 24px;">Your verification code is:</p>
          <div style="background: #1a1a2e; border-radius: 12px; padding: 20px; text-align: center; border: 1px solid #2a2a3e;">
            <span style="font-size: 36px; font-weight: 700; letter-spacing: 8px; color: #a78bfa; font-family: 'Courier New', monospace;">${pin}</span>
          </div>
          <p style="color: #737373; font-size: 12px; margin: 24px 0 0; text-align: center;">This code expires in 10 minutes. Do not share it with anyone.</p>
        </div>
        <div style="padding: 16px 24px; background: #0a0a0a; text-align: center; border-top: 1px solid #1a1a1a;">
          <p style="color: #525252; font-size: 11px; margin: 0;">&copy; 2026 BY ONE AYO. All rights reserved.</p>
        </div>
      </div>
    `;

    if (this.devMode) {
      console.log(`\n[EmailService] DEV — Verification PIN for ${email}:`);
      console.log(`  PIN: ${pin}`);
      console.log(`  User: ${displayName}\n`);
      return;
    }

    await this.transporter!.sendMail({
      from: `"BY ONE AYO" <${this.configService.get<string>('SMTP_FROM') ?? this.configService.get<string>('SMTP_USER')}>`,
      to: email,
      subject: 'Your BY ONE AYO Verification Code',
      html,
    });
  }
}
