import { ENABLE_LEGACY_GAME_INTRO } from '../featureFlags.js';

export const KEYBOARD_GUIDE = [
  {
    heading: 'Movement',
    commands: [
      { id: 'left', label: 'Move left', keys: ['A', '←'] },
      { id: 'right', label: 'Move right', keys: ['D', '→'] },
      { id: 'jump', label: 'Jump', keys: ['Space', 'W', '↑'] },
      { id: 'dash', label: 'Dash', keys: ['Shift', 'K'] },
    ],
  },
  {
    heading: 'Combat',
    commands: [
      { id: 'attack', label: 'Attack', keys: ['X', 'J'] },
      { id: 'throw', label: 'Throw shuriken', keys: ['C', 'L'], note: '5 per life' },
      { id: 'defend', label: 'Defend', keys: ['S', '↓'] },
    ],
  },
  {
    heading: 'Interaction',
    commands: [
      ...(ENABLE_LEGACY_GAME_INTRO ? [{ id: 'begin', label: 'Begin the Quest on the title screen', keys: ['Enter', 'Space'] }] : []),
      { id: 'continue', label: 'Continue after reading a codex', keys: ['Enter', 'Space'] },
    ],
  },
  {
    heading: 'Game management',
    commands: [
      { id: 'pause', label: 'Pause', keys: ['P'] },
      { id: 'escape', label: 'Close Controls, exit fullscreen, or pause inline gameplay', keys: ['Esc'] },
    ],
  },
];
