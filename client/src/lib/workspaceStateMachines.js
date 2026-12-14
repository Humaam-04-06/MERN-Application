/**
 * Explicit finite-state reducers for Cart checkout reconciliation and Profile/Security workspaces.
 */

export const INITIAL_CHECKOUT_ADDRESS = {
  fullName: '',
  phone: '',
  street: '',
  city: '',
  postalCode: '',
  country: '',
};

export function createInitialCheckoutState() {
  return {
    phase: 'editing',
    address: { ...INITIAL_CHECKOUT_ADDRESS },
    prefilled: { fullName: false, phone: false },
    touched: { fullName: false, phone: false },
    fieldErrors: {},
    serverError: '',
    catalogNotice: '',
  };
}

export function checkoutReducer(state, action) {
  switch (action.type) {
    case 'RESET_ON_LOGOUT':
      return createInitialCheckoutState();

    case 'PREFILL_USER': {
      const user = action.user;
      if (!user) return state;

      const nextAddress = { ...state.address };
      const nextPrefilled = { ...state.prefilled };
      let changed = false;

      if (!state.touched.fullName && !state.prefilled.fullName && !state.address.fullName && user.name) {
        nextAddress.fullName = user.name;
        nextPrefilled.fullName = true;
        changed = true;
      }
      if (!state.touched.phone && !state.prefilled.phone && !state.address.phone && user.phone) {
        nextAddress.phone = user.phone;
        nextPrefilled.phone = true;
        changed = true;
      }

      if (!changed) return state;
      return {
        ...state,
        address: nextAddress,
        prefilled: nextPrefilled,
      };
    }

    case 'SET_ADDRESS_FIELD': {
      const nextErrors = { ...state.fieldErrors };
      if (nextErrors[action.field]) {
        delete nextErrors[action.field];
      }
      return {
        ...state,
        address: {
          ...state.address,
          [action.field]: action.value,
        },
        touched:
          action.field === 'fullName' || action.field === 'phone'
            ? { ...state.touched, [action.field]: true }
            : state.touched,
        fieldErrors: nextErrors,
        serverError: '',
      };
    }

    case 'APPLY_RECONCILIATION':
      return {
        ...state,
        serverError: '',
        catalogNotice: action.notice || '',
      };

    case 'CLEAR_MESSAGES':
      return {
        ...state,
        serverError: '',
        catalogNotice: '',
      };

    case 'VALIDATION_ERROR':
      return {
        ...state,
        phase: 'editing',
        fieldErrors: action.errors || {},
        serverError: action.serverError || '',
      };

    case 'SUBMIT_START':
      if (state.phase === 'submitting') return state;
      return {
        ...state,
        phase: 'submitting',
        fieldErrors: {},
        serverError: '',
      };

    case 'SUBMIT_FAILED':
      return {
        ...state,
        phase: 'editing',
        serverError: action.error || '',
      };

    case 'SUBMIT_SUCCESS':
      return createInitialCheckoutState();

    default:
      return state;
  }
}

export function createInitialProfileState() {
  return {
    profile: {
      phase: 'pristine',
      name: '',
      phone: '',
      errors: {},
      serverError: '',
    },
    password: {
      phase: 'idle',
      currentPassword: '',
      newPassword: '',
      confirmNewPassword: '',
      showCurrent: false,
      showNew: false,
      showConfirm: false,
      errors: {},
      serverError: '',
    },
    mfa: {
      phase: 'idle',
      mfaPassword: '',
      showMfaPassword: false,
      error: '',
    },
    avatar: {
      phase: 'idle',
      error: '',
    },
  };
}

