import { describe, expect, it } from 'vitest';
import {
  adminOrderModalReducer,
  createEntityDialogState,
  createInitialOrderModalState,
  entityDialogReducer,
} from '../../src/components/admin/adminWorkflowMachines.js';
import {
  checkoutReducer,
  createInitialCheckoutState,
  createInitialProfileState,
  profileWorkspaceReducer,
} from '../../src/lib/workspaceStateMachines.js';

describe('Phase M3 Admin, Checkout & Profile explicit state machines (unit)', () => {
  describe('entityDialogReducer', () => {
    const empty = { name: '', description: '' };

    it('transitions cleanly across closed -> create -> saving -> closed and blocks double submit', () => {
      let state = createEntityDialogState(empty);
      expect(state.mode).toBe('closed');

      state = entityDialogReducer(state, { type: 'OPEN_CREATE', emptyForm: empty });
      expect(state.mode).toBe('create');
      expect(state.submitPhase).toBe('idle');

      state = entityDialogReducer(state, {
        type: 'SET_FIELD',
        field: 'name',
        value: 'Heavy Bins',
      });
      expect(state.formState.name).toBe('Heavy Bins');

      state = entityDialogReducer(state, { type: 'START_SUBMIT', phase: 'creating_category' });
      expect(state.submitPhase).toBe('creating_category');

      // Cannot close while busy submitting
      expect(entityDialogReducer(state, { type: 'CLOSE' })).toBe(state);

      state = entityDialogReducer(state, { type: 'CATEGORY_PROMOTED', categoryId: 'cat123' });
      expect(state.formState.category).toBe('cat123');
      expect(state.submitPhase).toBe('saving');

      state = entityDialogReducer(state, { type: 'SUBMIT_SUCCESS', emptyForm: empty });
      expect(state.mode).toBe('closed');
      expect(state.submitPhase).toBe('idle');
    });
  });

  describe('adminOrderModalReducer', () => {
    it('guards inspecting, confirming_cancel -> aborted restore, and saving_status lockouts', () => {
      const order = { _id: 'o1', orderNumber: 'ORD-1', status: 'Pending' };
      let state = createInitialOrderModalState();
      expect(state.mode).toBe('closed');

      state = adminOrderModalReducer(state, { type: 'OPEN_INSPECT', orderId: 'o1' });
      expect(state.mode).toBe('inspecting');
      expect(state.inspectOrderId).toBe('o1');

      state = adminOrderModalReducer(state, {
        type: 'OPEN_STATUS',
        order,
        initialNextStatus: 'Processing',
      });
      expect(state.mode).toBe('editing_status');
      expect(state.nextStatus).toBe('Processing');

      state = adminOrderModalReducer(state, { type: 'START_CANCEL_CONFIRM' });
      expect(state.mode).toBe('confirming_cancel');

      // Dialog stays locked open during cancel confirm and restores editing_status on abort
      state = adminOrderModalReducer(state, { type: 'ABORT_CANCEL_CONFIRM' });
      expect(state.mode).toBe('editing_status');
      expect(state.statusOrder).toBe(order);

      state = adminOrderModalReducer(state, { type: 'START_SAVE' });
      expect(state.mode).toBe('saving_status');
      expect(adminOrderModalReducer(state, { type: 'CLOSE' })).toBe(state);

      state = adminOrderModalReducer(state, { type: 'SAVE_SUCCESS' });
      expect(state.mode).toBe('closed');
    });
  });

  describe('checkoutReducer', () => {
    it('prefills user info only before edits and resets dirty prefill on order success', () => {
      let state = createInitialCheckoutState();
      expect(state.phase).toBe('editing');

      state = checkoutReducer(state, {
        type: 'PREFILL_USER',
        user: { name: 'Amina Noor', phone: '+1 555-0100' },
      });
      expect(state.address.fullName).toBe('Amina Noor');

      // Editing fullName marks it user-touched so future background user hydration won't overwrite
      state = checkoutReducer(state, {
        type: 'SET_ADDRESS_FIELD',
        field: 'fullName',
        value: 'Custom Recipient',
      });
      state = checkoutReducer(state, {
        type: 'PREFILL_USER',
        user: { name: 'Background Refetch', phone: '+1 555-9999' },
      });
      expect(state.address.fullName).toBe('Custom Recipient');
      expect(state.address.phone).toBe('+1 555-0100');

      state = checkoutReducer(state, { type: 'SUBMIT_START' });
      expect(state.phase).toBe('submitting');
      state = checkoutReducer(state, { type: 'SUBMIT_SUCCESS' });
      expect(state.phase).toBe('editing');
      expect(state.address.fullName).toBe('');
    });
  });

  describe('profileWorkspaceReducer', () => {
    it('blocks background user hydration once profile becomes dirty until save completes', () => {
      let state = createInitialProfileState();
      state = profileWorkspaceReducer(state, {
        type: 'HYDRATE_PROFILE',
        user: { name: 'Samira', phone: '123' },
      });
      expect(state.profile.phase).toBe('pristine');
      expect(state.profile.name).toBe('Samira');

      state = profileWorkspaceReducer(state, {
        type: 'SET_PROFILE_FIELD',
        field: 'name',
        value: 'Samira Edited',
      });
      expect(state.profile.phase).toBe('dirty');

      // Refetch while dirty does NOT wipe unsaved edits
      state = profileWorkspaceReducer(state, {
        type: 'HYDRATE_PROFILE',
        user: { name: 'Samira Old Server', phone: '999' },
      });
      expect(state.profile.name).toBe('Samira Edited');

      state = profileWorkspaceReducer(state, { type: 'PROFILE_SUBMIT' });
      expect(state.profile.phase).toBe('saving');

      state = profileWorkspaceReducer(state, {
        type: 'PROFILE_SAVED',
        user: { name: 'Samira Saved', phone: '555' },
      });
      expect(state.profile.phase).toBe('pristine');
      expect(state.profile.name).toBe('Samira Saved');
    });
  });
});
