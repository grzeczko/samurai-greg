import { questCheckpoint, questDiagnosticsEnabled } from './questDiagnostics.js';

export const GATE_PROBE_BUILD = import.meta.env.MODE === 'quest-diagnostics';

const variants = new Set(['full', 'quiet-effects', 'no-victory-audio', 'minimal']);

export function gateProbeConfig() {
  if (!GATE_PROBE_BUILD || !questDiagnosticsEnabled()) return null;
  const query = new URLSearchParams(location.search);
  const variant = query.get('gateVariant') || 'full';
  const checkpoint = query.get('gateProbe');
  return {
    variant: variants.has(variant) ? variant : 'full',
    checkpoint: ['final-hit', 'before-gate'].includes(checkpoint) ? checkpoint : null,
  };
}

export function gateProbeIsUnranked() {
  const config = gateProbeConfig();
  return !!config && (!!config.checkpoint || config.variant !== 'full');
}

export function queueGateProbeReveal(reveal) {
  questCheckpoint('gate-probe:waiting-for-reveal');
  window.dispatchEvent(new CustomEvent('quest-gate-probe-reveal', { detail: reveal }));
}

export function traceGateProgress(scene) {
  const game = scene.game;
  const world = scene.physics.world;
  const camera = scene.cameras.main;
  const openingFrame = game.loop.frame;
  const firstStep = () => questCheckpoint('gate:first-next-game-step');
  const firstPostUpdate = () => questCheckpoint('gate:first-post-update');
  const firstRender = renderer => questCheckpoint('gate:first-post-render', { contextLost: renderer?.contextLost ?? false });
  const nextPhysics = () => {
    if (game.loop.frame <= openingFrame) return;
    world.off('worldstep', nextPhysics);
    questCheckpoint('gate:first-next-physics-step');
  };
  const visibleRender = renderer => {
    if (renderer?.contextLost || !camera.worldView.contains(scene.portal.x, scene.portal.y)
      || !camera.renderList.includes(scene.portal)) return;
    game.events.off('postrender', visibleRender);
    questCheckpoint('gate:first-visible-render');
  };
  game.events.once('step', firstStep);
  scene.events.once('postupdate', firstPostUpdate);
  world.on('worldstep', nextPhysics);
  game.events.once('postrender', firstRender);
  game.events.on('postrender', visibleRender);
  scene.events.once('shutdown', () => {
    game.events.off('step', firstStep);
    scene.events.off('postupdate', firstPostUpdate);
    world.off('worldstep', nextPhysics);
    game.events.off('postrender', firstRender);
    game.events.off('postrender', visibleRender);
  });
}
