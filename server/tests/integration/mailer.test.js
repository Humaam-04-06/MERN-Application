import { PassThrough } from 'node:stream';
import nodemailer from 'nodemailer';
import { describe, expect, it } from 'vitest';
import { createLogger } from '../../src/config/logger.js';
import { createMailer } from '../../src/utils/mailer.js';

describe('Phase 3 Nodemailer SMTP Service (integration)', () => {
  it('delivers all 6 transactional email types via Nodemailer transport without logging secrets', async () => {
    const logChunks = [];
    const logStream = new PassThrough();
    logStream.on('data', (c) => logChunks.push(c.toString('utf8')));
    const logger = createLogger({ stream: logStream, level: 'info' });

    const transport = nodemailer.createTransport({ jsonTransport: true });
    const mailer = createMailer({
      transport,
      from: '"Smart Inventory" <noreply@smartinventory.local>',
      smtpPass: 'super-secret-smtp-pass-999',
      logger,
    });

    const r1 = await mailer.sendVerificationEmail({
      to: 'alice@example.com',
      name: 'Alice',
      verifyUrl: 'http://localhost:5173/verify-email?token=verify-tok',
    });
    const r2 = await mailer.sendVerificationConfirmedEmail({
      to: 'alice@example.com',
      name: 'Alice',
      loginUrl: 'http://localhost:5173/login',
    });
    const r3 = await mailer.sendPasswordResetEmail({
      to: 'alice@example.com',
      name: 'Alice',
      resetUrl: 'http://localhost:5173/reset-password?token=reset-tok',
    });
    const r4 = await mailer.sendPasswordChangedEmail({
      to: 'alice@example.com',
      name: 'Alice',
    });
    const r5 = await mailer.sendOrderConfirmationEmail({
      to: 'alice@example.com',
      name: 'Alice',
      orderNumber: 'ORD-777',
      items: [{ name: 'Desk Lamp', quantity: 1, unitPrice: 45 }],
      totalAmount: 45,
    });
    const r6 = await mailer.sendOrderStatusUpdateEmail({
      to: 'alice@example.com',
      name: 'Alice',
      orderNumber: 'ORD-777',
      status: 'Delivered',
      note: 'Left at front desk',
    });
    const r7 = await mailer.sendMfaOtpEmail({
      to: 'alice@example.com',
      name: 'Alice',
      otp: '904215',
    });
    const r8 = await mailer.sendWelcomeEmail({
      to: 'alice@example.com',
      name: 'Alice',
      provider: 'google',
      dashboardUrl: 'http://localhost:5173/dashboard',
    });

    for (const res of [r1, r2, r3, r4, r5, r6, r7, r8]) {
      const parsed = JSON.parse(res.message);
      expect(parsed.to[0].address).toBe('alice@example.com');
      expect(parsed.from.address).toBe('noreply@smartinventory.local');
      expect(parsed.html).toBeTruthy();
      expect(parsed.text).toBeTruthy();
    }

    const logs = logChunks.join('');
    expect(logs).not.toContain('super-secret-smtp-pass-999');
    expect(logs).not.toContain('verify-tok');
    expect(logs).not.toContain('reset-tok');
  });

  it('rejects recipient addresses containing CRLF or semicolon injection characters', async () => {
    const logger = createLogger({ stream: new PassThrough(), level: 'silent' });
    const mailer = createMailer({
      transport: nodemailer.createTransport({ jsonTransport: true }),
      from: 'noreply@smartinventory.local',
      logger,
    });

    await expect(
      mailer.sendVerificationEmail({
        to: "victim@example.com\r\nBcc: evil@attacker.com",
        name: 'Alice',
        verifyUrl: 'http://localhost:5173/verify-email?token=abc',
      })
    ).rejects.toThrow(/Invalid recipient/i);

    await expect(
      mailer.sendVerificationEmail({
        to: 'victim@example.com;evil@attacker.com',
        name: 'Alice',
        verifyUrl: 'http://localhost:5173/verify-email?token=abc',
      })
    ).rejects.toThrow(/Invalid recipient/i);
  });

  it('sanitizes SMTP transport errors without leaking internal SMTP responses', async () => {
    const logger = createLogger({ stream: new PassThrough(), level: 'silent' });
    const failingTransport = {
      sendMail: async () => {
        const err = new Error('535 5.7.8 Authentication credentials invalid for secret-user');
        err.response = '535 secret-user';
        throw err;
      },
    };
    const mailer = createMailer({
      transport: failingTransport,
      from: 'noreply@smartinventory.local',
      logger,
    });

    await expect(
      mailer.sendPasswordChangedEmail({ to: 'alice@example.com', name: 'Alice' })
    ).rejects.toThrow('Email delivery failed');
  });

  it('delivers a real SMTP email to local Mailpit container', async () => {
    const logger = createLogger({ stream: new PassThrough(), level: 'silent' });
    const mailer = createMailer({
      envConfig: {
        SMTP_HOST: '127.0.0.1',
        SMTP_PORT: 1025,
        SMTP_SECURE: false,
        SMTP_USER: '',
        SMTP_PASS: '',
        EMAIL_FROM: '"Smart Inventory" <noreply@smartinventory.local>',
        CLIENT_ORIGINS: ['http://localhost:5173'],
      },
      logger,
    });

    const uniqueSubjectTag = `phase3-${Date.now()}`;
    await mailer.sendOrderStatusUpdateEmail({
      to: 'customer@example.com',
      name: 'Bob',
      orderNumber: uniqueSubjectTag,
      status: 'Shipped',
      note: 'Dispatched via carrier',
    });

    const res = await fetch('http://127.0.0.1:8025/api/v1/messages');
    expect(res.ok).toBe(true);
    const data = await res.json();
    const matched = data.messages.find((m) =>
      String(m.Subject).includes(uniqueSubjectTag)
    );
    expect(matched).toBeDefined();
  });
});
