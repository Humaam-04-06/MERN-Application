/**
 * Pure explicit finite-state reducers for authentication flows (Login, Register, Reset, Verify).
 */

export function createInitialLoginState() {
  return {
    phase: 'credentials',
    email: '',
    password: '',
    showPassword: false,
    mfaMethod: 'totp',
    mfaCode: '',
    unverifiedEmail: '',
    errorMsg: '',
    statusNote: '',
  };
}

export function loginMachineReducer(state, action) {
  switch (action.type) {
    case 'SET_EMAIL': {
      const resetRecovery = state.phase === 'unverified_recovery';
      return {
        ...state,
        phase: resetRecovery ? 'credentials' : state.phase,
        email: action.value,
        unverifiedEmail: resetRecovery ? '' : state.unverifiedEmail,
        errorMsg: resetRecovery ? '' : state.errorMsg,
        statusNote: resetRecovery ? '' : state.statusNote,
      };
    }

    case 'SET_PASSWORD':
      return { ...state, password: action.value };

    case 'TOGGLE_SHOW_PASSWORD':
      return { ...state, showPassword: !state.showPassword };

    case 'SET_MFA_CODE':
      return { ...state, mfaCode: action.value };

    case 'SET_ERROR':
      return { ...state, errorMsg: action.errorMsg || '' };

    case 'SET_STATUS_NOTE':
      return { ...state, statusNote: action.statusNote || '' };

    case 'OAUTH_ERROR':
      return {
        ...state,
        phase: 'credentials',
        unverifiedEmail: '',
        errorMsg: action.errorMsg || '',
        statusNote: '',
      };

    case 'ENTER_MFA':
      return {
        ...state,
        phase: 'mfa_challenge',
        mfaMethod: action.method === 'email' ? 'email' : 'totp',
        mfaCode: '',
        unverifiedEmail: '',
        errorMsg: '',
        statusNote: '',
      };

    case 'SUBMIT_CREDENTIALS':
      if (
        state.phase !== 'credentials' &&
        state.phase !== 'unverified_recovery'
      ) {
        return state;
      }
      return {
        ...state,
        phase: 'submitting_credentials',
        errorMsg: '',
        statusNote: '',
        unverifiedEmail: '',
      };

    case 'CREDENTIALS_VALIDATION_ERROR':
      return {
        ...state,
        phase: 'credentials',
        unverifiedEmail: '',
        errorMsg: action.errorMsg || '',
      };

    case 'CREDENTIALS_UNVERIFIED':
      return {
        ...state,
        phase: 'unverified_recovery',
        unverifiedEmail: action.email || '',
        errorMsg: action.errorMsg || '',
        statusNote: '',
      };

    case 'CREDENTIALS_FAILED':
      return {
        ...state,
        phase: 'credentials',
        unverifiedEmail: '',
        errorMsg: action.errorMsg || '',
      };

    case 'START_RESEND':
      if (state.phase !== 'unverified_recovery' || !state.unverifiedEmail) {
        return state;
      }
      return {
        ...state,
        phase: 'resending_verification',
        statusNote: '',
      };

    case 'RESEND_SUCCESS':
      if (state.phase !== 'resending_verification') return state;
      return {
        ...state,
        phase: 'unverified_recovery',
        statusNote: action.statusNote || '',
      };

    case 'RESEND_FAILED':
      if (state.phase !== 'resending_verification') return state;
      return {
        ...state,
        phase: 'unverified_recovery',
        errorMsg: action.errorMsg || '',
      };

    case 'SUBMIT_MFA':
      if (state.phase !== 'mfa_challenge') return state;
      return {
        ...state,
        phase: 'verifying_mfa',
        errorMsg: '',
      };

    case 'MFA_VALIDATION_ERROR':
      return {
        ...state,
        phase: state.phase === 'mfa_expired' ? 'mfa_expired' : 'mfa_challenge',
        errorMsg: action.errorMsg || '',
      };

    case 'MFA_FAILED':
      return {
        ...state,
        phase: action.expired ? 'mfa_expired' : 'mfa_challenge',
        errorMsg: action.errorMsg || '',
      };

    case 'BACK_TO_CREDENTIALS':
      return {
        ...state,
        phase: 'credentials',
        password: '',
        mfaCode: '',
        unverifiedEmail: '',
        errorMsg: '',
        statusNote: '',
      };

    default:
      return state;
  }
}

export function createInitialRegisterState(pendingEmail = '') {
  const initialEmail = typeof pendingEmail === 'string' ? pendingEmail.trim() : '';
  return {
    phase: initialEmail ? 'sent' : 'form',
    returnPhase: initialEmail ? 'sent' : 'form',
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    showPassword: false,
    showConfirmPassword: false,
    registeredEmail: initialEmail,
    conflictEmail: '',
    invalidField: '',
    errorMsg: '',
    statusNote: '',
  };
}

