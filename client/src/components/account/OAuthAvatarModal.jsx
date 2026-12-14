import { useQueryClient } from '@tanstack/react-query';
import { Upload, X } from 'lucide-react';
import { useEffect, useId, useReducer, useRef } from 'react';
import { toast } from 'sonner';
import { AUTH_ME_QUERY_KEY, useAuth } from '../../context/AuthContext.jsx';
import { chooseOAuthAvatar, uploadAvatarFile, validateAvatarFile } from '../../lib/avatarImage.js';
import { sanitizeAvatarUrl } from '../../lib/sanitizeUrl.js';
import { Button } from '../ui/Button.jsx';
import { UserAvatar } from '../ui/UserAvatar.jsx';

function extractErrorMessage(err, fallback) {
  return (
    err?.response?.data?.error?.message ||
    err?.response?.data?.message ||
    err?.message ||
    fallback
  );
}

export function createInitialOAuthAvatarState() {
  return { phase: 'idle', errorMsg: '' };
}

export function oauthAvatarReducer(state, action) {
  const isBusy =
    state.phase === 'saving_provider' ||
    state.phase === 'uploading' ||
    state.phase === 'skipping';

  switch (action.type) {
    case 'START':
      if (isBusy) return state;
      return { phase: action.phase, errorMsg: '' };
    case 'SUCCESS':
      return { phase: 'idle', errorMsg: '' };
    case 'ERROR':
      return { phase: 'error', errorMsg: action.errorMsg || '' };
    default:
      return state;
  }
}

/** Prompts Google/GitHub sign-in users to keep their provider photo or upload a custom avatar. */
export function OAuthAvatarModal() {
  const auth = useAuth();
  const queryClient = useQueryClient();
  const fileInputId = useId();
  const fileInputRef = useRef(null);
  const dialogRef = useRef(null);

  const [state, dispatch] = useReducer(
    oauthAvatarReducer,
    undefined,
    createInitialOAuthAvatarState
  );
  const { phase, errorMsg } = state;
  const busy = phase === 'saving_provider' || phase === 'uploading' || phase === 'skipping';

  const user = auth.user;
  const isOpen = Boolean(auth.isAuthenticated && user?.needsAvatarChoice && user?.oauthAvatarUrl);
  const providerLabel = user?.authProvider === 'github' ? 'GitHub' : 'Google';
  const safeOAuthSrc = sanitizeAvatarUrl(user?.oauthAvatarUrl);

  const syncUpdatedUser = async (updatedUser) => {
    if (!updatedUser) return;
    auth.setUser(updatedUser);
    const scope = updatedUser.id || updatedUser._id;
    if (scope) {
      queryClient.setQueryData(['user-profile', String(scope)], updatedUser);
    }
    await queryClient.invalidateQueries({ queryKey: AUTH_ME_QUERY_KEY });
  };

  const handleUseProvider = async () => {
    if (busy) return;
    dispatch({ type: 'START', phase: 'saving_provider' });
    try {
      const updated = await chooseOAuthAvatar('provider');
      await syncUpdatedUser(updated);
      dispatch({ type: 'SUCCESS' });
      toast.success(`${providerLabel} profile photo saved.`);
    } catch (err) {
      dispatch({
        type: 'ERROR',
        errorMsg: extractErrorMessage(err, `Could not save ${providerLabel} photo.`),
      });
    }
  };

  const handleSkip = async () => {
    if (busy) return;
    dispatch({ type: 'START', phase: 'skipping' });
    try {
      const updated = await chooseOAuthAvatar('skip');
      await syncUpdatedUser(updated);
      dispatch({ type: 'SUCCESS' });
    } catch (err) {
      dispatch({
        type: 'ERROR',
        errorMsg: extractErrorMessage(err, 'Could not dismiss photo prompt.'),
      });
    }
  };

  const handleUploadChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || busy) return;

    const check = validateAvatarFile(file);
    if (!check.ok) {
      dispatch({ type: 'ERROR', errorMsg: check.error });
      return;
    }

    dispatch({ type: 'START', phase: 'uploading' });
    try {
      const updated = await uploadAvatarFile(file);
      await syncUpdatedUser(updated);
      dispatch({ type: 'SUCCESS' });
      toast.success('Custom profile photo uploaded.');
    } catch (err) {
      dispatch({
        type: 'ERROR',
        errorMsg: extractErrorMessage(err, 'Failed to upload profile photo.'),
      });
    }
  };

  useEffect(() => {
    if (!isOpen) return undefined;
    const dialogEl = dialogRef.current;
    dialogEl?.focus();

    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) {
        event.preventDefault();
        handleSkip();
        return;
      }
      if (event.key === 'Tab' && dialogEl) {
        const focusables = Array.from(
          dialogEl.querySelectorAll(
            'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) {
          event.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && (document.activeElement === first || document.activeElement === dialogEl)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, busy]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/55 p-4 backdrop-blur-xs"
      role="presentation"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="oauth-avatar-heading"
        className="relative w-full max-w-md rounded-[var(--radius-lg)] border border-border bg-surface p-6 text-ink shadow-2xl outline-none"
      >
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <p className="text-xs font-medium tracking-wide text-primary uppercase">
              Signed in with {providerLabel}
            </p>
            <h2 id="oauth-avatar-heading" className="mt-1 font-display text-2xl text-ink">
              Choose your profile photo
            </h2>
          </div>
          <button
            type="button"
            aria-label="Skip profile photo setup"
            disabled={busy}
            onClick={handleSkip}
            className="grid h-8 w-8 place-items-center rounded-full border border-border text-ink-muted hover:bg-surface-muted hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 flex flex-col items-center gap-3 rounded-[var(--radius-md)] border border-border bg-surface-muted/45 p-5 text-center">
          <UserAvatar
            user={user}
            src={safeOAuthSrc}
            alt={`${providerLabel} avatar preview`}
            size="xl"
          />
          <div>
            <p className="font-medium text-ink">{user.name}</p>
            <p className="text-xs text-ink-muted">
              Keep your {providerLabel} profile picture or upload a different photo from your device.
            </p>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 rounded-[var(--radius-md)] border border-danger/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
          >
            {errorMsg}
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2.5">
          <Button
            type="button"
            variant="primary"
            size="md"
            disabled={busy}
            onClick={handleUseProvider}
          >
            {phase === 'saving_provider' ? 'Saving photo...' : `Use ${providerLabel} photo`}
          </Button>

          <label
            htmlFor={fileInputId}
            className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] border border-border bg-bg px-4 text-sm font-medium text-ink transition-colors hover:border-primary hover:bg-surface-muted focus-within:outline-2 focus-within:outline-primary"
          >
            <Upload className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>{phase === 'uploading' ? 'Uploading...' : 'Upload another photo'}</span>
            <input
              ref={fileInputRef}
              id={fileInputId}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={busy}
              className="sr-only"
              onChange={handleUploadChange}
            />
          </label>

          <button
            type="button"
            disabled={busy}
            onClick={handleSkip}
            className="mt-1 py-1.5 text-xs font-medium text-ink-muted underline-offset-4 hover:text-ink hover:underline"
          >
            Use initials instead
          </button>
        </div>
      </div>
    </div>
  );
}
