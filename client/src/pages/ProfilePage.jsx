import {
  LockKeyholeIcon,
  Shield01Icon,
  UserIcon,
  ViewIcon,
  ViewOffSlashIcon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useReducer, useRef } from 'react';
import { Link } from 'react-router-dom';
import { AccountSidebarShell } from '../components/account/AccountSidebarShell.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Input } from '../components/ui/Input.jsx';
import { UserAvatar } from '../components/ui/UserAvatar.jsx';
import { AUTH_ME_QUERY_KEY, useAuth } from '../context/AuthContext.jsx';
import { api } from '../lib/api.js';
import {
  chooseOAuthAvatar,
  deleteUserAvatar,
  uploadAvatarFile,
  validateAvatarFile,
} from '../lib/avatarImage.js';
import { alertSuccess, confirmDialog } from '../lib/sweetAlert.js';
import {
  validateMfaUpdate,
  validatePasswordChange,
  validateProfileUpdate,
} from '../lib/userValidation.js';
import {
  createInitialProfileState,
  profileWorkspaceReducer,
} from '../lib/workspaceStateMachines.js';

function extractApiError(error, fallback) {
  const data = error?.response?.data;
  if (typeof data?.error?.message === 'string' && data.error.message.trim()) {
    return data.error.message.trim();
  }
  if (typeof data?.message === 'string' && data.message.trim()) {
    return data.message.trim();
  }
  return fallback;
}

