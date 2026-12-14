import { describe, expect, it } from 'vitest';
import {
  createInitialLoginState,
  createInitialRegisterState,
  createInitialResetState,
  createInitialVerifyResendState,
  loginMachineReducer,
  registerMachineReducer,
  resetMachineReducer,
  resolveVerifyViewPhase,
  verifyResendReducer,
} from '../../src/components/auth/authStateMachines.js';

describe('Phase M1 Auth explicit state machines (unit)', () => {
  describe('loginMachineReducer', () => {
    it('clears stale unverified_recovery state when email input changes and resets clean on BACK_TO_CREDENTIALS', () => {
      let state = createInitialLoginState();
      expect(state.phase).toBe('credentials');

      state = loginMachineReducer(state, { type: 'SET_EMAIL', value: 'old@example.com' });
      state = loginMachineReducer(state, { type: 'SET_PASSWORD', value: 'Secret123' });
      state = loginMachineReducer(state, { type: 'SUBMIT_CREDENTIALS' });
      expect(state.phase).toBe('submitting_credentials');

      state = loginMachineReducer(state, {
        type: 'CREDENTIALS_UNVERIFIED',
        email: 'old@example.com',
        errorMsg: 'Verify first',
      });
      expect(state.phase).toBe('unverified_recovery');
      expect(state.unverifiedEmail).toBe('old@example.com');

      // Changing email clears stale unverifiedEmail & alert
      state = loginMachineReducer(state, { type: 'SET_EMAIL', value: 'new@example.com' });
      expect(state.phase).toBe('credentials');
      expect(state.unverifiedEmail).toBe('');
      expect(state.errorMsg).toBe('');

      // Entering MFA then backing out clears password/code/expired flags
      state = loginMachineReducer(state, { type: 'ENTER_MFA', method: 'email' });
      expect(state.phase).toBe('mfa_challenge');
      state = loginMachineReducer(state, { type: 'MFA_FAILED', expired: true, errorMsg: 'Expired' });
      expect(state.phase).toBe('mfa_expired');

      state = loginMachineReducer(state, { type: 'BACK_TO_CREDENTIALS' });
      expect(state.phase).toBe('credentials');
      expect(state.password).toBe('');
      expect(state.mfaCode).toBe('');
      expect(state.errorMsg).toBe('');
    });

    it('rejects MFA submission while already submitting', () => {
      let state = createInitialLoginState();
      state = loginMachineReducer(state, { type: 'ENTER_MFA', method: 'totp' });
      state = loginMachineReducer(state, { type: 'SUBMIT_MFA' });
      expect(state.phase).toBe('verifying_mfa');

      // Duplicate credentials trigger cannot jump out of verifying_mfa
      const ignored = loginMachineReducer(state, { type: 'SUBMIT_CREDENTIALS' });
      expect(ignored).toBe(state);
    });
  });

  describe('registerMachineReducer', () => {
    it('transitions cleanly across conflict_409 -> editing -> sent -> reset_different_email', () => {
      let state = createInitialRegisterState('');
      expect(state.phase).toBe('form');

      state = registerMachineReducer(state, {
        type: 'SET_FIELD',
        field: 'email',
        value: 'taken@example.com',
      });
      state = registerMachineReducer(state, { type: 'SUBMIT_FORM' });
      expect(state.phase).toBe('submitting');

      state = registerMachineReducer(state, {
        type: 'SUBMIT_CONFLICT',
        email: 'taken@example.com',
        errorMsg: 'Already exists',
      });
      expect(state.phase).toBe('conflict_409');
      expect(state.conflictEmail).toBe('taken@example.com');

      // Changing email clears stale 409 conflict recovery
      state = registerMachineReducer(state, {
        type: 'SET_FIELD',
        field: 'email',
        value: 'fresh@example.com',
      });
      expect(state.phase).toBe('form');
      expect(state.conflictEmail).toBe('');
      expect(state.invalidField).toBe('');

      state = registerMachineReducer(state, { type: 'SUBMIT_FORM' });
      state = registerMachineReducer(state, { type: 'SUBMIT_SENT', email: 'fresh@example.com' });
      expect(state.phase).toBe('sent');
      expect(state.registeredEmail).toBe('fresh@example.com');
      expect(state.password).toBe('');

      state = registerMachineReducer(state, { type: 'USE_DIFFERENT_EMAIL' });
      expect(state.phase).toBe('form');
      expect(state.registeredEmail).toBe('');
      expect(state.email).toBe('');
    });
  });

  describe('resetMachineReducer & verify helpers', () => {
    it('models reset-password lifecycle without conflicting boolean flags', () => {
      expect(createInitialResetState('', false).phase).toBe('invalid_token');

      let state = createInitialResetState('tok_123', true);
      expect(state.phase).toBe('form');
      state = resetMachineReducer(state, { type: 'SUBMIT' });
      expect(state.phase).toBe('submitting');
      state = resetMachineReducer(state, { type: 'COMPLETE' });
      expect(state.phase).toBe('completed');
      expect(state.password).toBe('');

      let exp = createInitialResetState('tok_123', true);
      exp = resetMachineReducer(exp, { type: 'SUBMIT' });
      exp = resetMachineReducer(exp, { type: 'EXPIRE', errorMsg: 'Link expired' });
      expect(exp.phase).toBe('expired');
      // Cannot re-submit once expired
      expect(resetMachineReducer(exp, { type: 'SUBMIT' })).toBe(exp);
    });

    it('resolves verify email view phase and resend states cleanly', () => {
      expect(resolveVerifyViewPhase(false, {})).toBe('missing_token');
      expect(resolveVerifyViewPhase(true, { isLoading: true })).toBe('verifying');
      expect(resolveVerifyViewPhase(true, { isSuccess: true })).toBe('verified');
      expect(resolveVerifyViewPhase(true, { isError: true })).toBe('invalid_token');

      let resend = createInitialVerifyResendState();
      expect(resend.phase).toBe('idle');
      resend = verifyResendReducer(resend, { type: 'SUBMIT' });
      expect(resend.phase).toBe('submitting');
      resend = verifyResendReducer(resend, { type: 'SENT', statusMsg: 'Sent!' });
      expect(resend.phase).toBe('sent');
      expect(resend.statusMsg).toBe('Sent!');
    });
  });
});