export function registerMachineReducer(state, action) {
  switch (action.type) {
    case 'SET_FIELD': {
      const next = {
        ...state,
        [action.field]: action.value,
        invalidField: state.invalidField === action.field ? '' : state.invalidField,
      };
      if (action.field === 'email' && state.phase === 'conflict_409') {
        next.phase = 'form';
        next.conflictEmail = '';
        next.errorMsg = '';
        next.statusNote = '';
      }
      return next;
    }

    case 'TOGGLE_SHOW_PASSWORD':
      return { ...state, showPassword: !state.showPassword };

    case 'TOGGLE_SHOW_CONFIRM':
      return { ...state, showConfirmPassword: !state.showConfirmPassword };

    case 'SET_ERROR':
      return { ...state, errorMsg: action.errorMsg || '' };

    case 'SET_STATUS_NOTE':
      return { ...state, statusNote: action.statusNote || '' };

    case 'VALIDATION_ERROR':
      return {
        ...state,
        phase: 'form',
        invalidField: action.field || '',
        errorMsg: action.errorMsg || '',
        conflictEmail: '',
        statusNote: '',
      };

    case 'SUBMIT_FORM':
      if (state.phase !== 'form' && state.phase !== 'conflict_409') return state;
      return {
        ...state,
        phase: 'submitting',
        errorMsg: '',
        statusNote: '',
        conflictEmail: '',
        invalidField: '',
      };

    case 'SUBMIT_CONFLICT':
      return {
        ...state,
        phase: 'conflict_409',
        conflictEmail: action.email || '',
        invalidField: 'email',
        errorMsg: action.errorMsg || '',
      };

    case 'SUBMIT_FAILED':
      return {
        ...state,
        phase: 'form',
        errorMsg: action.errorMsg || '',
      };

    case 'SUBMIT_SENT':
      return {
        ...state,
        phase: 'sent',
        returnPhase: 'sent',
        registeredEmail: action.email || '',
        password: '',
        confirmPassword: '',
        errorMsg: '',
        statusNote: '',
      };

    case 'START_RESEND': {
      if (state.phase !== 'sent' && state.phase !== 'conflict_409') return state;
      return {
        ...state,
        phase: 'resending',
        returnPhase: state.phase,
        errorMsg: '',
        statusNote: '',
      };
    }

    case 'RESEND_SUCCESS':
      if (state.phase !== 'resending') return state;
      return {
        ...state,
        phase: state.returnPhase === 'sent' ? 'sent' : 'conflict_409',
        statusNote: action.statusNote || '',
      };

    case 'RESEND_FAILED':
      if (state.phase !== 'resending') return state;
      return {
        ...state,
        phase: state.returnPhase === 'sent' ? 'sent' : 'conflict_409',
        errorMsg: action.errorMsg || '',
      };

    case 'USE_DIFFERENT_EMAIL':
      return {
        ...state,
        phase: 'form',
        returnPhase: 'form',
        registeredEmail: '',
        conflictEmail: '',
        email: '',
        password: '',
        confirmPassword: '',
        invalidField: '',
        errorMsg: '',
        statusNote: '',
      };

    default:
      return state;
  }
}

export function createInitialResetState(rawToken = '', hasValidToken = false) {
  return {
    phase: hasValidToken && rawToken ? 'form' : 'invalid_token',
    password: '',
    confirmPassword: '',
    showPassword: false,
    showConfirmPassword: false,
    invalidField: '',
    errorMsg: '',
  };
}

export function resetMachineReducer(state, action) {
  switch (action.type) {
    case 'SET_FIELD':
      return {
        ...state,
        [action.field]: action.value,
        invalidField: state.invalidField === action.field ? '' : state.invalidField,
      };

    case 'TOGGLE_SHOW_PASSWORD':
      return { ...state, showPassword: !state.showPassword };

    case 'TOGGLE_SHOW_CONFIRM':
      return { ...state, showConfirmPassword: !state.showConfirmPassword };

    case 'VALIDATION_ERROR':
      if (state.phase !== 'form') return state;
      return {
        ...state,
        invalidField: action.field || '',
        errorMsg: action.errorMsg || '',
      };

    case 'SUBMIT':
      if (state.phase !== 'form') return state;
      return {
        ...state,
        phase: 'submitting',
        errorMsg: '',
        invalidField: '',
      };

    case 'COMPLETE':
      return {
        ...state,
        phase: 'completed',
        password: '',
        confirmPassword: '',
        errorMsg: '',
        invalidField: '',
      };

    case 'EXPIRE':
      return {
        ...state,
        phase: 'expired',
        errorMsg: action.errorMsg || '',
      };

    case 'FAILED':
      return {
        ...state,
        phase: 'form',
        errorMsg: action.errorMsg || '',
      };

    default:
      return state;
  }
}

export function resolveVerifyViewPhase(hasToken, { isLoading, isSuccess } = {}) {
  if (!hasToken) return 'missing_token';
  if (isLoading) return 'verifying';
  if (isSuccess) return 'verified';
  return 'invalid_token';
}

export function createInitialVerifyResendState() {
  return {
    phase: 'idle',
    email: '',
    errorMsg: '',
    statusMsg: '',
  };
}

export function verifyResendReducer(state, action) {
  switch (action.type) {
    case 'SET_EMAIL':
      return {
        ...state,
        phase: state.phase === 'error' ? 'idle' : state.phase,
        email: action.value,
        errorMsg: '',
      };

    case 'VALIDATION_ERROR':
      return {
        ...state,
        phase: 'error',
        errorMsg: action.errorMsg || '',
        statusMsg: '',
      };

    case 'SUBMIT':
      if (state.phase === 'submitting') return state;
      return {
        ...state,
        phase: 'submitting',
        errorMsg: '',
        statusMsg: '',
      };

    case 'SENT':
      return {
        ...state,
        phase: 'sent',
        errorMsg: '',
        statusMsg: action.statusMsg || '',
      };

    case 'FAILED':
      return {
        ...state,
        phase: 'error',
        errorMsg: action.errorMsg || '',
        statusMsg: '',
      };

    default:
      return state;
  }
}
