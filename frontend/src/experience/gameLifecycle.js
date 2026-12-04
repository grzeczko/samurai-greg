export function destroyGame(game, audioContext) {
  game.sound?.stopAll();
  // A Game destroy emits scene DESTROY, not scene SHUTDOWN. Stop scenes first
  // so existing scene-owned bridge, window-input and audio cleanup runs too.
  game.scene.getScenes(false).forEach(scene => game.scene.stop(scene.scene.key));
  game.destroy(true);
  if (game.loop.started) game.loop.tick();
  // Phaser intentionally leaves caller-supplied contexts open; this host owns it.
  if (audioContext && audioContext.state !== 'closed') audioContext.close().catch(() => {});
}

export function resetGameInput(game, resetControls) {
  game.scene.getScenes(false).forEach(scene => {
    scene.input?.keyboard?.resetKeys();
    scene.player?.releaseInput();
  });
  resetControls();
}

// Phaser is deliberately not imported here. Use only its public Game/TimeStep,
// scene, sound, keyboard and input APIs; the host owns focus and visibility.
export function createGameLifecycle(game, { captureKeys, resetControls, audioContext, onAudioBlocked = () => {} }) {
  let active = false, focused = false, manualPause = false, codexOpen = false, controlsOpen = false;
  let victory = false, victoryRevealed = false;
  let rendererAvailable = !game.renderer?.contextLost;
  let running = null, stepping = null, destroyed = false;
  let pausedSounds = [], contextWasRunning = false;
  const scenes = () => game.scene.getScenes(false);
  const context = game.sound.context;
  const hasCodexAudio = () => active && codexOpen && rendererAvailable;
  const discardSoundEffects = () => {
    game.sound.getAll().forEach(sound => {
      if (!sound.pendingRemove && sound.loop === false) game.sound.remove(sound);
    });
  };
  const guardContext = () => {
    if (destroyed || running !== false || !context) return;
    // Keep reward cues audible during reading and suspend them when the game loses ownership.
    if (!hasCodexAudio() && context.state === 'running') context.suspend().catch(() => {});
    if (hasCodexAudio() && contextWasRunning && context.state === 'suspended') {
      context.resume().catch(onAudioBlocked);
    }
  };
  context?.addEventListener('statechange', guardContext);
  function keyboard() {
    if (destroyed) return;
    const enabled = active && focused && !manualPause && !controlsOpen && !victory && rendererAvailable;
    if (!game.input?.keyboard) return;
    game.input.keyboard.enabled = enabled;
    if (enabled) game.input.keyboard.addCapture(captureKeys);
    else {
      game.input.keyboard.removeCapture(captureKeys);
      resetGameInput(game, resetControls);
    }
  }
  function sync() {
    if (destroyed) return;
    const shouldRun = active && !manualPause && rendererAvailable;
    keyboard();
    const shouldStep = shouldRun && !controlsOpen && !victoryRevealed;
    game.input.enabled = shouldStep && !victory;

    // Guide reading and the victory overlay suspend frame work separately from audio.
    if (stepping !== shouldStep) {
      stepping = shouldStep;
      if (shouldStep) {
        game.resume();
        game.loop.wake();
      } else {
        game.pause();
        game.loop.sleep();
      }
    }
    if (running === shouldRun) {
      if (!shouldRun && !victory && !hasCodexAudio()) discardSoundEffects();
      guardContext();
      return;
    }
    running = shouldRun;
    if (!shouldRun) {
      scenes().forEach(scene => scene.runTimer?.pauseRun('experience-inactive'));
      if (!victory && !hasCodexAudio()) discardSoundEffects();
      // A one-shot may finish while the simulation is asleep. Resuming its
      // buffer after repeated pauses can leave Web Audio waiting for an end
      // event that never arrives. Only looping tracks need to keep their place.
      pausedSounds = game.sound.getAll().filter(sound => sound.isPlaying && sound.loop);
      pausedSounds.forEach(sound => sound.pause());
      contextWasRunning = context?.state === 'running';
      guardContext();
    } else {
      scenes().forEach(scene => scene.runTimer?.resumeRun('experience-inactive'));
      if ((contextWasRunning || pausedSounds.length) && context?.state === 'suspended') context.resume().catch(onAudioBlocked);
      pausedSounds.forEach(sound => { if (sound.isPaused) sound.resume(); });
      pausedSounds = [];
    }
  }
  return {
    setActive(value) { active = value; sync(); },
    setFocused(value) { focused = value; keyboard(); },
    setControlsOpen(value) { controlsOpen = value; sync(); },
    setVictory(visible, revealed = false) {
      victory = visible;
      victoryRevealed = visible && revealed;
      sync();
    },
    setRendererAvailable(value) { rendererAvailable = value; sync(); },
    setManualPause(value, { withCodexAudio = false } = {}) {
      manualPause = value;
      codexOpen = withCodexAudio;
      sync();
    },
    sync,
    destroy() {
      if (destroyed) return;
      active = false; sync(); destroyed = true; resetControls();
      context?.removeEventListener('statechange', guardContext);
      // A public tick drains deferred destruction even for an asleep/hidden game.
      destroyGame(game, audioContext);
    },
  };
}
