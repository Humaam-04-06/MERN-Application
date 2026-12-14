import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../src/context/AuthContext.jsx';
import * as avatarImage from '../../src/lib/avatarImage.js';
import {
  OAuthAvatarModal,
  oauthAvatarReducer,
  createInitialOAuthAvatarState,
} from '../../src/components/account/OAuthAvatarModal.jsx';
import {
  createInitialDepotState,
  depotStateReducer,
} from '../../src/components/layout/depotStateMachine.js';
import { selectReducer } from '../../src/components/ui/Select.jsx';

describe('Phase M2 explicit UI state machines (unit)', () => {
  describe('depotStateReducer', () => {
    it('handles WebGL context loss mid-hoist cleanly by falling back without losing active container', () => {
      let state = createInitialDepotState();
      expect(state.renderer).toBe('booting');
      expect(state.cardPhase).toBe('idle');

      state = depotStateReducer(state, { type: 'WEBGL_READY' });
      expect(state.renderer).toBe('webgl');

      state = depotStateReducer(state, { type: 'SELECT_START', id: 'products' });
      expect(state.cardPhase).toBe('animating_open');
      expect(state.selectedId).toBe('products');

      // GPU context loss while container is mid-hoist preserves fallback card cleanly
      state = depotStateReducer(state, { type: 'WEBGL_CONTEXT_LOST' });
      expect(state.renderer).toBe('fallback');
      expect(state.cardPhase).toBe('open');
      expect(state.openId).toBe('products');
      expect(state.cardBox).toBeNull();

      state = depotStateReducer(state, { type: 'CLOSE_START', hasScene: false });
      expect(state.cardPhase).toBe('idle');
      expect(state.openId).toBeNull();
      expect(state.selectedId).toBeNull();
    });

    it('clears closing state cleanly on CLOSE_COMPLETE', () => {
      let state = createInitialDepotState();
      state = depotStateReducer(state, { type: 'WEBGL_READY' });
      state = depotStateReducer(state, { type: 'SELECT_COMPLETE', id: 'orders' });
      state = depotStateReducer(state, {
        type: 'CARD_LAYOUT',
        box: { left: 10, top: 20, width: 300, height: 220, c: 1 },
      });
      expect(state.cardPhase).toBe('open');
      expect(state.cardBox).toBeTruthy();

      state = depotStateReducer(state, { type: 'CLOSE_START', hasScene: true });
      expect(state.cardPhase).toBe('closing');
      state = depotStateReducer(state, { type: 'CLOSE_COMPLETE' });
      expect(state.cardPhase).toBe('idle');
      expect(state.openId).toBeNull();
      expect(state.cardBox).toBeNull();
    });
  });

  describe('selectReducer', () => {
    it('opens synchronously with resolved index, wraps arrows safely, and resets on close', () => {
      let state = { status: 'closed', dropUp: false, highlightedIndex: 0 };
      state = selectReducer(state, { type: 'OPEN', selectedIndex: 2, dropUp: true });
      expect(state.status).toBe('open');
      expect(state.dropUp).toBe(true);
      expect(state.highlightedIndex).toBe(2);

      state = selectReducer(state, { type: 'MOVE', delta: 2, count: 3, selectedIndex: 2 });
      expect(state.highlightedIndex).toBe(1);

      state = selectReducer(state, { type: 'CLOSE' });
      expect(state.status).toBe('closed');
    });
  });

  describe('oauthAvatarReducer & OAuthAvatarModal action labels', () => {
    it('distinguishes saving_provider vs uploading vs skipping busy phases', () => {
      let state = createInitialOAuthAvatarState();
      expect(state.phase).toBe('idle');

      state = oauthAvatarReducer(state, { type: 'START', phase: 'saving_provider' });
      expect(state.phase).toBe('saving_provider');

      // Duplicate trigger while busy is ignored
      const blocked = oauthAvatarReducer(state, { type: 'START', phase: 'uploading' });
      expect(blocked).toBe(state);

      state = oauthAvatarReducer(state, { type: 'ERROR', errorMsg: 'Upload failed' });
      expect(state.phase).toBe('error');
      expect(state.errorMsg).toBe('Upload failed');
    });

    it('shows provider saving label on provider button without showing Uploading on the upload control', async () => {
      let resolveReq;
      const chooseSpy = vi
        .spyOn(avatarImage, 'chooseOAuthAvatar')
        .mockImplementation(() => new Promise((r) => { resolveReq = r; }));

      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      try {
        render(
          <QueryClientProvider client={qc}>
            <AuthContext.Provider
              value={{
                isAuthenticated: true,
                user: {
                  id: 'u1',
                  name: 'Aria',
                  authProvider: 'google',
                  oauthAvatarUrl: 'https://lh3.googleusercontent.com/a/photo',
                  avatarSource: 'none',
                  needsAvatarChoice: true,
                },
                setUser: vi.fn(),
              }}
            >
              <OAuthAvatarModal />
            </AuthContext.Provider>
          </QueryClientProvider>
        );

        expect(screen.getByRole('dialog')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /use google photo/i }));
        expect(screen.getByRole('button', { name: /saving photo/i })).toBeDisabled();
        expect(screen.getByText(/upload another photo/i)).toBeInTheDocument();
        resolveReq?.({ id: 'u1', avatarSource: 'google', needsAvatarChoice: false });
      } finally {
        chooseSpy.mockRestore();
      }
    });
  });
});
