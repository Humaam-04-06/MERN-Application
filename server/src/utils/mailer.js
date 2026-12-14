import nodemailer from 'nodemailer';
import {
  buildMfaOtpEmail,
  buildOrderConfirmationEmail,
  buildOrderStatusUpdateEmail,
  buildPasswordChangedEmail,
  buildPasswordResetEmail,
  buildVerificationConfirmedEmail,
  buildVerificationEmail,
  buildWelcomeEmail,
  sanitizeEmailHeader,
} from './emailTemplates.js';

const SINGLE_RECIPIENT_REGEX =
  /^[^\s@<>;"',\r\n\0]+@[^\s@<>;"',\r\n\0]+\.[^\s@<>;"',\r\n\0]+$/;

function assertValidRecipient(to) {
  if (typeof to !== 'string' || !SINGLE_RECIPIENT_REGEX.test(to)) {
    throw new Error('Invalid recipient email address');
  }
}

export function createSmtpTransport(envConfig) {
  const config = {
    host: envConfig.SMTP_HOST,
    port: envConfig.SMTP_PORT,
    secure: envConfig.SMTP_SECURE,
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 10_000,
  };

  if (envConfig.SMTP_USER) {
    config.auth = {
      user: envConfig.SMTP_USER,
      pass: envConfig.SMTP_PASS,
    };
  }

  return nodemailer.createTransport(config);
}

/**
 * Creates the transactional email service covering all 6 required assignment events.
 */
export function createMailer({ transport, envConfig, from, logger }) {
  const activeTransport = transport || createSmtpTransport(envConfig);
  const sender = sanitizeEmailHeader(from || envConfig?.EMAIL_FROM || '');
  const allowedOrigins = envConfig?.CLIENT_ORIGINS || [];

  async function deliver(event, to, template) {
    assertValidRecipient(to);
    try {
      const info = await activeTransport.sendMail({
        from: sender,
        to,
        subject: template.subject,
        html: template.html,
        text: template.text,
      });
      logger?.info({ event, messageId: info?.messageId }, 'Transactional email sent');
      return info;
    } catch (err) {
      logger?.error(
        { event, errName: err?.name, errCode: err?.code },
        'Transactional email delivery failed'
      );
      throw new Error('Email delivery failed');
    }
  }

  return {
    sendVerificationEmail: ({ to, name, verifyUrl }) =>
      deliver(
        'user.verification',
        to,
        buildVerificationEmail({ name, verifyUrl, allowedOrigins })
      ),

    sendVerificationConfirmedEmail: ({ to, name, loginUrl }) =>
      deliver(
        'user.verified',
        to,
        buildVerificationConfirmedEmail({ name, loginUrl, allowedOrigins })
      ),

    sendWelcomeEmail: ({ to, name, provider, dashboardUrl }) =>
      deliver(
        'user.welcome',
        to,
        buildWelcomeEmail({ name, provider, dashboardUrl, allowedOrigins })
      ),

    sendPasswordResetEmail: ({ to, name, resetUrl }) =>
      deliver(
        'user.password_reset',
        to,
        buildPasswordResetEmail({ name, resetUrl, allowedOrigins })
      ),

    sendPasswordChangedEmail: ({ to, name }) =>
      deliver('user.password_changed', to, buildPasswordChangedEmail({ name })),

    sendOrderConfirmationEmail: ({
      to,
      name,
      orderNumber,
      items,
      totalAmount,
    }) =>
      deliver(
        'order.confirmation',
        to,
        buildOrderConfirmationEmail({ name, orderNumber, items, totalAmount })
      ),

    sendOrderStatusUpdateEmail: ({ to, name, orderNumber, status, note }) =>
      deliver(
        'order.status_update',
        to,
        buildOrderStatusUpdateEmail({ name, orderNumber, status, note })
      ),

    sendMfaOtpEmail: ({ to, name, otp }) =>
      deliver('user.mfa_otp', to, buildMfaOtpEmail({ name, otp })),
  };
}
