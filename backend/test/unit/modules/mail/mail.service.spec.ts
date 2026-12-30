import * as nodemailer from 'nodemailer';
import { ServiceUnavailableException } from '@nestjs/common';
import { MailService } from '../../../../src/modules/core/mail/mail.service';

jest.mock('nodemailer', () => ({
  createTransport: jest.fn(),
}));

describe('MailService Transactional OTP & Deliverability', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv };
    delete process.env.NODE_ENV;
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_PORT;
    delete process.env.SMTP_SECURE;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    delete process.env.SMTP_FROM;
    delete process.env.SUPPORT_EMAIL;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('aligns From and Reply-To with SMTP_USER when using Gmail without SMTP_FROM override', async () => {
    const sendMailMock = jest.fn(async () => ({ messageId: 'ok' }));
    (nodemailer.createTransport as jest.Mock).mockReturnValue({ sendMail: sendMailMock });

    const configGet = jest.fn((key: string) => {
      const map: Record<string, string> = {
        SMTP_HOST: 'smtp.gmail.com',
        SMTP_PORT: '465',
        SMTP_SECURE: 'true',
        SMTP_USER: 'owner@gmail.com',
        SMTP_PASS: 'app-password',
        SUPPORT_EMAIL: 'support@styleslot.in',
      };
      return map[key];
    });

    const service = new MailService({ get: configGet } as any);
    await service.sendRegistrationEmailOtp('user@gmail.com', '482910', 'Rohan <VIP>');

    expect(sendMailMock).toHaveBeenCalledTimes(1);
    const arg = (sendMailMock.mock.calls[0] as any)[0];

    expect(arg.from).toBe('"StyleSlot" <owner@gmail.com>');
    expect(arg.replyTo).toBe('owner@gmail.com');
    expect(arg.to).toBe('user@gmail.com');
    expect(arg.subject).toBe('482910 is your StyleSlot verification code');
    expect(arg.messageId).toMatch(/^<.+@gmail\.com>$/);
    expect(arg.headers['Auto-Submitted']).toBe('auto-generated');
    expect(arg.headers['X-Auto-Response-Suppress']).toBe('All');
    expect(arg.headers['X-Entity-Ref-ID']).toBeTruthy();

    // Clean OTP HTML avoids spam triggers (external mismatched domains, phone numbers, gradients)
    expect(arg.html).toContain('Rohan &lt;VIP&gt;');
    expect(arg.html).toContain('482910');
    expect(arg.html).not.toContain('https://styleslot.in');
    expect(arg.html).not.toContain('+91');
    expect(arg.text).toContain('482910');
    expect(arg.text).toContain('10 minutes');
  });

  it('uses custom domain supportEmail for Reply-To when sender domain matches', async () => {
    const sendMailMock = jest.fn(async () => ({ messageId: 'ok' }));
    (nodemailer.createTransport as jest.Mock).mockReturnValue({ sendMail: sendMailMock });

    const configGet = jest.fn((key: string) => {
      const map: Record<string, string> = {
        SMTP_HOST: 'smtp.resend.com',
        SMTP_PORT: '465',
        SMTP_SECURE: 'true',
        SMTP_USER: 'resend',
        SMTP_PASS: 're_12345',
        SMTP_FROM: 'StyleSlot <noreply@styleslot.in>',
        SUPPORT_EMAIL: 'support@styleslot.in',
      };
      return map[key];
    });

    const service = new MailService({ get: configGet } as any);
    await service.sendPasswordResetOtp('salon@example.com', '913405', 'Aarav');

    expect(sendMailMock).toHaveBeenCalledTimes(1);
    const arg = (sendMailMock.mock.calls[0] as any)[0];

    expect(arg.from).toBe('StyleSlot <noreply@styleslot.in>');
    expect(arg.replyTo).toBe('support@styleslot.in');
    expect(arg.subject).toBe('913405 is your StyleSlot password reset code');
    expect(arg.messageId).toMatch(/^<.+@styleslot\.in>$/);
    expect(arg.html).toContain('913405');
    expect(arg.text).toContain('Password Reset Code: 913405');
  });

  it('throws ServiceUnavailableException in production if SMTP is missing for OTP dispatch', async () => {
    process.env.NODE_ENV = 'production';
    const service = new MailService({ get: jest.fn(() => undefined) } as any);

    await expect(
      service.sendRegistrationEmailOtp('user@gmail.com', '123456', 'Tester'),
    ).rejects.toThrow(ServiceUnavailableException);

    await expect(
      service.sendPasswordResetOtp('user@gmail.com', '654321', 'Tester'),
    ).rejects.toThrow(ServiceUnavailableException);
  });
});
