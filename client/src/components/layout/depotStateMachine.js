/**
 * Explicit finite-state reducer synchronizing the 3D WebGL depot canvas with the accessible overlay card.
 */

export function createInitialDepotState() {
  return {
    renderer: 'booting',
    cardPhase: 'idle',
    selectedId: null,
    openId: null,
    cardBox: null,
    pillHidden: false,
  };
}

export function depotStateReducer(state, action) {
  switch (action.type) {
    case 'WEBGL_READY':
      return { ...state, renderer: 'webgl' };

    case 'WEBGL_UNAVAILABLE':
      return {
        ...state,
        renderer: 'fallback',
        cardBox: null,
      };

    case 'WEBGL_CONTEXT_LOST': {
      const preservedId = state.openId || state.selectedId;
      const wasClosing = state.cardPhase === 'closing';
      return {
        ...state,
        renderer: 'fallback',
        cardBox: null,
        selectedId: wasClosing ? null : preservedId,
        openId: wasClosing ? null : preservedId,
        cardPhase: !wasClosing && preservedId ? 'open' : 'idle',
      };
    }

    case 'SELECT_START':
      return {
        ...state,
        cardPhase: 'animating_open',
        selectedId: action.id,
        cardBox: state.openId === action.id ? state.cardBox : null,
      };

    case 'SELECT_COMPLETE':
      return {
        ...state,
        cardPhase: 'open',
        selectedId: action.id,
        openId: action.id,
      };

    case 'SELECT_FALLBACK':
      if (state.openId === action.id) {
        return {
          ...state,
          cardPhase: 'idle',
          selectedId: null,
          openId: null,
          cardBox: null,
          pillHidden: false,
        };
      }
      return {
        ...state,
        cardPhase: 'open',
        selectedId: action.id,
        openId: action.id,
        cardBox: null,
      };

    case 'CARD_LAYOUT':
      if (!action.box) {
        return {
          ...state,
          cardBox: null,
          cardPhase: state.cardPhase === 'open' ? 'animating_open' : state.cardPhase,
        };
      }
      return {
        ...state,
        cardBox: action.box,
        cardPhase: state.cardPhase === 'closing' ? 'closing' : 'open',
      };

    case 'CLOSE_START':
      if (action.hasScene) {
        return {
          ...state,
          cardPhase: 'closing',
          selectedId: null,
          pillHidden: false,
        };
      }
      return {
        ...state,
        cardPhase: 'idle',
        selectedId: null,
        openId: null,
        cardBox: null,
        pillHidden: false,
      };

    case 'CLOSE_COMPLETE':
      return {
        ...state,
        cardPhase: 'idle',
        selectedId: null,
        openId: null,
        cardBox: null,
        pillHidden: false,
      };

    case 'SET_PILL_HIDDEN':
      return {
        ...state,
        pillHidden: Boolean(action.hidden),
      };

    default:
      return state;
  }
}
