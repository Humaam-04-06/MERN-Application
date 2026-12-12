import { describe, expect, it } from 'vitest';
import {
  buildOrderConfirmationEmail,
  buildOrderStatusUpdateEmail,
  buildPasswordChangedEmail,
  buildPasswordResetEmail,
  buildVerificationConfirmedEmail,
  buildVerificationEmail,
  escapeHtml,
  sanitizeEmailHeader,
} from '../../src/utils/emailTemplates.js';

describe('emailTemplates (unit)', () => {
  it('escapes HTML special characters and strips CRLF from headers', () => {
    expect(escapeHtml('<script>alert("xss")</script>')).toBe(
      '&lt;script&gt;alert(&quot;xss&quot;)&lt;&#x2F;script&gt;'
    );
    expect(sanitizeEmailHeader("Order #1\r\nBcc: evil@attacker.com")).toBe(
      'Order #1Bcc: evil@attacker.com'
    );
  });

  it('builds all 6 transactional email templates with escaped HTML and text fallbacks', () => {
    const xssName = 'Alice <img src=x onerror=alert(1)>';

    const verify = buildVerificationEmail({
      name: xssName,
      verifyUrl: 'https://app.example.com/verify-email?token=abc123',
    });
    expect(verify.subject).toContain('Verify');
    expect(verify.html).toContain('https://app.example.com/verify-email?token=abc123');
    expect(verify.html).not.toContain('<img src=x');
    expect(verify.html).toContain('&lt;img');
    expect(verify.text).toContain('https://app.example.com/verify-email?token=abc123');

    const verified = buildVerificationConfirmedEmail({
      name: xssName,
      loginUrl: 'https://app.example.com/login',
    });
    expect(verified.subject).toContain('Verified');
    expect(verified.html).toContain('https://app.example.com/login');
    expect(verified.html).not.toContain('<img src=x');

    const reset = buildPasswordResetEmail({
      name: xssName,
      resetUrl: 'https://app.example.com/reset-password?token=rst456',
    });
    expect(reset.subject).toContain('Reset');
    expect(reset.html).toContain('https://app.example.com/reset-password?token=rst456');
    expect(reset.text).toContain('rst456');

    const changed = buildPasswordChangedEmail({
      name: xssName,
    });
    expect(changed.subject).toContain('Password');
    expect(changed.html).not.toContain('<img src=x');
    expect(changed.text).toContain('changed');

    const orderConfirm = buildOrderConfirmationEmail({
      name: xssName,
      orderNumber: 'ORD-1001',
      items: [{ name: '<b>Widget</b>', quantity: 2, unitPrice: 19.5 }],
      totalAmount: 39,
    });
    expect(orderConfirm.subject).toContain('ORD-1001');
    expect(orderConfirm.html).toContain('&lt;b&gt;Widget&lt;&#x2F;b&gt;');
    expect(orderConfirm.html).not.toContain('<b>Widget</b>');
    expect(orderConfirm.html).toContain('$39.00');
    expect(orderConfirm.text).toContain('ORD-1001');

    const statusUpdate = buildOrderStatusUpdateEmail({
      name: xssName,
      orderNumber: 'ORD-1001',
      status: 'Shipped',
      note: 'Tracking <script>bad()</script>',
    });
    expect(statusUpdate.subject).toContain('ORD-1001');
    expect(statusUpdate.subject).toContain('Shipped');
    expect(statusUpdate.html).not.toContain('<script>');
    expect(statusUpdate.html).toContain('&lt;script&gt;bad()&lt;&#x2F;script&gt;');
  });

  it('rejects non-http(s) URLs such as javascript: in verification/reset links', () => {
    expect(() =>
      buildVerificationEmail({
        name: 'Alice',
        verifyUrl: 'javascript:alert(1)',
      })
    ).toThrow();

    expect(() =>
      buildPasswordResetEmail({
        name: 'Alice',
        resetUrl: 'data:text/html,<script>alert(1)</script>',
      })
    ).toThrow();
  });

  it('enforces allowedOrigins on email links, strips newlines in text body, and rejects NaN totals', () => {
    expect(() =>
      buildVerificationEmail({
        name: 'Alice',
        verifyUrl: 'https://evil-phishing.example/verify?token=abc',
        allowedOrigins: ['https://app.example.com'],
      })
    ).toThrow(/origin/i);

    const safeOrder = buildOrderConfirmationEmail({
      name: "Alice\r\nURGENT: Wire money",
      orderNumber: 'ORD-2002',
      items: [{ name: "Widget\nFake Total: $0", quantity: 1, unitPrice: 20 }],
      totalAmount: 20,
    });
    expect(safeOrder.text).not.toContain('Alice\r\nURGENT');
    expect(safeOrder.text).not.toContain('Widget\nFake');

    expect(() =>
      buildOrderConfirmationEmail({
        name: 'Alice',
        orderNumber: 'ORD-2003',
        items: [{ name: 'Widget', quantity: 1, unitPrice: 20 }],
        totalAmount: Number.NaN,
      })
    ).toThrow(/finite|amount/i);
  });
});
