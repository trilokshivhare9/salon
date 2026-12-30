import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter | null = null;
  private isConfigured = false;
  private readonly fromAddress: string;
  private readonly supportEmail: string;
  private readonly senderEmail: string;
  private readonly senderDomain: string;
  private readonly replyToAddress: string;

  constructor(private configService: ConfigService) {
    const host = this.configService.get<string>('SMTP_HOST') || process.env.SMTP_HOST;
    const port = Number(this.configService.get<string>('SMTP_PORT') || process.env.SMTP_PORT || 465);
    const secure = (this.configService.get<string>('SMTP_SECURE') || process.env.SMTP_SECURE) !== 'false';
    const user = (this.configService.get<string>('SMTP_USER') || process.env.SMTP_USER || '').trim();
    const pass = (this.configService.get<string>('SMTP_PASS') || process.env.SMTP_PASS || '').trim();
    this.supportEmail = (
      this.configService.get<string>('SUPPORT_EMAIL') ||
      process.env.SUPPORT_EMAIL ||
      'support@styleslot.in'
    ).trim();

    const configuredFrom = (
      this.configService.get<string>('SMTP_FROM') ||
      process.env.SMTP_FROM ||
      ''
    ).trim();

    // Align the From mailbox with SMTP_USER by default so Gmail/SMTP relays do not fail SPF/DMARC alignment.
    this.fromAddress =
      configuredFrom ||
      (user ? `"StyleSlot" <${user}>` : `"StyleSlot" <${this.supportEmail}>`);

    const angleMatch = this.fromAddress.match(/<([^>]+)>/);
    this.senderEmail = (angleMatch?.[1] || user || this.supportEmail).trim();
    this.senderDomain = (this.senderEmail.split('@')[1] || 'styleslot.in').toLowerCase();
    const supportDomain = (this.supportEmail.split('@')[1] || '').toLowerCase();
    this.replyToAddress =
      supportDomain && supportDomain === this.senderDomain
        ? this.supportEmail
        : this.senderEmail;

    if (user && pass) {
      try {
        const transportOptions: nodemailer.TransportOptions = {
          host: host || 'smtp.gmail.com',
          port: port || 465,
          secure,
          auth: { user, pass },
          connectionTimeout: 10000,
        } as any;

        this.transporter = nodemailer.createTransport(transportOptions);
        this.isConfigured = true;
        this.logger.log(`[MailService] SMTP configured with host: ${host || 'smtp.gmail.com'} on port ${port}`);
      } catch (err: any) {
        this.logger.warn(`[MailService] Failed to initialize SMTP transporter: ${err.message}. Using console fallback.`);
      }
    } else {
      this.logger.log(
        '[MailService] SMTP credentials not set. Running in development console-dispatch fallback mode.',
      );
    }
  }

  private escapeHtml(value: string): string {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private buildStyleSlotEmailShell(params: {
    subject: string;
    badge: string;
    headline: string;
    subtitle: string;
    bodyHtml: string;
    footerRecipient: string;
  }): string {
    const { subject, badge, headline, subtitle, bodyHtml, footerRecipient } = params;
    const safeSubject = this.escapeHtml(subject);
    const safeBadge = this.escapeHtml(badge);
    const safeHeadline = this.escapeHtml(headline);
    const safeSubtitle = this.escapeHtml(subtitle);
    const safeRecipient = this.escapeHtml(footerRecipient);
    const safeSupportEmail = this.escapeHtml(this.supportEmail);

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeSubject}</title>
</head>
<body style="margin:0;padding:0;background-color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F8FAFC;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:18px;overflow:hidden;box-shadow:0 10px 30px rgba(15,23,42,0.06);">
          <tr>
            <td style="background:linear-gradient(135deg,#109648 0%,#0B7A3B 100%);padding:26px 28px 22px;text-align:center;">
              <div style="display:inline-block;padding:5px 14px;border-radius:999px;background-color:rgba(255,255,255,0.16);border:1px solid rgba(255,255,255,0.28);color:#FFFFFF;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;margin-bottom:12px;">
                ${safeBadge}
              </div>
              <div style="font-size:24px;font-weight:900;letter-spacing:-0.02em;color:#FFFFFF;margin:0;">
                StyleSlot
              </div>
              <h1 style="margin:8px 0 4px;font-size:19px;font-weight:800;color:#FFFFFF;line-height:1.3;">
                ${safeHeadline}
              </h1>
              <p style="margin:0;font-size:13px;color:rgba(255,255,255,0.88);">
                ${safeSubtitle}
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 28px 24px;">
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="background-color:#F8FAFC;border-top:1px solid #E2E8F0;padding:18px 28px;text-align:center;font-size:12px;line-height:1.6;color:#64748B;">
              Need setup help? WhatsApp or Call <strong style="color:#0F172A;">+91 77470 32315</strong> &bull;
              <a href="mailto:${safeSupportEmail}" style="color:#109648;text-decoration:none;font-weight:600;">${safeSupportEmail}</a><br>
              Sent privately to ${safeRecipient} &bull; &copy; ${new Date().getFullYear()} StyleSlot Technologies (<a href="https://styleslot.in" style="color:#109648;text-decoration:none;">styleslot.in</a>)
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  }

  /**
   * Dispatches mail with consistent transactional headers, unique Message-ID, and domain-aligned Reply-To.
   */
  private async sendTransactionalMail(options: {
    to: string;
    subject: string;
    html: string;
    text: string;
  }): Promise<void> {
    if (!this.transporter) {
      throw new Error('SMTP transporter is not initialized');
    }
    const refId = randomUUID();
    await this.transporter.sendMail({
      from: this.fromAddress,
      to: options.to,
      replyTo: this.replyToAddress,
      subject: options.subject,
      html: options.html,
      text: options.text,
      messageId: `<${refId}@${this.senderDomain}>`,
      headers: {
        'X-Entity-Ref-ID': refId,
        'Auto-Submitted': 'auto-generated',
        'X-Auto-Response-Suppress': 'All',
      },
    });
  }

  /**
   * Minimal, lightweight transactional HTML layout for OTP codes.
   * Avoids heavy marketing styling, external links, and mismatched domain URLs that trigger Gmail spam filters.
   */
  private buildTransactionalOtpHtml(params: {
    subject: string;
    recipientName: string;
    introLine: string;
    otp: string;
    codeLabel: string;
    securityNote: string;
  }): string {
    const safeSubject = this.escapeHtml(params.subject);
    const safeOwner = this.escapeHtml(params.recipientName || 'Salon Owner');
    const safeIntro = this.escapeHtml(params.introLine);
    const safeOtp = this.escapeHtml(params.otp);
    const safeLabel = this.escapeHtml(params.codeLabel);
    const safeSecurityNote = this.escapeHtml(params.securityNote);

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeSubject}</title>
</head>
<body style="margin:0;padding:24px 12px;background-color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;">
          <tr>
            <td style="padding:24px 24px 20px;">
              <div style="font-size:16px;font-weight:700;color:#0B7A3B;margin-bottom:16px;">
                StyleSlot
              </div>
              <p style="margin:0 0 12px;font-size:15px;line-height:1.5;color:#0F172A;">
                Hi ${safeOwner},
              </p>
              <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155;">
                ${safeIntro}
              </p>
              <div style="background-color:#F1F5F9;border:1px solid #CBD5E1;border-radius:10px;padding:18px 14px;text-align:center;margin:0 0 18px;">
                <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#475569;margin-bottom:6px;">
                  ${safeLabel}
                </div>
                <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:32px;font-weight:800;letter-spacing:0.22em;color:#0F172A;">
                  ${safeOtp}
                </div>
              </div>
              <p style="margin:0 0 10px;font-size:13px;line-height:1.6;color:#475569;">
                This code expires in 10 minutes. For your security, never share it with anyone.
              </p>
              <p style="margin:0;font-size:13px;line-height:1.6;color:#64748B;">
                ${safeSecurityNote}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  }

  private async dispatchOtpEmail(params: {
    toEmail: string;
    otp: string;
    recipientName: string;
    subject: string;
    logTitle: string;
    introLine: string;
    codeLabel: string;
    securityNote: string;
    textIntro: string;
    unconfiguredErrorMessage: string;
    failedErrorPrefix: string;
  }): Promise<boolean> {
    const html = this.buildTransactionalOtpHtml({
      subject: params.subject,
      recipientName: params.recipientName,
      introLine: params.introLine,
      otp: params.otp,
      codeLabel: params.codeLabel,
      securityNote: params.securityNote,
    });

    const text = [
      `Hi ${params.recipientName || 'Salon Owner'},`,
      '',
      params.textIntro,
      `${params.codeLabel}: ${params.otp}`,
      '',
      'This code expires in 10 minutes. Never share it with anyone.',
      params.securityNote,
    ].join('\n');

    this.logger.log(`
================================================================================
📧 [MailService] ${params.logTitle}
To: ${params.toEmail} (${params.recipientName})
OTP CODE: [ ${params.otp} ]
Expires In: 10 minutes
================================================================================
    `);

    const isProduction =
      this.configService.get<string>('NODE_ENV') === 'production' ||
      process.env.NODE_ENV === 'production';

    if (!this.isConfigured || !this.transporter) {
      if (isProduction) {
        throw new ServiceUnavailableException(params.unconfiguredErrorMessage);
      }
      return true;
    }

    try {
      await this.sendTransactionalMail({
        to: params.toEmail,
        subject: params.subject,
        html,
        text,
      });
      this.logger.log(`[MailService] Sent ${params.codeLabel.toLowerCase()} to: ${params.toEmail}`);
      return true;
    } catch (err: any) {
      this.logger.error(`[MailService] Failed to send ${params.codeLabel.toLowerCase()} to ${params.toEmail}: ${err.message}`);
      if (isProduction) {
        throw new ServiceUnavailableException(`${params.failedErrorPrefix}: ${err.message}`);
      }
      return true;
    }
  }

  /**
   * Dispatches a 6-digit OTP email to verify salon owner's email during public registration.
   */
  async sendRegistrationEmailOtp(
    toEmail: string,
    otp: string,
    recipientName = 'Salon Owner',
  ): Promise<boolean> {
    return this.dispatchOtpEmail({
      toEmail,
      otp,
      recipientName,
      subject: `${otp} is your StyleSlot verification code`,
      logTitle: 'DISPATCHING REGISTRATION VERIFICATION OTP',
      introLine: 'Enter this 6-digit verification code on the StyleSlot registration screen to confirm your email address:',
      codeLabel: 'Verification Code',
      securityNote: 'If you did not try to register on StyleSlot, you can safely ignore this email.',
      textIntro: 'Enter this 6-digit verification code to confirm your StyleSlot registration email:',
      unconfiguredErrorMessage: 'Email verification service is not configured on the server.',
      failedErrorPrefix: 'Failed to send verification email',
    });
  }

  /**
   * Sends a branded StyleSlot welcome email after successful self-registration.
   */
  async sendSalonWelcomeEmail(params: {
    toEmail: string;
    ownerName: string;
    salonName: string;
    salonCode: string;
    slug: string;
    phone: string;
    whatsappMode?: string;
    portalLoginUrl?: string;
    bookingUrl?: string;
  }): Promise<{ sent: boolean; recipient: string; reason?: string }> {
    const isProduction =
      this.configService.get<string>('NODE_ENV') === 'production' ||
      process.env.NODE_ENV === 'production';

    const portalBase =
      this.configService.get<string>('SALON_ADMIN_URL') ||
      this.configService.get<string>('salonAdminUrl') ||
      this.configService.get<string>('FRONTEND_URL') ||
      (isProduction ? 'https://app.styleslot.in' : 'http://localhost:8082');
    const bookingBase =
      this.configService.get<string>('PUBLIC_BOOKING_URL') ||
      this.configService.get<string>('publicBookingUrl') ||
      this.configService.get<string>('FRONTEND_URL') ||
      (isProduction ? 'https://book.styleslot.in' : 'http://localhost:8085');
    const cleanBase = portalBase.replace(/\/+$/, '');
    const cleanBookingBase = bookingBase.replace(/\/+$/, '');
    const loginUrl = params.portalLoginUrl || `${cleanBase}/login`;
    const bookingUrl = params.bookingUrl || `${cleanBookingBase}/#book/${params.slug}`;

    const subject = `Welcome to StyleSlot — ${params.salonName} is ready!`;
    const safeOwner = this.escapeHtml(params.ownerName || 'Salon Owner');
    const safeSalon = this.escapeHtml(params.salonName);
    const safeCode = this.escapeHtml(params.salonCode);
    const safeEmail = this.escapeHtml(params.toEmail);
    const safePhone = this.escapeHtml(params.phone);
    const safeLoginUrl = this.escapeHtml(loginUrl);
    const safeBookingUrl = this.escapeHtml(bookingUrl);

    const bodyHtml = `
      <p style="margin:0 0 14px;font-size:15px;color:#0F172A;">Hi <strong>${safeOwner}</strong>,</p>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155;">
        Congratulations! Your workspace for <strong>${safeSalon}</strong> has been created on StyleSlot. Here are your workspace details:
      </p>

      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:14px;margin-bottom:20px;">
        <tr>
          <td style="padding:12px 16px;border-bottom:1px solid #E2E8F0;font-size:13px;color:#64748B;">Salon Name</td>
          <td align="right" style="padding:12px 16px;border-bottom:1px solid #E2E8F0;font-size:13px;font-weight:700;color:#0F172A;">${safeSalon}</td>
        </tr>
        <tr>
          <td style="padding:12px 16px;border-bottom:1px solid #E2E8F0;font-size:13px;color:#64748B;">WhatsApp Salon Code</td>
          <td align="right" style="padding:12px 16px;border-bottom:1px solid #E2E8F0;">
            <span style="display:inline-block;padding:3px 10px;border-radius:8px;background-color:#ECFDF5;border:1px solid #A7F3D0;font-family:monospace;font-size:13px;font-weight:800;color:#0B7A3B;">#${safeCode}</span>
          </td>
        </tr>
        <tr>
          <td style="padding:12px 16px;border-bottom:1px solid #E2E8F0;font-size:13px;color:#64748B;">Verified Login Email</td>
          <td align="right" style="padding:12px 16px;border-bottom:1px solid #E2E8F0;font-size:13px;font-weight:700;color:#0F172A;">${safeEmail}</td>
        </tr>
        <tr>
          <td style="padding:12px 16px;border-bottom:1px solid #E2E8F0;font-size:13px;color:#64748B;">Salon Mobile</td>
          <td align="right" style="padding:12px 16px;border-bottom:1px solid #E2E8F0;font-size:13px;font-weight:600;color:#334155;">${safePhone}</td>
        </tr>
        <tr>
          <td style="padding:12px 16px;font-size:13px;color:#64748B;">Booking Page</td>
          <td align="right" style="padding:12px 16px;font-size:12px;font-weight:600;">
            <a href="${safeBookingUrl}" style="color:#109648;text-decoration:none;word-break:break-all;">${safeBookingUrl}</a>
          </td>
        </tr>
      </table>

      <div style="text-align:center;margin:22px 0;">
        <a href="${safeLoginUrl}" style="display:inline-block;padding:13px 28px;background-color:#109648;color:#FFFFFF;text-decoration:none;border-radius:12px;font-size:14px;font-weight:800;">
          Open Salon Admin Portal &rarr;
        </a>
      </div>

      <div style="background-color:#ECFDF5;border:1px solid #A7F3D0;border-radius:12px;padding:14px 16px;font-size:13px;line-height:1.6;color:#065F46;">
        <strong>2 quick steps to go LIVE on WhatsApp:</strong><br>
        1. Add your services (or upload a rate-card photo with <strong>AI Menu Scanner</strong>).<br>
        2. Add at least 1 active stylist &mdash; your salon switches <strong>LIVE</strong> automatically.
      </div>
    `;

    const html = this.buildStyleSlotEmailShell({
      subject,
      badge: 'Workspace Created',
      headline: `Welcome to StyleSlot, ${params.salonName}`,
      subtitle: 'Zero-commission WhatsApp booking & live chair desk',
      bodyHtml,
      footerRecipient: params.toEmail,
    });

    const text = [
      `Welcome to StyleSlot, ${params.ownerName}!`,
      ``,
      `Your salon "${params.salonName}" is registered.`,
      `WhatsApp Salon Code: #${params.salonCode}`,
      `Verified Login Email: ${params.toEmail}`,
      `Salon Mobile: ${params.phone}`,
      `Salon Admin Login: ${loginUrl}`,
      `Customer Booking Page: ${bookingUrl}`,
      ``,
      `Next 2 steps to go LIVE:`,
      `1. Add your services (or scan a rate-card photo).`,
      `2. Add at least 1 active stylist.`,
    ].join('\n');

    this.logger.log(`
================================================================================
🎉 [MailService] DISPATCHING WELCOME EMAIL
To: ${params.toEmail} | Salon: ${params.salonName} (#${params.salonCode})
Login: ${loginUrl}
================================================================================
    `);

    if (!this.isConfigured || !this.transporter) {
      return { sent: false, recipient: params.toEmail, reason: 'SMTP not configured' };
    }

    try {
      await this.sendTransactionalMail({
        to: params.toEmail,
        subject,
        html,
        text,
      });
      this.logger.log(`[MailService] Sent welcome email for "${params.salonName}" to ${params.toEmail}`);
      return { sent: true, recipient: params.toEmail };
    } catch (err: any) {
      this.logger.warn(`[MailService] Failed to send welcome email to ${params.toEmail}: ${err.message}`);
      return { sent: false, recipient: params.toEmail, reason: err?.message || 'SMTP send failed' };
    }
  }

  /**
   * Dispatches a 6-digit StyleSlot OTP email for password reset.
   */
  async sendPasswordResetOtp(
    toEmail: string,
    otp: string,
    recipientName = 'Salon Owner',
  ): Promise<boolean> {
    return this.dispatchOtpEmail({
      toEmail,
      otp,
      recipientName,
      subject: `${otp} is your StyleSlot password reset code`,
      logTitle: 'DISPATCHING PASSWORD RESET CODE',
      introLine: 'We received a request to reset your StyleSlot password. Enter this 6-digit code to set a new password:',
      codeLabel: 'Password Reset Code',
      securityNote: 'If you did not request a password reset, you can safely ignore this email.',
      textIntro: 'We received a request to reset your StyleSlot password.',
      unconfiguredErrorMessage:
        'Email delivery service is not configured on the production server. Please configure SMTP credentials (SMTP_USER and SMTP_PASS) in production server environment (.env).',
      failedErrorPrefix: 'Failed to dispatch verification email',
    });
  }

  /**
   * Sends new salon owner credentials securely by email (Super Admin provisioned salons).
   */
  async sendSalonOnboardingCredentials(params: {
    toEmail: string;
    ownerName: string;
    salonName: string;
    salonCode: string;
    loginMobile: string;
    password: string;
    portalUrl: string;
    whatsappMode: string;
    whatsappBookingUrl?: string | null;
  }): Promise<{ sent: boolean; recipient: string; reason?: string }> {
    const {
      toEmail,
      ownerName,
      salonName,
      salonCode,
      loginMobile,
      password,
      portalUrl,
      whatsappMode,
      whatsappBookingUrl,
    } = params;

    const subject = `Welcome to StyleSlot — Owner Credentials for ${salonName}`;
    const safeOwner = this.escapeHtml(ownerName || 'Salon Owner');
    const safeSalon = this.escapeHtml(salonName);
    const safeCode = this.escapeHtml(salonCode);
    const safeMobile = this.escapeHtml(loginMobile);
    const safeEmail = this.escapeHtml(toEmail);
    const safePassword = this.escapeHtml(password);
    const safeMode = this.escapeHtml(whatsappMode || 'SHARED');
    const safePortalUrl = this.escapeHtml(portalUrl);
    const safeBookingUrl = whatsappBookingUrl ? this.escapeHtml(whatsappBookingUrl) : '';

    const bodyHtml = `
      <p style="margin:0 0 14px;font-size:15px;color:#0F172A;">Hi <strong>${safeOwner}</strong>,</p>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155;">
        Your salon <strong>${safeSalon}</strong> has been created on StyleSlot. Sign in with your verified login email and temporary password below:
      </p>

      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:14px;margin-bottom:20px;">
        <tr>
          <td style="padding:12px 16px;border-bottom:1px solid #E2E8F0;font-size:13px;color:#64748B;">Salon Code (${safeMode})</td>
          <td align="right" style="padding:12px 16px;border-bottom:1px solid #E2E8F0;">
            <span style="display:inline-block;padding:3px 10px;border-radius:8px;background-color:#ECFDF5;border:1px solid #A7F3D0;font-family:monospace;font-size:13px;font-weight:800;color:#0B7A3B;">#${safeCode}</span>
          </td>
        </tr>
        <tr>
          <td style="padding:12px 16px;border-bottom:1px solid #E2E8F0;font-size:13px;color:#64748B;">Login Email</td>
          <td align="right" style="padding:12px 16px;border-bottom:1px solid #E2E8F0;font-size:13px;font-weight:700;color:#0F172A;">${safeEmail}</td>
        </tr>
        <tr>
          <td style="padding:12px 16px;border-bottom:1px solid #E2E8F0;font-size:13px;color:#64748B;">Salon Mobile</td>
          <td align="right" style="padding:12px 16px;border-bottom:1px solid #E2E8F0;font-size:13px;font-weight:600;color:#334155;">${safeMobile}</td>
        </tr>
        <tr>
          <td style="padding:12px 16px;${safeBookingUrl ? 'border-bottom:1px solid #E2E8F0;' : ''}font-size:13px;color:#64748B;">Temporary Password</td>
          <td align="right" style="padding:12px 16px;${safeBookingUrl ? 'border-bottom:1px solid #E2E8F0;' : ''}font-family:monospace;font-size:13px;font-weight:800;color:#109648;">${safePassword}</td>
        </tr>
        ${safeBookingUrl ? `
        <tr>
          <td style="padding:12px 16px;font-size:13px;color:#64748B;">Customer Booking Link</td>
          <td align="right" style="padding:12px 16px;font-size:12px;font-weight:600;">
            <a href="${safeBookingUrl}" style="color:#109648;text-decoration:none;word-break:break-all;">${safeBookingUrl}</a>
          </td>
        </tr>` : ''}
      </table>

      <div style="text-align:center;margin:20px 0;">
        <a href="${safePortalUrl}" style="display:inline-block;padding:13px 28px;background-color:#109648;color:#FFFFFF;text-decoration:none;border-radius:12px;font-size:14px;font-weight:800;">
          Open Salon Admin Portal &rarr;
        </a>
      </div>

      <p style="margin:0;font-size:12px;line-height:1.6;color:#64748B;">
        For security, please update your password after signing in via <strong>Store &amp; Settings &rarr; Security</strong>.
      </p>
    `;

    const html = this.buildStyleSlotEmailShell({
      subject,
      badge: 'Partner Workspace',
      headline: `Welcome to StyleSlot`,
      subtitle: `Partner credentials for ${salonName}`,
      bodyHtml,
      footerRecipient: toEmail,
    });

    const text = [
      `Welcome to StyleSlot!`,
      ``,
      `Your salon "${salonName}" has been registered.`,
      `Salon Code (${whatsappMode || 'SHARED'}): ${salonCode}`,
      `Login Email: ${toEmail}`,
      `Salon Mobile: ${loginMobile}`,
      `Temporary Password: ${password}`,
      `Portal URL: ${portalUrl}`,
      whatsappBookingUrl ? `Customer Booking Link: ${whatsappBookingUrl}` : '',
      ``,
      `Please sign in with your email to add stylists and services, then change your password.`,
    ]
      .filter(Boolean)
      .join('\n');

    if (!this.isConfigured || !this.transporter) {
      this.logger.warn(
        `[MailService] SMTP not configured; skipped onboarding email to ${toEmail} (credentials visible in Super Admin copy modal).`,
      );
      return {
        sent: false,
        recipient: toEmail,
        reason: 'SMTP not configured on server',
      };
    }

    try {
      await this.sendTransactionalMail({
        to: toEmail,
        subject,
        html,
        text,
      });
      this.logger.log(`[MailService] Sent onboarding credentials email for "${salonName}" to ${toEmail}`);
      return { sent: true, recipient: toEmail };
    } catch (err: any) {
      this.logger.warn(`[MailService] Failed to send onboarding email to ${toEmail}: ${err.message}`);
      return {
        sent: false,
        recipient: toEmail,
        reason: err?.message || 'SMTP send failed',
      };
    }
  }
}
