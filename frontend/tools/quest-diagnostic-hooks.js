import { dirname, relative, resolve } from 'node:path';

const hit = name => `__questCheckpoint('${name}')`;
const pair = (line, name, indent = '    ') => [line, `${indent}${hit(name + ':before')};\n${indent}${line.trimStart()}\n${indent}${hit(name + ':after')};`];
const actor = (name, who) => `__questCheckpoint('${name}', { actor: '${who}' })`;

const hooks = {
  'components/CinematicHome.jsx': [
    pair("    dispatch({ type: 'ENTER_GAME' });", 'game-entry'),
  ],
  'parallax/ParallaxExperience.jsx': [
    ['    const soundtrack = createBackgroundAudio', `    const traceRoot = root.current;\n    ${hit('cinematic-initialize')};\n    const soundtrack = createBackgroundAudio`],
    ['          soundtrack.setReady();', `          soundtrack.setReady();\n          ${hit('cinematic-ready')};`],
    ['          soundtrack.setChapter(chapter);', "          soundtrack.setChapter(chapter);\n          __questCheckpoint('cinematic-chapter', { chapter });"],
    ['      soundtrack.destroy();\n      engine.destroy();', "      __questCheckpoint('cinematic-release:before', { artwork: __questArtwork(traceRoot) });\n      soundtrack.destroy();\n      engine.destroy();\n      __questCheckpoint('cinematic-release:after', { artwork: __questArtwork(traceRoot) });"],
  ],
  'game/scenes/Level1.js': [
    pair('    this.createBossArena();', 'boss-initialize'),
    pair("    this.isGameActive = true;\n    this.physics.resume();\n    this.runTimer.startRun();\n    this.runTimer.resumeRun('objective_screen');\n    this.updateHud('Collect the career powerups.');", 'gameplay-start'),
    pair('    this.createZoneBackdrops();\n    this.createZoneSigns();\n    PLATFORM_LAYOUT.forEach(platform => this.createPlatform(platform));\n    this.platforms.refresh();\n    this.createDecor();', 'environments-build'),
    ['    this.refreshTimerHud();\n\n    if (!this.isGameActive', `    this.refreshTimerHud();\n    if (__questEnabled() && this.player && this.isGameActive) {\n      const playerX = this.player.getSprite().x;\n      const zone = LEVEL_ZONES.find(entry => playerX >= entry.startX && playerX < entry.endX)?.id;\n      if (zone && zone !== this.questTraceZone) {\n        __questCheckpoint('environment-enter:before', { from: this.questTraceZone, zone });\n        this.questTraceZone = zone;\n        __questCheckpoint('environment-enter:after', { zone });\n      }\n      if (this.isBossArenaReady && !this.isBossEncounterStarted && !this.isBossDefeated && playerX >= BOSS_ARENA.triggerX - 200 && !this.questTraceApproach) {\n        __questCheckpoint('boss-approach:before');\n        this.questTraceApproach = true;\n        __questCheckpoint('boss-approach:after');\n      }\n    }\n\n    if (!this.isGameActive`],
    ['    createGameAnimations(this);', '    this.questTraceZone = null;\n    this.questTraceApproach = false;\n    createGameAnimations(this);'],
    ['  onCollectibleCollected(collectible) {', "  onCollectibleCollected(collectible) {\n    if (!collectible.collected) __questCheckpoint('codex-collect:before', { id: collectible.powerup.id });"],
    ['    this.pauseForPowerupCard();', "    this.pauseForPowerupCard();\n    __questCheckpoint('codex-collect:after', { id: collectible.powerup.id });"],
    pair('    this.boss.startIntro({ immediate: mobileGameplayDevice });', 'boss-encounter-start'),
    ['    const didHit = this.boss.takeDamage(fromX);', `    if (this.boss.isActive() && this.time.now >= this.boss.nextDamageAt) ${hit('boss-damage:before')};\n    const didHit = this.boss.takeDamage(fromX);\n    if (didHit) ${hit('boss-damage:after')};`],
    ['    this.isBossDefeated = true;', `    ${hit('boss-defeat:before')};\n    this.isBossDefeated = true;`],
    ["    eventBridge.emit('quest:boss-defeated', {", `    ${hit('boss-defeat:after')};\n    eventBridge.emit('quest:boss-defeated', {`],
    ['    this.isPortalOpen = true;', `    ${hit('portal-activate:before')};\n    this.isPortalOpen = true;`],
    ["    eventBridge.emit('quest:portal-open');", `    ${hit('portal-activate:after')};\n    eventBridge.emit('quest:portal-open');`],
    ["    eventBridge.emit('quest:complete', {", `    ${hit('quest-complete')};\n    eventBridge.emit('quest:complete', {`],
  ],
  'game/entities/Player.js': [
    ['    this.isAttacking = true;', `    ${actor('player-attack:before', 'sword')};\n    this.isAttacking = true;`],
    ["    this.scene.time.delayedCall(330, () => {\n      this.isAttacking = false;\n      this.syncSword();\n    });", `    this.scene.time.delayedCall(330, () => {\n      this.isAttacking = false;\n      this.syncSword();\n    });\n    ${actor('player-attack:after', 'sword')};`],
    ['    this.isThrowing = true;', `    ${actor('player-attack:before', 'shuriken')};\n    this.isThrowing = true;`],
    ['      this.isThrowing = false;\n    });', `      this.isThrowing = false;\n    });\n    ${actor('player-attack:after', 'shuriken')};`],
    ['    const projectile = this.throwProjectiles.create(', `    ${actor('projectile-create:before', 'player')};\n    const projectile = this.throwProjectiles.create(`],
    ['    projectile.body.setVelocityY(0);', `    projectile.body.setVelocityY(0);\n    ${actor('projectile-create:after', 'player')};`],
  ],
  'game/entities/Enemy.js': [
    ['    const projectile = this.projectiles.create(', `    ${actor('projectile-create:before', 'enemy')};\n    const projectile = this.projectiles.create(`],
    ['    projectile.body.moves = true;', `    projectile.body.moves = true;\n    ${actor('projectile-create:after', 'enemy')};`],
  ],
  'game/entities/DemonSamuraiBoss.js': [
    ...[
      ['slash', '    this.addTimer(this.rageActive ? 660 : 740, () => this.returnToIdle());'],
      ['dash', '    this.addTimer(this.rageActive ? 610 : 680, () => this.returnToIdle());'],
      ['jumpSlam', '    playSfx(this.scene, SFX_KEYS.WALL_JUMP, { volume: 0.22, rate: 0.66, detune: -240 });'],
      ['rage', '    this.addTimer(900, () => this.returnToIdle());'],
      ['counter', '    this.addTimer(570, () => this.returnToIdle());'],
    ].flatMap(([state, end]) => [
      [`    this.state = '${state}';`, `    __questCheckpoint('boss-attack:before', { attack: '${state}' });\n    this.state = '${state}';`],
      [end, `${end}\n    __questCheckpoint('boss-attack:after', { attack: '${state}' });`],
    ]),
    pair('    this.attackHitbox.body.enable = true;\n    this.syncAttackHitbox(offsetX, offsetY);', 'boss-hitbox-activate'),
  ],
};

