const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#x27;',
  '/': '&#x2F;',
};

export const STOW_EMAIL_THEME = Object.freeze({
  olive: '#3F612D',
  oliveMid: '#2F4B21',
  oliveDark: '#1D2B14',
  cornsilk: '#FEFADC',
  surface: '#FFFDF0',
  surfaceMuted: '#F6D4BA',
  peach: '#F3B391',
  sunbeam: '#FEEA00',
  inkMuted: '#3A492F',
  border: '#DEC3A4',
  danger: '#B42318',
  dangerSoft: '#FEE4E2',
});

const STATUS_BADGE_MAP = {
  Pending: { bg: '#F6D4BA', fg: '#1D2B14', border: '#DEC3A4' },
  Processing: { bg: '#FEFADC', fg: '#2F4B21', border: '#DEC3A4' },
  Shipped: { bg: '#F3B391', fg: '#1D2B14', border: '#DEC3A4' },
  Delivered: { bg: '#3F612D', fg: '#FEFADC', border: '#2F4B21' },
  Cancelled: { bg: '#FEE4E2', fg: '#B42318', border: '#F5C2C0' },
};

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"'/]/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

function escapeHrefUrl(safeUrl) {
  return String(safeUrl).replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

export function sanitizeEmailHeader(value) {
  return String(value ?? '').replace(/[\r\n\0]+/g, '');
}

function sanitizePlainText(value) {
  return String(value ?? '')
    .replace(/[\r\n\0\x01-\x1f\x7f]+/g, ' ')
    .trim();
}

function assertFiniteNonNegative(value, fieldName) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`${fieldName} must be a finite non-negative number`);
  }
  return value;
}

function assertSafeHttpUrl(rawUrl, allowedOrigins = []) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl));
  } catch {
    throw new Error('Invalid URL provided for email link');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Unsafe URL protocol in email link');
  }
  if (
    Array.isArray(allowedOrigins) &&
    allowedOrigins.length > 0 &&
    !allowedOrigins.includes(parsed.origin)
  ) {
    throw new Error('Email link origin is not in allowedOrigins');
  }
  return parsed.toString();
}

