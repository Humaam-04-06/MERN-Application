const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#x27;',
  '/': '&#x2F;',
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

function wrapHtmlLayout(heading, bodyHtml) {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><title>${escapeHtml(heading)}</title></head>
<body style="font-family:system-ui,-apple-system,sans-serif;color:#111827;line-height:1.6;max-width:600px;margin:0 auto;padding:24px;">
  <h2 style="margin:0 0 16px;">${escapeHtml(heading)}</h2>
  ${bodyHtml}
  <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;" />
  <p style="font-size:12px;color:#6b7280;">Smart Inventory &amp; Order Management System</p>
</body>
</html>`;
}

export function buildVerificationEmail({ name, verifyUrl, allowedOrigins }) {
  const safeName = escapeHtml(name);
  const plainName = sanitizePlainText(name);
  const safeUrl = assertSafeHttpUrl(verifyUrl, allowedOrigins);
  const escapedUrl = escapeHrefUrl(safeUrl);

  return {
    subject: sanitizeEmailHeader('Verify your Smart Inventory account'),
    html: wrapHtmlLayout(
      'Verify Your Email Address',
      `<p>Hi ${safeName},</p>
       <p>Thanks for registering. Please verify your email address by clicking the link below:</p>
       <p><a href="${escapedUrl}">Verify Email Address</a></p>
       <p>If you did not create this account, you can safely ignore this email.</p>`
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
    subject: sanitizeEmailHeader('Email Verified — Account Active'),
    html: wrapHtmlLayout(
      'Email Verified Successfully',
      `<p>Hi ${safeName},</p>
       <p>Your email address has been verified and your account is now active.</p>
       <p><a href="${escapedUrl}">Sign In to Your Account</a></p>`
    ),
    text: `Hi ${plainName},\n\nYour email address is verified and your account is now active. Sign in at: ${safeUrl}`,
  };
}

export function buildPasswordResetEmail({ name, resetUrl, allowedOrigins }) {
  const safeName = escapeHtml(name);
  const plainName = sanitizePlainText(name);
  const safeUrl = assertSafeHttpUrl(resetUrl, allowedOrigins);
  const escapedUrl = escapeHrefUrl(safeUrl);

  return {
    subject: sanitizeEmailHeader('Reset Your Smart Inventory Password'),
    html: wrapHtmlLayout(
      'Password Reset Request',
      `<p>Hi ${safeName},</p>
       <p>We received a request to reset your password. Use the link below (valid for 30 minutes):</p>
       <p><a href="${escapedUrl}">Reset Password</a></p>
       <p>If you did not request this, please ignore this email.</p>`
    ),
    text: `Hi ${plainName},\n\nReset your password (valid for 30 minutes): ${safeUrl}\n\nIf you did not request this, ignore this email.`,
  };
}

export function buildPasswordChangedEmail({ name }) {
  const safeName = escapeHtml(name);
  const plainName = sanitizePlainText(name);

  return {
    subject: sanitizeEmailHeader('Your Password Was Changed'),
    html: wrapHtmlLayout(
      'Password Updated',
      `<p>Hi ${safeName},</p>
       <p>This is a confirmation that your account password was recently changed.</p>
       <p>If you did not perform this change, contact support immediately.</p>`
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
      lineTotal: (qty * unit).toFixed(2),
    };
  });

  const rowsHtml = validatedItems
    .map(
      (item) =>
        `<li>${escapeHtml(item.rawName)} &times; ${item.qty} — $${item.lineTotal}</li>`
    )
    .join('');

  const rowsText = validatedItems
    .map(
      (item) =>
        `- ${sanitizePlainText(item.rawName)} x${item.qty}: $${item.lineTotal}`
    )
    .join('\n');

  return {
    subject: sanitizeEmailHeader(`Order Confirmed: ${plainOrder}`),
    html: wrapHtmlLayout(
      `Order Confirmed (${plainOrder})`,
      `<p>Hi ${safeName},</p>
       <p>Thank you for your order <strong>${safeOrder}</strong>.</p>
       <ul>${rowsHtml}</ul>
       <p><strong>Total: ${escapeHtml(totalFormatted)}</strong></p>`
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
  const safeNote = note ? `<p>Note: ${escapeHtml(note)}</p>` : '';
  const textNote = note ? `\nNote: ${sanitizePlainText(note)}` : '';

  return {
    subject: sanitizeEmailHeader(`Order ${plainOrder} Status: ${plainStatus}`),
    html: wrapHtmlLayout(
      `Order Status Updated`,
      `<p>Hi ${safeName},</p>
       <p>Your order <strong>${safeOrder}</strong> is now <strong>${safeStatus}</strong>.</p>
       ${safeNote}`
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
    subject: sanitizeEmailHeader('Your Smart Inventory Login Verification Code'),
    html: wrapHtmlLayout(
      'Two-Factor Verification Code',
      `<p>Hi ${safeName},</p>
       <p>Use this 6-digit code to finish signing in (expires in 10 minutes):</p>
       <p style="font-size:24px;font-weight:700;letter-spacing:4px;">${safeOtp}</p>
       <p>If you did not try to sign in, change your password immediately.</p>`
    ),
    text: `Hi ${plainName},\n\nYour 6-digit login code is: ${plainOtp} (expires in 10 minutes).`,
  };
}
