export const initialExperience = {
  owner: 'cinematic', requested: false, ready: false, phase: 'title',
  paused: false, foreground: true, gameVisible: true, finale: false,
  replay: false, error: false, departed: false,
};

export function experienceReducer(state, event) {
  switch (event.type) {
    case 'ENTER_GAME': return { ...state, owner: 'game', requested: true, gameVisible: true };
    case 'REPLAY': return { ...state, owner: 'cinematic', replay: true, finale: false };
    case 'VIEW_INTRO': return state.owner === 'cinematic' ? state : { ...state, owner: 'cinematic' };
    case 'GAME_VISIBILITY': return { ...state, gameVisible: event.visible, owner: event.visible && state.ready ? 'game' : state.owner };
    case 'GAME_READY': return { ...state, ready: true, error: false };
    case 'GAME_PHASE': return { ...state, phase: event.phase, paused: event.paused };
    case 'FINALE': return { ...state, finale: true };
    case 'FOREGROUND': return { ...state, foreground: event.visible };
    case 'FAILURE': return { ...state, error: true, ready: false };
    case 'RETRY': return { ...state, error: false, ready: false, owner: 'game' };
    case 'DEPART': return { ...state, departed: true };
    default: return state;
  }
}

export function experienceState(state) {
  if (state.departed) return 'route-departure';
  if (state.owner === 'cinematic') return state.finale ? 'cinematic-finale' : state.replay ? 'cinematic-replay' : 'cinematic-active';
  if (state.error) return 'failure';
  if (!state.ready) return 'game-loading';
  if (!state.foreground || !state.gameVisible || state.paused) return 'game-paused';
  return ['playing', 'portal'].includes(state.phase) ? 'game-active' : 'game-ready';
}
