export const PROFILE_PHONE_PATTERN = /^[0-9+\-\s()]{5,30}$/;

function utf8ByteLength(value) {
  return new TextEncoder().encode(String(value || '')).length;
}

/** Validates user profile name & phone updates against server schema rules. */
export function validateProfileUpdate(raw = {}) {
  const name = String(raw.name || '').trim();
  const phone = String(raw.phone || '').trim();
  const errors = {};

  if (name.length < 2 || name.length > 80) {
    errors.name = 'Name must be between 2 and 80 characters.';
  }
  if (phone !== '' && !PROFILE_PHONE_PATTERN.test(phone)) {
    errors.phone = 'Phone must be empty or contain 5-30 valid phone characters.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    clean: { name, phone },
  };
}

/** Validates password rotation fields against backend complexity & byte limits. */
export function validatePasswordChange(raw = {}) {
  const currentPassword = String(raw.currentPassword || '');
  const newPassword = String(raw.newPassword || '');
  const confirmNewPassword = String(raw.confirmNewPassword || '');
  const errors = {};

  if (!currentPassword) {
    errors.currentPassword = 'Enter your current password.';
  } else if (utf8ByteLength(currentPassword) > 72) {
    errors.currentPassword = 'Password cannot exceed 72 bytes.';
  }

  if (newPassword.length < 8) {
    errors.newPassword = 'Password must be at least 8 characters.';
  } else if (utf8ByteLength(newPassword) > 72) {
    errors.newPassword = 'Password cannot exceed 72 bytes.';
  } else if (!/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword) || !/\d/.test(newPassword)) {
    errors.newPassword = 'Password must include uppercase, lowercase, and a number.';
  } else if (currentPassword && newPassword === currentPassword) {
    errors.newPassword = 'New password must differ from current password.';
  }

  if (confirmNewPassword !== newPassword) {
    errors.confirmNewPassword = 'Passwords do not match.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    payload: { currentPassword, newPassword },
  };
}

/** Validates MFA confirmation password before toggling security state. */
export function validateMfaUpdate({ currentPassword = '' } = {}) {
  const clean = String(currentPassword);
  if (!clean) {
    return { isValid: false, error: 'Enter your current password to confirm this security change.' };
  }
  if (utf8ByteLength(clean) > 72) {
    return { isValid: false, error: 'Password cannot exceed 72 bytes.' };
  }
  return { isValid: true, error: '' };
}