function PasswordInputRow({
  id,
  label,
  value,
  onChange,
  show,
  onToggleShow,
  error,
  errorId,
  disabled,
  autoComplete,
  inputRef,
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-ink">
        {label}
      </label>
      <div className="relative">
        <Input
          ref={inputRef}
          id={id}
          type={show ? 'text' : 'password'}
          value={value}
          autoComplete={autoComplete}
          disabled={disabled}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? errorId : undefined}
          className="pr-10"
          onChange={onChange}
        />
        <button
          type="button"
          aria-label={show ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          onClick={onToggleShow}
          className="absolute inset-y-0 right-0 flex items-center px-3 text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-primary"
        >
          <HugeiconsIcon
            icon={show ? ViewOffSlashIcon : ViewIcon}
            size={17}
            strokeWidth={1.7}
            aria-hidden="true"
          />
        </button>
      </div>
      {error && (
        <p id={errorId} className="mt-1 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** Provides personal profile editing, password rotation, and Email 2FA controls. */
export function ProfilePage() {
  const auth = useAuth();
  const queryClient = useQueryClient();
  const userScope = auth.user?.id || 'anon';

  const { data: freshProfile } = useQuery({
    queryKey: ['user-profile', userScope],
    queryFn: async () => {
      const res = await api.get('/users/profile');
      return res.data?.user || null;
    },
    enabled: Boolean(auth.user?.id),
    staleTime: 30_000,
  });

  const activeUser = freshProfile || auth.user;

  const [state, dispatch] = useReducer(
    profileWorkspaceReducer,
    undefined,
    createInitialProfileState
  );
  const { profile, password: passwordState, mfa, avatar } = state;
  const {
    name,
    phone,
    errors: profileErrors,
    serverError: profileServerError,
  } = profile;
  const savingProfile = profile.phase === 'saving';

  const {
    currentPassword,
    newPassword,
    confirmNewPassword,
    showCurrent,
    showNew,
    showConfirm,
    errors: passwordErrors,
    serverError: passwordServerError,
  } = passwordState;
  const savingPassword = passwordState.phase === 'saving';

  const { mfaPassword, showMfaPassword, error: mfaError } = mfa;
  const savingMfa = mfa.phase === 'saving';

  const avatarBusy = avatar.phase === 'busy';
  const avatarError = avatar.error;

  const profileRefs = useRef({});
  const passwordRefs = useRef({});
  const profileErrorRef = useRef(null);
  const passwordErrorRef = useRef(null);

  const syncAvatarUser = async (updatedUser) => {
    if (!updatedUser) return;
    auth.setUser(updatedUser);
    queryClient.setQueryData(['user-profile', userScope], updatedUser);
    await queryClient.invalidateQueries({ queryKey: AUTH_ME_QUERY_KEY });
  };

  const runAvatarMutation = async (action, successAlert, fallbackError) => {
    dispatch({ type: 'AVATAR_BUSY' });
    let updatedUser = null;
    try {
      updatedUser = await action();
      await syncAvatarUser(updatedUser);
    } catch (error) {
      dispatch({ type: 'AVATAR_ERROR', error: extractApiError(error, fallbackError) });
      return;
    }
    dispatch({ type: 'AVATAR_SUCCESS' });
    await alertSuccess(successAlert);
  };

  const handleAvatarFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || avatarBusy) return;

    const check = validateAvatarFile(file);
    if (!check.ok) {
      dispatch({ type: 'AVATAR_ERROR', error: check.error });
      return;
    }

    await runAvatarMutation(
      () => uploadAvatarFile(file),
      {
        title: 'Profile photo updated',
        text: 'Your new avatar photo has been saved across your workspace.',
      },
      'Failed to upload profile photo.'
    );
  };

  const handleUseOAuthAvatar = async () => {
    if (avatarBusy) return;
    const label = activeUser?.authProvider === 'github' ? 'GitHub' : 'Google';
    await runAvatarMutation(
      () => chooseOAuthAvatar('provider'),
      {
        title: 'Profile photo updated',
        text: `Your ${label} photo is now active.`,
      },
      'Failed to apply OAuth profile photo.'
    );
  };

  const handleRemoveAvatar = async () => {
    if (avatarBusy || !activeUser?.avatarUrl) return;
    const confirmed = await confirmDialog({
      title: 'Remove profile photo?',
      text: 'Your workspace badge will revert to your initials.',
      confirmButtonText: 'Remove photo',
      cancelButtonText: 'Keep photo',
      danger: true,
    });
    if (!confirmed) return;

    await runAvatarMutation(
      () => deleteUserAvatar(),
      {
        title: 'Profile photo removed',
        text: 'Your avatar has been cleared.',
      },
      'Failed to remove profile photo.'
    );
  };

  useEffect(() => {
    if (!activeUser) return;
    dispatch({ type: 'HYDRATE_PROFILE', user: activeUser });
  }, [activeUser]);

  const handleProfileSubmit = async (event) => {
    event.preventDefault();
    if (savingProfile) return;

    const validation = validateProfileUpdate({ name, phone });
    if (!validation.isValid) {
      dispatch({ type: 'PROFILE_VALIDATION_ERROR', errors: validation.errors });
      const firstKey = ['name', 'phone'].find((k) => validation.errors[k]);
      if (firstKey) profileRefs.current[firstKey]?.focus();
      return;
    }

    dispatch({ type: 'PROFILE_SUBMIT' });
    try {
      const res = await api.patch('/users/profile', validation.clean);
      const updatedUser = res.data?.user;
      if (updatedUser) {
        auth.setUser(updatedUser);
        queryClient.setQueryData(['user-profile', userScope], updatedUser);
        await queryClient.invalidateQueries({ queryKey: AUTH_ME_QUERY_KEY });
      }
      dispatch({ type: 'PROFILE_SAVED', user: updatedUser });

      await alertSuccess({
        title: 'Profile updated',
        text: 'Your account details have been saved.',
      });
    } catch (error) {
      dispatch({
        type: 'PROFILE_ERROR',
        error: extractApiError(error, 'Failed to update your profile.'),
      });
      requestAnimationFrame(() => profileErrorRef.current?.focus());
    }
  };

  const handlePasswordSubmit = async (event) => {
    event.preventDefault();
    if (savingPassword) return;

    const validation = validatePasswordChange({
      currentPassword,
      newPassword,
      confirmNewPassword,
    });
    if (!validation.isValid) {
      dispatch({ type: 'PASSWORD_VALIDATION_ERROR', errors: validation.errors });
      const firstKey = ['currentPassword', 'newPassword', 'confirmNewPassword'].find(
        (k) => validation.errors[k]
      );
      if (firstKey) passwordRefs.current[firstKey]?.focus();
      return;
    }

    dispatch({ type: 'PASSWORD_SUBMIT' });
    try {
      await api.patch('/users/password', validation.payload);
      dispatch({ type: 'PASSWORD_SAVED' });
      await alertSuccess({
        title: 'Password updated',
        text: 'Your password was updated and an SMTP security alert was sent to your email.',
      });
    } catch (error) {
      dispatch({
        type: 'PASSWORD_ERROR',
        error: extractApiError(error, 'Failed to change your password.'),
      });
      requestAnimationFrame(() => passwordErrorRef.current?.focus());
    }
  };

  const handleMfaToggle = async () => {
    if (savingMfa) return;

    const check = validateMfaUpdate({ currentPassword: mfaPassword });
    if (!check.isValid) {
      dispatch({ type: 'MFA_VALIDATION_ERROR', error: check.error });
      return;
    }

    const nextEnabled = !activeUser?.mfaEnabled;
    if (!nextEnabled) {
      const confirmed = await confirmDialog({
        title: 'Disable two-factor authentication?',
        text: 'Future sign-ins will require only your password.',
        confirmButtonText: 'Disable 2FA',
        cancelButtonText: 'Keep 2FA active',
        danger: true,
      });
      if (!confirmed) return;
    }

    const payload = {
      mfaEnabled: nextEnabled,
      mfaMethod: nextEnabled ? 'email' : 'none',
      currentPassword: mfaPassword,
    };

    dispatch({ type: 'MFA_SUBMIT' });
    try {
      const res = await api.patch('/users/mfa', payload);
      const updatedUser = res.data?.user;
      if (updatedUser) {
        auth.setUser(updatedUser);
        queryClient.setQueryData(['user-profile', userScope], updatedUser);
      }
      dispatch({ type: 'MFA_SAVED' });
      await alertSuccess({
        title: nextEnabled ? 'Email 2FA enabled' : 'Two-factor auth disabled',
        text: nextEnabled
          ? 'Future logins will require an email verification code.'
          : 'Two-factor authentication has been turned off.',
      });
    } catch (error) {
      dispatch({
        type: 'MFA_ERROR',
        error: extractApiError(error, 'Could not update MFA setting.'),
      });
    }
  };

  return (
    <AccountSidebarShell activePath="/profile">
      <div className="space-y-8">
        <header className="flex flex-col gap-3 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-3xl text-ink sm:text-4xl">Profile &amp; Security</h1>
            <p className="mt-1.5 text-sm text-ink-muted">
              Update your display name, contact number, password, and two-factor protection.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={activeUser?.isEmailVerified ? 'primary' : 'peach'}>
              {activeUser?.isEmailVerified ? 'Email Verified' : 'Pending Verification'}
            </Badge>
            <Badge variant={activeUser?.mfaEnabled ? 'accent' : 'default'}>
              {activeUser?.mfaEnabled
                ? `2FA: ${String(activeUser.mfaMethod || 'email').toUpperCase()}`
                : '2FA: Off'}
            </Badge>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2 xl:items-start">
          <section
            aria-labelledby="personal-info-heading"
            className="rounded-[var(--radius-lg)] border border-border bg-surface p-5 sm:p-6"
          >
            <div className="flex items-center gap-2 border-b border-border pb-3">
              <HugeiconsIcon icon={UserIcon} size={20} strokeWidth={1.8} className="text-primary" aria-hidden="true" />
              <h2 id="personal-info-heading" className="font-display text-2xl text-ink">
                Personal Information
              </h2>
            </div>

            <div className="mt-5 rounded-[var(--radius-md)] border border-border bg-bg/60 p-4">
              <div className="flex flex-wrap items-center gap-4">
                <UserAvatar user={activeUser} size="xl" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div>
                    <p className="text-sm font-medium text-ink">Profile photo</p>
                    <p className="text-xs text-ink-muted">
                      Upload a JPEG, PNG, or WebP photo (max 2 MB) to display in your navbar and dashboard.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      htmlFor="profile-avatar-upload"
                      className="inline-flex h-9 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border border-border bg-surface px-3 text-xs font-medium text-ink transition-colors hover:border-primary hover:bg-surface-muted focus-within:outline-2 focus-within:outline-primary"
                    >
                      <span>{avatarBusy ? 'Updating...' : 'Upload profile photo'}</span>
                      <input
                        id="profile-avatar-upload"
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        disabled={avatarBusy}
                        className="sr-only"
                        onChange={handleAvatarFileChange}
                      />
                    </label>
                    {activeUser?.oauthAvatarUrl && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={avatarBusy}
                        onClick={handleUseOAuthAvatar}
                      >
                        Use {activeUser.authProvider === 'github' ? 'GitHub' : 'Google'} photo
                      </Button>
                    )}
                    {activeUser?.avatarUrl && (
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        disabled={avatarBusy}
                        onClick={handleRemoveAvatar}
                      >
                        Remove photo
                      </Button>
                    )}
                  </div>
                </div>
              </div>
              {avatarError && (
                <p role="alert" className="mt-3 text-xs text-danger">
                  {avatarError}
                </p>
              )}
            </div>

            <form onSubmit={handleProfileSubmit} noValidate className="mt-5 space-y-4">
              {profileServerError && (
                <div
                  ref={profileErrorRef}
                  tabIndex={-1}
                  role="alert"
                  className="rounded-[var(--radius-md)] border border-danger/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger outline-none"
                >
                  {profileServerError}
                </div>
              )}

              <div>
                <label htmlFor="profile-email" className="mb-1 block text-xs font-medium text-ink">
                  Email address
                </label>
                <Input
                  id="profile-email"
                  type="email"
                  value={activeUser?.email || ''}
                  readOnly
                  disabled
                />
              </div>

              <div>
                <label htmlFor="profile-name" className="mb-1 block text-xs font-medium text-ink">
                  Full name
                </label>
                <Input
                  ref={(el) => {
                    profileRefs.current.name = el;
                  }}
                  id="profile-name"
                  type="text"
                  value={name}
                  autoComplete="name"
                  disabled={savingProfile}
                  aria-invalid={profileErrors.name ? 'true' : undefined}
                  aria-describedby={profileErrors.name ? 'profile-name-error' : undefined}
                  onChange={(e) =>
                    dispatch({ type: 'SET_PROFILE_FIELD', field: 'name', value: e.target.value })
                  }
                />
                {profileErrors.name && (
                  <p id="profile-name-error" className="mt-1 text-xs text-danger">
                    {profileErrors.name}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="profile-phone" className="mb-1 block text-xs font-medium text-ink">
                  Contact phone
                </label>
                <Input
                  ref={(el) => {
                    profileRefs.current.phone = el;
                  }}
                  id="profile-phone"
                  type="tel"
                  value={phone}
                  placeholder="+1 555-0148"
                  autoComplete="tel"
                  disabled={savingProfile}
                  aria-invalid={profileErrors.phone ? 'true' : undefined}
                  aria-describedby={profileErrors.phone ? 'profile-phone-error' : undefined}
                  onChange={(e) =>
                    dispatch({ type: 'SET_PROFILE_FIELD', field: 'phone', value: e.target.value })
                  }
                />
                {profileErrors.phone && (
                  <p id="profile-phone-error" className="mt-1 text-xs text-danger">
                    {profileErrors.phone}
                  </p>
                )}
              </div>

              <Button type="submit" variant="primary" size="md" disabled={savingProfile}>
                {savingProfile ? 'Saving...' : 'Save profile'}
              </Button>
            </form>
          </section>

          <section
            aria-labelledby="change-password-heading"
            className="rounded-[var(--radius-lg)] border border-border bg-surface p-5 sm:p-6"
          >
            <div className="flex items-center gap-2 border-b border-border pb-3">
              <HugeiconsIcon
                icon={LockKeyholeIcon}
                size={20}
                strokeWidth={1.8}
                className="text-primary"
                aria-hidden="true"
              />
              <h2 id="change-password-heading" className="font-display text-2xl text-ink">
                Change Password
              </h2>
            </div>

            <form onSubmit={handlePasswordSubmit} noValidate className="mt-5 space-y-4">
              {passwordServerError && (
                <div
                  ref={passwordErrorRef}
                  tabIndex={-1}
                  role="alert"
                  className="rounded-[var(--radius-md)] border border-danger/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger outline-none"
                >
                  {passwordServerError}
                </div>
              )}

              {activeUser?.hasPassword === false ? (
                <div className="rounded-[var(--radius-md)] border border-border bg-bg p-4 text-xs text-ink-muted">
                  <p className="font-medium text-ink">Passwordless social account</p>
                  <p className="mt-1">
                    You signed in via Google or GitHub and do not have a local password yet.{' '}
                    <Link to="/forgot-password" className="font-medium text-primary hover:underline">
                      Set a password via reset link
                    </Link>{' '}
                    to enable local password sign-in or password-confirmed 2FA changes.
                  </p>
                </div>
              ) : (
                <>
                  <p className="text-xs text-ink-muted">
                    Use at least 8 characters with uppercase, lowercase, and a number (max 72 bytes).
                    Signed in via Google or GitHub without a local password?{' '}
                    <Link to="/forgot-password" className="font-medium text-primary hover:underline">
                      Set a password via reset link
                    </Link>
                    .
                  </p>

                  <PasswordInputRow
                    id="profile-current-password"
                    label="Current password"
                    value={currentPassword}
                    autoComplete="current-password"
                    show={showCurrent}
                    onToggleShow={() =>
                      dispatch({ type: 'TOGGLE_PASSWORD_VISIBILITY', key: 'showCurrent' })
                    }
                    error={passwordErrors.currentPassword}
                    errorId="profile-current-password-error"
                    disabled={savingPassword}
                    inputRef={(el) => {
                      passwordRefs.current.currentPassword = el;
                    }}
                    onChange={(e) =>
                      dispatch({
                        type: 'SET_PASSWORD_FIELD',
                        field: 'currentPassword',
                        value: e.target.value,
                      })
                    }
                  />

                  <PasswordInputRow
                    id="profile-new-password"
                    label="New password"
                    value={newPassword}
                    autoComplete="new-password"
                    show={showNew}
                    onToggleShow={() =>
                      dispatch({ type: 'TOGGLE_PASSWORD_VISIBILITY', key: 'showNew' })
                    }
                    error={passwordErrors.newPassword}
                    errorId="profile-new-password-error"
                    disabled={savingPassword}
                    inputRef={(el) => {
                      passwordRefs.current.newPassword = el;
                    }}
                    onChange={(e) =>
                      dispatch({
                        type: 'SET_PASSWORD_FIELD',
                        field: 'newPassword',
                        value: e.target.value,
                      })
                    }
                  />

                  <PasswordInputRow
                    id="profile-confirm-password"
                    label="Confirm new password"
                    value={confirmNewPassword}
                    autoComplete="new-password"
                    show={showConfirm}
                    onToggleShow={() =>
                      dispatch({ type: 'TOGGLE_PASSWORD_VISIBILITY', key: 'showConfirm' })
                    }
                    error={passwordErrors.confirmNewPassword}
                    errorId="profile-confirm-password-error"
                    disabled={savingPassword}
                    inputRef={(el) => {
                      passwordRefs.current.confirmNewPassword = el;
                    }}
                    onChange={(e) =>
                      dispatch({
                        type: 'SET_PASSWORD_FIELD',
                        field: 'confirmNewPassword',
                        value: e.target.value,
                      })
                    }
                  />

                  <Button type="submit" variant="primary" size="md" disabled={savingPassword}>
                    {savingPassword ? 'Updating...' : 'Update password'}
                  </Button>
                </>
              )}
            </form>
          </section>
        </div>

        <section
          aria-labelledby="mfa-settings-heading"
          className="rounded-[var(--radius-lg)] border border-border bg-surface p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <HugeiconsIcon
                icon={Shield01Icon}
                size={20}
                strokeWidth={1.8}
                className="text-primary"
                aria-hidden="true"
              />
              <h2 id="mfa-settings-heading" className="font-display text-2xl text-ink">
                Two-Factor Authentication
              </h2>
            </div>
            <Badge variant={activeUser?.mfaEnabled ? 'primary' : 'default'}>
              {activeUser?.mfaEnabled ? 'Enabled' : 'Disabled'}
            </Badge>
          </div>

          <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex-1 space-y-3">
              <p className="text-sm text-ink-muted">
                Require a one-time email verification code at sign-in to protect your order and
                account records.
              </p>

              <div className="max-w-sm">
                <PasswordInputRow
                  id="profile-mfa-password"
                  label="Password to confirm security change"
                  value={mfaPassword}
                  autoComplete="current-password"
                  show={showMfaPassword}
                  onToggleShow={() => dispatch({ type: 'TOGGLE_MFA_PASSWORD' })}
                  error={mfaError}
                  errorId="profile-mfa-password-error"
                  disabled={savingMfa}
                  onChange={(e) => dispatch({ type: 'SET_MFA_PASSWORD', value: e.target.value })}
                />
              </div>
            </div>

            <Button
              type="button"
              variant={activeUser?.mfaEnabled ? 'danger' : 'outline'}
              size="md"
              disabled={savingMfa}
              onClick={handleMfaToggle}
            >
              {savingMfa
                ? 'Updating...'
                : activeUser?.mfaEnabled
                  ? 'Disable 2FA'
                  : 'Enable Email 2FA'}
            </Button>
          </div>
        </section>
      </div>
    </AccountSidebarShell>
  );
}