function renderActionButton(escapedUrl, label) {
  const safeLabel = escapeHtml(label);
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:22px 0 18px;">
    <tr>
      <td align="center" bgcolor="${STOW_EMAIL_THEME.olive}" style="border-radius:999px;background-color:${STOW_EMAIL_THEME.olive};">
        <a href="${escapedUrl}" style="display:inline-block;padding:12px 26px;font-size:15px;font-weight:700;color:${STOW_EMAIL_THEME.cornsilk};text-decoration:none;border-radius:999px;">
          ${safeLabel}
        </a>
      </td>
    </tr>
  </table>
  <div style="margin:0 0 18px;padding:12px 14px;border-radius:10px;background-color:${STOW_EMAIL_THEME.cornsilk};border:1px solid ${STOW_EMAIL_THEME.border};font-size:12px;color:${STOW_EMAIL_THEME.inkMuted};word-break:break-all;">
    <strong style="color:${STOW_EMAIL_THEME.oliveDark};">Or copy this link:</strong><br />
    <a href="${escapedUrl}" style="color:${STOW_EMAIL_THEME.olive};text-decoration:underline;">${escapedUrl}</a>
  </div>`;
}

function renderCallout(label, bodyHtml, { danger = false } = {}) {
  const bg = danger ? STOW_EMAIL_THEME.dangerSoft : STOW_EMAIL_THEME.cornsilk;
  const border = danger ? '#F5C2C0' : STOW_EMAIL_THEME.border;
  const fg = danger ? STOW_EMAIL_THEME.danger : STOW_EMAIL_THEME.inkMuted;

  return `<div style="margin:18px 0 0;padding:12px 14px;border-radius:10px;background-color:${bg};border:1px solid ${border};font-size:13px;line-height:1.5;color:${fg};">
    <strong style="color:${danger ? STOW_EMAIL_THEME.danger : STOW_EMAIL_THEME.oliveDark};">${escapeHtml(label)}</strong>
    <div style="margin-top:4px;">${bodyHtml}</div>
  </div>`;
}

function wrapHtmlLayout(heading, bodyHtml, { eyebrow = 'STOW ACCOUNT', preheader = '' } = {}) {
  const safeHeading = escapeHtml(heading);
  const safeEyebrow = escapeHtml(eyebrow);
  const preheaderSpan = preheader
    ? `<span style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;color:transparent;mso-hide:all;">${escapeHtml(preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</span>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
  <title>${safeHeading}</title>
</head>
<body style="margin:0;padding:0;background-color:${STOW_EMAIL_THEME.cornsilk};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:${STOW_EMAIL_THEME.oliveDark};line-height:1.6;">
  ${preheaderSpan}
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${STOW_EMAIL_THEME.cornsilk}" style="background-color:${STOW_EMAIL_THEME.cornsilk};padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${STOW_EMAIL_THEME.surface}" style="max-width:600px;background-color:${STOW_EMAIL_THEME.surface};border:1px solid ${STOW_EMAIL_THEME.border};border-radius:16px;overflow:hidden;">
          <tr>
            <td bgcolor="${STOW_EMAIL_THEME.oliveDark}" style="background-color:${STOW_EMAIL_THEME.oliveDark};padding:20px 26px;border-bottom:3px solid ${STOW_EMAIL_THEME.olive};">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="font-size:22px;font-weight:800;letter-spacing:0.06em;color:${STOW_EMAIL_THEME.cornsilk};">
                    STOW
                  </td>
                  <td align="right" style="font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:${STOW_EMAIL_THEME.sunbeam};">
                    ${safeEyebrow}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 26px 24px;color:${STOW_EMAIL_THEME.oliveDark};font-size:15px;line-height:1.6;">
              <h1 style="margin:0 0 16px;font-size:22px;line-height:1.25;color:${STOW_EMAIL_THEME.oliveDark};font-weight:700;">
                ${safeHeading}
              </h1>
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 26px;background-color:${STOW_EMAIL_THEME.cornsilk};border-top:1px solid ${STOW_EMAIL_THEME.border};font-size:12px;color:${STOW_EMAIL_THEME.inkMuted};">
              STOW &middot; Inventory &amp; Order Dispatch
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildVerificationEmail({ name, verifyUrl, allowedOrigins }) {
  const safeName = escapeHtml(name);
  const plainName = sanitizePlainText(name);
  const safeUrl = assertSafeHttpUrl(verifyUrl, allowedOrigins);
  const escapedUrl = escapeHrefUrl(safeUrl);

  return {
    subject: sanitizeEmailHeader('Verify your STOW account'),
    html: wrapHtmlLayout(
      'Verify Your Email Address',
      `<p style="margin:0 0 12px;">Hi ${safeName},</p>
       <p style="margin:0 0 6px;">Confirm your email address below to finish setting up your STOW account:</p>
       ${renderActionButton(escapedUrl, 'Verify Email Address')}
       <p style="margin:0;font-size:13px;color:${STOW_EMAIL_THEME.inkMuted};">If you did not create this account, you can ignore this message.</p>`,
      {
        eyebrow: 'EMAIL VERIFICATION',
        preheader: 'Confirm your email address to activate your STOW account.',
      }
    ),
    text: `Hi ${plainName},\n\nPlease verify your email address: ${safeUrl}\n\nIf you did not create this account, ignore this email.`,
  };
}

export function buildVerificationConfirmedEmail({
  name,
  loginUrl,
  allowedOrigins,
}) {
  const safeName = escapeHtml(name);
  const plainName = sanitizePlainText(name);
  const safeUrl = assertSafeHttpUrl(loginUrl, allowedOrigins);
  const escapedUrl = escapeHrefUrl(safeUrl);

  return {
    subject: sanitizeEmailHeader('Email Verified — STOW Account Active'),
    html: wrapHtmlLayout(
      'Email Verified Successfully',
      `<p style="margin:0 0 12px;">Hi ${safeName},</p>
       <p style="margin:0 0 6px;">Your email address is verified and your STOW account is active.</p>
       ${renderActionButton(escapedUrl, 'Sign In to STOW')}`,
      {
        eyebrow: 'ACCOUNT ACTIVE',
        preheader: 'Your STOW email is verified and your account is ready.',
      }
    ),
    text: `Hi ${plainName},\n\nYour email address is verified and your account is now active. Sign in at: ${safeUrl}`,
  };
}

export function buildWelcomeEmail({
  name,
  provider = 'google',
  dashboardUrl,
  allowedOrigins,
}) {
  const safeName = escapeHtml(name);
  const plainName = sanitizePlainText(name);
  const providerLabel = provider === 'github' ? 'GitHub' : 'Google';
  const safeUrl = assertSafeHttpUrl(dashboardUrl, allowedOrigins);
  const escapedUrl = escapeHrefUrl(safeUrl);

  return {
    subject: sanitizeEmailHeader('Welcome to STOW — Your Stockroom Account is Ready'),
    html: wrapHtmlLayout(
      'Welcome to STOW',
      `<p style="margin:0 0 12px;">Hi ${safeName},</p>
       <p style="margin:0 0 6px;">Your STOW account has been created using <strong>${providerLabel}</strong> sign-in and is ready for browsing catalog stock, managing orders, and downloading PDF invoices.</p>
       ${renderActionButton(escapedUrl, 'Open STOW Dashboard')}
       ${renderCallout(
         'Quick tip',
         'You can pick your provider photo or upload a custom profile avatar anytime from your Profile page.'
       )}`,
      {
        eyebrow: 'WELCOME TO STOW',
        preheader: 'Your STOW account is ready for dispatch and order tracking.',
      }
    ),
    text: `Hi ${plainName},\n\nWelcome to STOW! Your account was created via ${providerLabel} sign-in.\n\nOpen your dashboard: ${safeUrl}`,
  };
}

export function buildPasswordResetEmail({ name, resetUrl, allowedOrigins }) {
  const safeName = escapeHtml(name);
  const plainName = sanitizePlainText(name);
  const safeUrl = assertSafeHttpUrl(resetUrl, allowedOrigins);
  const escapedUrl = escapeHrefUrl(safeUrl);

  return {
    subject: sanitizeEmailHeader('Reset Your STOW Password'),
    html: wrapHtmlLayout(
      'Password Reset Request',
      `<p style="margin:0 0 12px;">Hi ${safeName},</p>
       <p style="margin:0 0 6px;">Use the button below to choose a new password. This link stays valid for 30 minutes:</p>
       ${renderActionButton(escapedUrl, 'Reset Password')}
       ${renderCallout(
         'Did not request this?',
         'Ignore this email and your current password will stay active.'
       )}`,
      {
        eyebrow: 'ACCOUNT RECOVERY',
        preheader: 'Reset your STOW password within 30 minutes.',
      }
    ),
    text: `Hi ${plainName},\n\nReset your password (valid for 30 minutes): ${safeUrl}\n\nIf you did not request this, ignore this email.`,
  };
}

export function buildPasswordChangedEmail({ name }) {
  const safeName = escapeHtml(name);
  const plainName = sanitizePlainText(name);

  return {
    subject: sanitizeEmailHeader('Your STOW Password Was Changed'),
    html: wrapHtmlLayout(
      'Password Updated',
      `<p style="margin:0 0 12px;">Hi ${safeName},</p>
       <p style="margin:0 0 12px;">Your STOW account password was updated. Active sessions on other devices were signed out.</p>
       ${renderCallout(
         'Security notice',
         'If you did not make this change, reset your password right away or contact support.',
         { danger: true }
       )}`,
      {
        eyebrow: 'SECURITY ALERT',
        preheader: 'Your STOW account password was recently changed.',
      }
    ),
    text: `Hi ${plainName},\n\nYour account password was recently changed. If you did not do this, contact support immediately.`,
  };
}

export function buildOrderConfirmationEmail({
  name,
  orderNumber,
  items,
  totalAmount,
}) {
  const safeName = escapeHtml(name);
  const plainName = sanitizePlainText(name);
  const safeOrder = escapeHtml(orderNumber);
  const plainOrder = sanitizePlainText(orderNumber);
  const validTotal = assertFiniteNonNegative(Number(totalAmount), 'totalAmount');
  const totalFormatted = `$${validTotal.toFixed(2)}`;

  const validatedItems = (items || []).map((item) => {
    const qty = assertFiniteNonNegative(Number(item.quantity), 'item.quantity');
    const unit = assertFiniteNonNegative(
      Number(item.unitPrice),
      'item.unitPrice'
    );
    return {
      rawName: item.name,
      qty,
      unitPriceFormatted: `$${unit.toFixed(2)}`,
      lineTotal: (qty * unit).toFixed(2),
    };
  });

  const rowsHtml =
    validatedItems.length > 0
      ? validatedItems
          .map(
            (item, idx) => `<tr style="background-color:${idx % 2 === 1 ? '#F9F3DB' : STOW_EMAIL_THEME.surface};">
        <td style="padding:10px 12px;border-bottom:1px solid ${STOW_EMAIL_THEME.border};font-size:14px;color:${STOW_EMAIL_THEME.oliveDark};">
          ${escapeHtml(item.rawName)}
        </td>
        <td align="center" style="padding:10px 8px;border-bottom:1px solid ${STOW_EMAIL_THEME.border};font-size:14px;color:${STOW_EMAIL_THEME.inkMuted};white-space:nowrap;">
          ${item.qty}
        </td>
        <td align="right" style="padding:10px 8px;border-bottom:1px solid ${STOW_EMAIL_THEME.border};font-size:13px;color:${STOW_EMAIL_THEME.inkMuted};white-space:nowrap;">
          ${escapeHtml(item.unitPriceFormatted)}
        </td>
        <td align="right" style="padding:10px 12px;border-bottom:1px solid ${STOW_EMAIL_THEME.border};font-size:14px;font-weight:600;color:${STOW_EMAIL_THEME.oliveDark};white-space:nowrap;">
          $${item.lineTotal}
        </td>
      </tr>`
          )
          .join('')
      : `<tr><td colspan="4" style="padding:12px;text-align:center;font-size:13px;color:${STOW_EMAIL_THEME.inkMuted};">No line items recorded.</td></tr>`;

  const rowsText = validatedItems
    .map(
      (item) =>
        `- ${sanitizePlainText(item.rawName)} x${item.qty} @ ${item.unitPriceFormatted}: $${item.lineTotal}`
    )
    .join('\n');

  return {
    subject: sanitizeEmailHeader(`Order Confirmed: ${plainOrder}`),
    html: wrapHtmlLayout(
      `Order Confirmed (${plainOrder})`,
      `<p style="margin:0 0 12px;">Hi ${safeName},</p>
       <p style="margin:0 0 16px;">Thank you for your STOW order <strong style="color:${STOW_EMAIL_THEME.olive};">${safeOrder}</strong>. Here is what we queued for dispatch:</p>
       <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid ${STOW_EMAIL_THEME.border};border-radius:10px;overflow:hidden;border-collapse:collapse;">
         <thead>
           <tr style="background-color:${STOW_EMAIL_THEME.cornsilk};">
             <th align="left" style="padding:10px 12px;border-bottom:1px solid ${STOW_EMAIL_THEME.border};font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:${STOW_EMAIL_THEME.inkMuted};">Item</th>
             <th align="center" style="padding:10px 8px;border-bottom:1px solid ${STOW_EMAIL_THEME.border};font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:${STOW_EMAIL_THEME.inkMuted};">Qty</th>
             <th align="right" style="padding:10px 8px;border-bottom:1px solid ${STOW_EMAIL_THEME.border};font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:${STOW_EMAIL_THEME.inkMuted};">Unit</th>
             <th align="right" style="padding:10px 12px;border-bottom:1px solid ${STOW_EMAIL_THEME.border};font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:${STOW_EMAIL_THEME.inkMuted};">Total</th>
           </tr>
         </thead>
         <tbody>
           ${rowsHtml}
         </tbody>
         <tfoot>
           <tr style="background-color:${STOW_EMAIL_THEME.cornsilk};">
             <td colspan="3" align="right" style="padding:12px 10px;font-size:14px;font-weight:700;color:${STOW_EMAIL_THEME.oliveDark};">Order Total</td>
             <td align="right" style="padding:12px 12px;font-size:16px;font-weight:800;color:${STOW_EMAIL_THEME.olive};">${escapeHtml(totalFormatted)}</td>
           </tr>
         </tfoot>
       </table>`,
      {
        eyebrow: 'ORDER CONFIRMATION',
        preheader: `Order ${plainOrder} is confirmed (${totalFormatted}).`,
      }
    ),
    text: `Hi ${plainName},\n\nYour order ${plainOrder} is confirmed.\n\n${rowsText}\n\nTotal: ${totalFormatted}`,
  };
}

export function buildOrderStatusUpdateEmail({
  name,
  orderNumber,
  status,
  note = '',
}) {
  const safeName = escapeHtml(name);
  const plainName = sanitizePlainText(name);
  const safeOrder = escapeHtml(orderNumber);
  const plainOrder = sanitizePlainText(orderNumber);
  const safeStatus = escapeHtml(status);
  const plainStatus = sanitizePlainText(status);
  const badgeStyle = STATUS_BADGE_MAP[plainStatus] || STATUS_BADGE_MAP.Processing;
  const safeNote = note
    ? renderCallout('Dispatch note', escapeHtml(note), {
        danger: plainStatus === 'Cancelled',
      })
    : '';
  const textNote = note ? `\nNote: ${sanitizePlainText(note)}` : '';

  return {
    subject: sanitizeEmailHeader(`Order ${plainOrder} Status: ${plainStatus}`),
    html: wrapHtmlLayout(
      'Order Status Updated',
      `<p style="margin:0 0 12px;">Hi ${safeName},</p>
       <p style="margin:0 0 16px;">Status for your STOW order <strong>${safeOrder}</strong> changed:</p>
       <div style="display:inline-block;padding:8px 16px;border-radius:999px;background-color:${badgeStyle.bg};color:${badgeStyle.fg};border:1px solid ${badgeStyle.border};font-size:14px;font-weight:700;">
         ${safeStatus}
       </div>
       ${safeNote}`,
      {
        eyebrow: 'DISPATCH UPDATE',
        preheader: `Order ${plainOrder} status is now ${plainStatus}.`,
      }
    ),
    text: `Hi ${plainName},\n\nYour order ${plainOrder} is now ${plainStatus}.${textNote}`,
  };
}

export function buildMfaOtpEmail({ name, otp }) {
  const safeName = escapeHtml(name);
  const plainName = sanitizePlainText(name);
  const safeOtp = escapeHtml(otp);
  const plainOtp = sanitizePlainText(otp);

  return {
    subject: sanitizeEmailHeader('Your STOW Login Verification Code'),
    html: wrapHtmlLayout(
      'Two-Factor Verification Code',
      `<p style="margin:0 0 12px;">Hi ${safeName},</p>
       <p style="margin:0 0 14px;">Enter this 6-digit code to finish signing in (expires in 10 minutes):</p>
       <div style="margin:0 0 18px;padding:18px 20px;text-align:center;border-radius:12px;background-color:${STOW_EMAIL_THEME.cornsilk};border:2px solid ${STOW_EMAIL_THEME.olive};">
         <span style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:30px;font-weight:800;letter-spacing:8px;color:${STOW_EMAIL_THEME.oliveDark};">
           ${safeOtp}
         </span>
       </div>
       ${renderCallout(
         'Keep this code private',
         'If you did not try to sign in, change your password immediately.',
         { danger: true }
       )}`,
      {
        eyebrow: 'TWO-FACTOR AUTH',
        preheader: `Your STOW sign-in verification code is ${plainOtp}.`,
      }
    ),
    text: `Hi ${plainName},\n\nYour 6-digit login code is: ${plainOtp} (expires in 10 minutes).`,
  };
}
