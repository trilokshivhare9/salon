import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter | null = null;
  private isConfigured = false;
  private readonly fromAddress: string;
  private readonly supportEmail: string;

  constructor(private configService: ConfigService) {
    const host = this.configService.get<string>('SMTP_HOST') || process.env.SMTP_HOST;
    const port = Number(this.configService.get<string>('SMTP_PORT') || process.env.SMTP_PORT || 465);
    const secure = (this.configService.get<string>('SMTP_SECURE') || process.env.SMTP_SECURE) !== 'false';
    const user = this.configService.get<string>('SMTP_USER') || process.env.SMTP_USER;
    const pass = this.configService.get<string>('SMTP_PASS') || process.env.SMTP_PASS;
    this.supportEmail =
      this.configService.get<string>('SUPPORT_EMAIL') ||
      process.env.SUPPORT_EMAIL ||
      'support@styleslot.in';
    this.fromAddress =
      this.configService.get<string>('SMTP_FROM') ||
      process.env.SMTP_FROM ||
      `"StyleSlot" <${this.supportEmail}>`;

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

  private buildOtpCardHtml(otp: string, label: string): string {
    const safeOtp = this.escapeHtml(otp);
    const safeLabel = this.escapeHtml(label);
    return `
      <div style="background-color:#ECFDF5;border:1.5px solid #109648;border-radius:14px;padding:22px 16px;text-align:center;margin:20px 0;">
        <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.1em;color:#0B7A3B;margin-bottom:8px;">
          ${safeLabel}
        </div>
        <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:34px;font-weight:900;letter-spacing:0.26em;color:#0F172A;">
          ${safeOtp}
        </div>
      </div>
    `;
  }

  /**
   * Dispatches a 6-digit OTP email to verify salon owner's email during public registration.
   */
  async sendRegistrationEmailOtp(
    toEmail: string,
    otp: string,
    recipientName = 'Salon Owner',
  ): Promise<boolean> {
    const subject = `Verify your email for StyleSlot — OTP: ${otp}`;
    const safeOwner = this.escapeHtml(recipientName || 'Salon Owner');
    const bodyHtml = `
      <p style="margin:0 0 14px;font-size:15px;color:#0F172A;">Hi <strong>${safeOwner}</strong>,</p>
      <p style="margin:0;font-size:14px;line-height:1.6;color:#334155;">
        Enter this 6-digit verification code on the StyleSlot registration page to confirm your owner email address:
      </p>
      ${this.buildOtpCardHtml(otp, 'Email Verification Code')}
      <ul style="margin:16px 0 0;padding-left:18px;font-size:13px;line-height:1.7;color:#475569;">
        <li><strong>Valid for 10 minutes:</strong> Use this code right away to unlock registration.</li>
        <li><strong>Your verified login ID:</strong> You will use this email to sign in and reset passwords.</li>
        <li><strong>Didn&apos;t try to register?</strong> You can safely ignore this email.</li>
      </ul>
    `;

    const html = this.buildStyleSlotEmailShell({
      subject,
      badge: 'Email Verification',
      headline: 'Confirm your email address',
      subtitle: 'One quick step before creating your salon workspace',
      bodyHtml,
      footerRecipient: toEmail,
    });

    this.logger.log(`
================================================================================
📧 [MailService] DISPATCHING REGISTRATION VERIFICATION OTP
To: ${toEmail} (${recipientName})
OTP CODE: [ ${otp} ]
Expires In: 10 minutes
================================================================================
    `);

    const isProduction =
      this.configService.get<string>('NODE_ENV') === 'production' ||
      process.env.NODE_ENV === 'production';

    if (!this.isConfigured || !this.transporter) {
      if (isProduction) {
        throw new ServiceUnavailableException(
          'Email verification service is not configured on the server.',
        );
      }
      return true;
    }

    try {
      await this.transporter.sendMail({
        from: this.fromAddress,
        to: toEmail,
        subject,
        html,
        text: `Your StyleSlot registration email verification code is: ${otp}. Valid for 10 minutes. Do not share it with anyone.`,
      });
      this.logger.log(`[MailService] Sent registration verification OTP to: ${toEmail}`);
      return true;
    } catch (err: any) {
      this.logger.error(`[MailService] Failed to send registration OTP to ${toEmail}: ${err.message}`);
      if (isProduction) {
        throw new ServiceUnavailableException(
          `Failed to send verification email: ${err.message}`,
        );
      }
      return true;
    }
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
      await this.transporter.sendMail({
        from: this.fromAddress,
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
   * Dispatches a branded 6-digit StyleSlot OTP email for password reset.
   */
  async sendPasswordResetOtp(
    toEmail: string,
    otp: string,
    recipientName = 'Salon Owner',
  ): Promise<boolean> {
    const subject = `Reset your StyleSlot password — Code: ${otp}`;
    const safeOwner = this.escapeHtml(recipientName || 'Salon Owner');

    const bodyHtml = `
      <p style="margin:0 0 14px;font-size:15px;color:#0F172A;">Hi <strong>${safeOwner}</strong>,</p>
      <p style="margin:0;font-size:14px;line-height:1.6;color:#334155;">
        We received a request to reset the password for your StyleSlot salon account. Enter this 6-digit code to set a new password:
      </p>
      ${this.buildOtpCardHtml(otp, 'Password Reset Code')}
      <ul style="margin:16px 0 0;padding-left:18px;font-size:13px;line-height:1.7;color:#475569;">
        <li><strong>Valid for 10 minutes:</strong> For security, this code expires automatically.</li>
        <li><strong>Keep it private:</strong> StyleSlot support will never ask you for this code.</li>
        <li><strong>Didn&apos;t request this?</strong> Ignore this email — your existing password stays safe.</li>
      </ul>
    `;

    const html = this.buildStyleSlotEmailShell({
      subject,
      badge: 'Account Security',
      headline: 'Reset your password',
      subtitle: 'Use the 6-digit verification code below',
      bodyHtml,
      footerRecipient: toEmail,
    });

    this.logger.log(`
================================================================================
📧 [MailService] DISPATCHING PASSWORD RESET CODE
To: ${toEmail} (${recipientName})
OTP CODE: [ ${otp} ]
Expires In: 10 minutes
================================================================================
    `);

    const isProduction =
      this.configService.get<string>('NODE_ENV') === 'production' ||
      process.env.NODE_ENV === 'production';

    if (!this.isConfigured || !this.transporter) {
      if (isProduction) {
        throw new ServiceUnavailableException(
          'Email delivery service is not configured on the production server. Please configure SMTP credentials (SMTP_USER and SMTP_PASS) in production server environment (.env).',
        );
      }
      return true;
    }

    try {
      await this.transporter.sendMail({
        from: this.fromAddress,
        to: toEmail,
        subject,
        html,
        text: `Your StyleSlot password reset code is: ${otp}. This code is valid for 10 minutes. Do not share it with anyone.`,
      });
      this.logger.log(`[MailService] Successfully sent password reset email to: ${toEmail}`);
      return true;
    } catch (err: any) {
      this.logger.error(`[MailService] Failed to send email to ${toEmail}: ${err.message}`);
      if (isProduction) {
        throw new ServiceUnavailableException(
          `Failed to dispatch verification email: ${err.message}. Please check your SMTP settings on the production server (.env).`,
        );
      }
      return true;
    }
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
      await this.transporter.sendMail({
        from: this.fromAddress,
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