// Build both variants with the same diagnostic hooks, using the original source
// anchors so the baseline carries no gameplay, lifecycle, or rendering fixes.
export function questDiagnosticHooks() {
  let root;
  let enabled;
  return {
    name: 'quest-diagnostic-hooks',
    enforce: 'pre',
    configResolved(config) {
      root = config.root;
      enabled = config.command === 'build' && config.mode === 'quest-diagnostics';
    },
    transform(code, id) {
      if (!enabled) return;
      const file = relative(resolve(root, 'src'), id);
      if (!(file in hooks) && file !== 'components/GameContainer.jsx') return;
      code = code.split('\n').map(line => {
        if (line.startsWith('import ') || line.includes('stopDiagnostics = observeQuestGame')) return line;
        return line.replaceAll('QUEST_DIAGNOSTICS_BUILD', 'import.meta.env.DEV');
      }).join('\n');
      const replace = (needle, replacement) => {
        if (code.split(needle).length !== 2) this.error(`Expected one diagnostic hook anchor in ${file}: ${needle}`);
        code = code.replace(needle, replacement);
      };
      if (file === 'components/GameContainer.jsx') {
        // The baseline only observes native context events.
        if (!code.includes('stopDiagnostics = observeQuestGame(game, eventBridge)')) {
          replace('        gameInstanceRef.current = game;', `        gameInstanceRef.current = game;\n        game.events.once(Phaser.Core.Events.READY, () => {\n          if (disposed) return;\n          const stop = __questObserve(game, eventBridge);\n          if (stop) game.events.once('destroy', stop);\n        });`);
        }
        replace('        const game = new Phaser.Game(', `        ${hit('game-engine-create:before')};\n        const game = new Phaser.Game(`);
        replace('        gameInstanceRef.current = game;', `        gameInstanceRef.current = game;\n        ${hit('game-engine-create:after')};`);
      }
      for (const [anchor, replacement] of hooks[file] ?? []) replace(anchor, replacement);
      if (file === 'game/entities/DemonSamuraiBoss.js') {
        code = code.replace(/^( +)this\.sprite\.play\((ANIM_KEYS\.BOSS_\w+)(?:, (true))?\);$/gm,
          '$1__questBossAnimation(this.sprite, $2, $3);');
      }
      const module = relative(dirname(id), resolve(root, 'src/experience/questDiagnostics.js'));
      return {
        code: `import { artworkMetrics as __questArtwork, questCheckpoint as __questCheckpoint, questDiagnosticsEnabled as __questEnabled, observeQuestGame as __questObserve, traceBossAnimation as __questBossAnimation } from '${module.startsWith('.') ? module : './' + module}';\n${code}`,
        map: null,
      };
    },
  };
}