export function profileWorkspaceReducer(state, action) {
  switch (action.type) {
    case 'HYDRATE_PROFILE':
      if (!action.user || state.profile.phase !== 'pristine') return state;
      return {
        ...state,
        profile: {
          ...state.profile,
          name: action.user.name || '',
          phone: action.user.phone || '',
        },
      };

    case 'SET_PROFILE_FIELD': {
      const nextErrors = { ...state.profile.errors };
      if (nextErrors[action.field]) nextErrors[action.field] = undefined;
      return {
        ...state,
        profile: {
          ...state.profile,
          phase: 'dirty',
          [action.field]: action.value,
          errors: nextErrors,
        },
      };
    }

    case 'PROFILE_VALIDATION_ERROR':
      return {
        ...state,
        profile: {
          ...state.profile,
          phase: 'error',
          errors: action.errors || {},
          serverError: '',
        },
      };

    case 'PROFILE_SUBMIT':
      if (state.profile.phase === 'saving') return state;
      return {
        ...state,
        profile: {
          ...state.profile,
          phase: 'saving',
          errors: {},
          serverError: '',
        },
      };

    case 'PROFILE_SAVED':
      return {
        ...state,
        profile: {
          phase: 'pristine',
          name: action.user?.name ?? state.profile.name,
          phone: action.user?.phone ?? state.profile.phone,
          errors: {},
          serverError: '',
        },
      };

    case 'PROFILE_ERROR':
      return {
        ...state,
        profile: {
          ...state.profile,
          phase: 'error',
          serverError: action.error || '',
        },
      };

    case 'SET_PASSWORD_FIELD': {
      const nextErrors = { ...state.password.errors };
      if (nextErrors[action.field]) nextErrors[action.field] = undefined;
      return {
        ...state,
        password: {
          ...state.password,
          [action.field]: action.value,
          errors: nextErrors,
          serverError: action.field === 'currentPassword' ? '' : state.password.serverError,
        },
      };
    }

    case 'TOGGLE_PASSWORD_VISIBILITY':
      return {
        ...state,
        password: {
          ...state.password,
          [action.key]: !state.password[action.key],
        },
      };

    case 'PASSWORD_VALIDATION_ERROR':
      return {
        ...state,
        password: {
          ...state.password,
          phase: 'error',
          errors: action.errors || {},
          serverError: '',
        },
      };

    case 'PASSWORD_SUBMIT':
      if (state.password.phase === 'saving') return state;
      return {
        ...state,
        password: {
          ...state.password,
          phase: 'saving',
          errors: {},
          serverError: '',
        },
      };

    case 'PASSWORD_SAVED':
      return {
        ...state,
        password: {
          ...state.password,
          phase: 'idle',
          currentPassword: '',
          newPassword: '',
          confirmNewPassword: '',
          errors: {},
          serverError: '',
        },
      };

    case 'PASSWORD_ERROR':
      return {
        ...state,
        password: {
          ...state.password,
          phase: 'error',
          serverError: action.error || '',
        },
      };

    case 'SET_MFA_PASSWORD':
      return {
        ...state,
        mfa: {
          ...state.mfa,
          mfaPassword: action.value,
          error: '',
        },
      };

    case 'TOGGLE_MFA_PASSWORD':
      return {
        ...state,
        mfa: {
          ...state.mfa,
          showMfaPassword: !state.mfa.showMfaPassword,
        },
      };

    case 'MFA_VALIDATION_ERROR':
      return {
        ...state,
        mfa: {
          ...state.mfa,
          phase: 'error',
          error: action.error || '',
        },
      };

    case 'MFA_SUBMIT':
      if (state.mfa.phase === 'saving') return state;
      return {
        ...state,
        mfa: {
          ...state.mfa,
          phase: 'saving',
          error: '',
        },
      };

    case 'MFA_SAVED':
      return {
        ...state,
        mfa: {
          ...state.mfa,
          phase: 'idle',
          mfaPassword: '',
          error: '',
        },
      };

    case 'MFA_ERROR':
      return {
        ...state,
        mfa: {
          ...state.mfa,
          phase: 'error',
          error: action.error || '',
        },
      };

    case 'AVATAR_BUSY':
      if (state.avatar.phase === 'busy') return state;
      return {
        ...state,
        avatar: {
          phase: 'busy',
          error: '',
        },
      };

    case 'AVATAR_SUCCESS':
      return {
        ...state,
        avatar: {
          phase: 'idle',
          error: '',
        },
      };

    case 'AVATAR_ERROR':
      return {
        ...state,
        avatar: {
          phase: 'error',
          error: action.error || '',
        },
      };

    default:
      return state;
  }
}
