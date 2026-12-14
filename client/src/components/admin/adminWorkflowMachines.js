/**
 * Explicit finite-state reducers for Admin CRUD dialogs and Order fulfillment status transitions.
 */

export function createEntityDialogState(emptyForm) {
  return {
    mode: 'closed',
    submitPhase: 'idle',
    entity: null,
    formState: { ...emptyForm },
    fieldErrors: {},
    serverError: '',
  };
}

export function entityDialogReducer(state, action) {
  const isBusy = state.submitPhase !== 'idle';

  switch (action.type) {
    case 'OPEN_CREATE':
      return {
        mode: 'create',
        submitPhase: 'idle',
        entity: null,
        formState: { ...action.emptyForm },
        fieldErrors: {},
        serverError: '',
      };

    case 'OPEN_EDIT':
      return {
        mode: 'edit',
        submitPhase: 'idle',
        entity: action.entity,
        formState: { ...action.formState },
        fieldErrors: {},
        serverError: '',
      };

    case 'CLOSE':
      if (isBusy) return state;
      return {
        ...state,
        mode: 'closed',
        submitPhase: 'idle',
        entity: null,
        fieldErrors: {},
        serverError: '',
      };

    case 'SET_FIELD': {
      const nextErrors = { ...state.fieldErrors };
      if (nextErrors[action.field]) {
        nextErrors[action.field] = undefined;
      }
      if (action.field === 'category') {
        nextErrors.customCategoryName = undefined;
        nextErrors.customCategoryDescription = undefined;
      }
      return {
        ...state,
        formState: {
          ...state.formState,
          [action.field]: action.value,
        },
        fieldErrors: nextErrors,
      };
    }

    case 'SET_IMAGE_ERROR':
      return {
        ...state,
        fieldErrors: {
          ...state.fieldErrors,
          image: action.error,
        },
      };

    case 'VALIDATION_ERROR':
      return {
        ...state,
        submitPhase: 'idle',
        fieldErrors: action.errors || {},
        serverError: '',
      };

    case 'START_SUBMIT':
      if (state.mode === 'closed' || isBusy) return state;
      return {
        ...state,
        submitPhase: action.phase || 'saving',
        fieldErrors: {},
        serverError: '',
      };

    case 'CATEGORY_PROMOTED':
      return {
        ...state,
        submitPhase: 'saving',
        formState: {
          ...state.formState,
          category: action.categoryId,
          customCategoryName: '',
          customCategoryDescription: '',
        },
      };

    case 'CATEGORY_FIELD_ERROR':
      return {
        ...state,
        submitPhase: 'idle',
        fieldErrors: {
          ...state.fieldErrors,
          customCategoryName: action.error,
        },
      };

    case 'SUBMIT_ERROR':
      return {
        ...state,
        submitPhase: 'idle',
        serverError: action.error || '',
      };

    case 'SUBMIT_SUCCESS':
      return createEntityDialogState(action.emptyForm || state.formState);

    default:
      return state;
  }
}

export function createInitialOrderModalState() {
  return {
    mode: 'closed',
    inspectOrderId: null,
    statusOrder: null,
    nextStatus: '',
    statusNote: '',
    statusErrors: {},
    statusServerError: '',
  };
}

export function adminOrderModalReducer(state, action) {
  switch (action.type) {
    case 'OPEN_INSPECT':
      return {
        ...createInitialOrderModalState(),
        mode: 'inspecting',
        inspectOrderId: action.orderId,
      };

    case 'CLOSE_INSPECT':
      return state.mode === 'inspecting' ? createInitialOrderModalState() : state;

    case 'OPEN_STATUS':
      return {
        mode: 'editing_status',
        inspectOrderId: null,
        statusOrder: action.order,
        nextStatus: action.initialNextStatus || '',
        statusNote: '',
        statusErrors: {},
        statusServerError: '',
      };

    case 'SET_NEXT_STATUS':
      return {
        ...state,
        nextStatus: action.value,
        statusErrors: { ...state.statusErrors, status: undefined },
      };

    case 'SET_STATUS_NOTE':
      return {
        ...state,
        statusNote: action.value,
        statusErrors: { ...state.statusErrors, note: undefined },
      };

    case 'VALIDATION_ERROR':
      return {
        ...state,
        mode: 'editing_status',
        statusErrors: action.errors || {},
        statusServerError: '',
      };

    case 'START_CANCEL_CONFIRM':
      if (state.mode !== 'editing_status') return state;
      return {
        ...state,
        mode: 'confirming_cancel',
        statusServerError: '',
      };

    case 'ABORT_CANCEL_CONFIRM':
      if (state.mode !== 'confirming_cancel') return state;
      return {
        ...state,
        mode: 'editing_status',
      };

    case 'START_SAVE':
      if (state.mode !== 'editing_status' && state.mode !== 'confirming_cancel') {
        return state;
      }
      return {
        ...state,
        mode: 'saving_status',
        statusErrors: {},
        statusServerError: '',
      };

    case 'SAVE_ERROR':
      return {
        ...state,
        mode: 'editing_status',
        statusServerError: action.error || '',
      };

    case 'SAVE_SUCCESS':
      return createInitialOrderModalState();

    case 'CLOSE':
      if (state.mode === 'saving_status' || state.mode === 'confirming_cancel') {
        return state;
      }
      return createInitialOrderModalState();

    default:
      return state;
  }
}
