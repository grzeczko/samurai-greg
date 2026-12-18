import { LEVEL_POWERUP_IDS } from '../../data/levelPowerups.js';
import Phaser from 'phaser';
import { Player } from '../entities/Player.js';
import { Collectible } from '../entities/Collectible.js';
import { Enemy } from '../entities/Enemy.js';
import { DemonSamuraiBoss } from '../entities/DemonSamuraiBoss.js';
import { COLORS, PLAYER, WORLD } from '../utils/constants.js';
import { eventBridge } from '../events.js';
import { resumePowerups } from '../../data/resumePowerups.js';
import { gameControls } from '../input/controlsState.js';
import {
  SFX_KEYS,
  TEXTURE_KEYS,
  createBackgroundTile,
  createGameAnimations,
  playSfx,
  preloadGameAssets,
} from '../assets.js';
import { createSectionSign } from '../ui/worldVisuals.js';
import { audioPreference } from '../../experience/audioPreference.js';
import { audioManager } from '../audio/AudioManager.js';
import { RunTimer } from '../timing/RunTimer.js';
import { GATE_PROBE_BUILD, gateProbeConfig, queueGateProbeReveal, traceGateProgress } from '../../experience/gateProbe.js';
import { QUEST_DIAGNOSTICS_BUILD, QUEST_DIAGNOSTICS_BUILD as GATE_TRACE_BUILD, questCheckpoint, questDiagnosticsEnabled } from '../../experience/questDiagnostics.js';

const TILE_SIZE = 32;
const WALL_FACE_VISUAL_EXTENSION = 4;
const WALL_JUMP_MARGIN = 2;
const WALL_JUMP_FACE_TOLERANCE = 4;
const LEVEL_ZONES = [
  {
    id: 'education',
    label: 'Education Foundation',
    startX: 0,
    endX: 720,
    color: 0x8b5cf6,
    signX: 280,
    signY: WORLD.HEIGHT - 116,
  },
  {
    id: 'skills',
    label: 'Core Technologies',
    startX: 720,
    endX: 1440,
    color: 0x06b6d4,
    signX: 1368,
    signY: WORLD.HEIGHT - 372,
  },
  {
    id: 'experience',
    label: 'Professional Experience',
    startX: 1440,
    endX: 2240,
    color: 0xec4899,
    signX: 1840,
    signY: WORLD.HEIGHT - 168,
  },
  {
    id: 'earlier',
    label: 'Earlier Experience',
    startX: 2240,
    endX: 2880,
    color: 0x10b981,
    signX: 2600,
    signY: WORLD.HEIGHT - 296,
  },
  {
    id: 'achievements',
    label: 'Achievements / Portal',
    startX: 2880,
    endX: WORLD.WIDTH,
    color: 0xf59e0b,
    signX: 2864,
    signY: WORLD.HEIGHT - 168,
  },
];

const PLATFORM_LAYOUT = [
  { x: WORLD.WIDTH / 2, y: WORLD.HEIGHT - 16, width: WORLD.WIDTH, height: 32 },
  { x: 240, y: WORLD.HEIGHT - 100, width: 224, height: 32 },
  { x: 512, y: WORLD.HEIGHT - 176, width: 192, height: 32 },
  { x: 768, y: WORLD.HEIGHT - 88, width: 192, height: 32 },
  { x: 1000, y: WORLD.HEIGHT - 136, width: 64, height: 240, wallJump: true },
  { x: 1184, y: WORLD.HEIGHT - 176, width: 64, height: 304, wallJump: true },
  { x: 1000, y: WORLD.HEIGHT - 368, width: 64, height: 176, wallJump: true },
  { x: 1184, y: WORLD.HEIGHT - 404, width: 64, height: 192, wallJump: true },
  { x: 1368, y: WORLD.HEIGHT - 356, width: 224, height: 32 },
  { x: 1616, y: WORLD.HEIGHT - 260, width: 192, height: 32 },
  { x: 1840, y: WORLD.HEIGHT - 152, width: 224, height: 32 },
  { x: 2080, y: WORLD.HEIGHT - 88, width: 192, height: 32 },
  { x: 2296, y: WORLD.HEIGHT - 168, width: 64, height: 192, wallJump: true },
  { x: 2448, y: WORLD.HEIGHT - 216, width: 64, height: 256, wallJump: true },
  { x: 2600, y: WORLD.HEIGHT - 280, width: 224, height: 32 },
  { x: 2864, y: WORLD.HEIGHT - 152, width: 224, height: 32 },
  { x: 3072, y: WORLD.HEIGHT - 88, width: 192, height: 32 },
  { x: 3432, y: WORLD.HEIGHT - 172, width: 176, height: 32 },
  { x: 3656, y: WORLD.HEIGHT - 236, width: 192, height: 32 },
];

const POWERUP_LAYOUT = {
  // ZONE 1: EDUCATION (2 powerups)
  ccsu: { x: 240, y: WORLD.HEIGHT - 134 },
  'general-assembly': { x: 512, y: WORLD.HEIGHT - 204 },

  // ZONE 2: SKILLS (5 powerups)
  'skills-cloud': { x: 768, y: WORLD.HEIGHT - 104 },
  'skills-frontend': { x: 1368, y: WORLD.HEIGHT - 384 },
  'skills-backend': { x: 1092, y: WORLD.HEIGHT - 236 },
  'skills-mobile-apps': { x: 1354, y: WORLD.HEIGHT - 104 },
  'skills-security': { x: 1840, y: WORLD.HEIGHT - 184 },

  // ZONE 3: PROFESSIONAL EXPERIENCE (3 powerups)
  deloitte: { x: 2080, y: WORLD.HEIGHT - 104 },
  'music-battle-x': { x: 2600, y: WORLD.HEIGHT - 268 },
  msg: { x: 2864, y: WORLD.HEIGHT - 184 },

  // ZONE 4: EARLIER EXPERIENCE (7 powerups)
  'west-elm': { x: 2220, y: WORLD.HEIGHT - 44 },
  'ddb-health': { x: 2360, y: WORLD.HEIGHT - 44 },
  'high-5-games': { x: 2520, y: WORLD.HEIGHT - 308 },
  gucci: { x: 2680, y: WORLD.HEIGHT - 308 },
  nickelodeon: { x: 2820, y: WORLD.HEIGHT - 184 },
  'conde-nast': { x: 3008, y: WORLD.HEIGHT - 104 },
  'earlier-consulting': { x: 3136, y: WORLD.HEIGHT - 104 },

  // ZONE 5: ACHIEVEMENTS (1 powerup)
  'selected-achievements': { x: 2800, y: WORLD.HEIGHT - 184 },
};

const DECOR_LAYOUT = [
  { key: TEXTURE_KEYS.AUTUMN_TREES, frame: 2, x: 1310, y: WORLD.HEIGHT - 32, scale: 1.1, depth: 29 },
  { key: TEXTURE_KEYS.AUTUMN_TREES, frame: 2, x: 1490, y: WORLD.HEIGHT - 32, scale: 1.0, depth: 29, flipX: true },
];

const ENEMY_LAYOUT = [
  { x: 820, y: WORLD.HEIGHT - 190, leftBound: 700, rightBound: 930, speed: 78, phase: 0 },
  { x: 2140, y: WORLD.HEIGHT - 260, leftBound: 1980, rightBound: 2220, speed: 90, phase: 680 },
];

const BOSS_ARENA = {
  triggerX: 3272,
  gateX: 3260,
  checkpointX: 3312,
  checkpointY: WORLD.HEIGHT - 96,
  bossX: 3628,
  bossY: WORLD.HEIGHT - 91,
  leftBound: 3328,
  rightBound: 3772,
  signX: 3444,
  signY: WORLD.HEIGHT - 33,
  portalX: WORLD.WIDTH - 122,
  portalY: WORLD.HEIGHT - 74,
};

const MOBILE_GAME_HEIGHT = 600;
const MOBILE_GAME_MIN_WIDTH = 800;
const MOBILE_GAME_MAX_WIDTH = 1500;

export class Level1 extends Phaser.Scene {
  constructor() {
    super({ key: 'Level1' });
    this.player = null;
    this.enemies = [];
    this.boss = null;
    this.bossTrigger = null;
    this.bossGate = null;
    this.bossGateLabel = null;
    this.bossDarkness = null;
    this.bossIntroTitle = null;
    this.bossIntroSubtitle = null;
    this.bossHealthContainer = null;
    this.bossHealthFill = null;
    this.bossHealthText = null;
    this.portal = null;
    this.portalCore = null;
    this.portalLabel = null;
    this.platforms = null;
    this.wallJumpSurfaces = [];
    this.collectibles = [];
    this.levelPowerups = [];
    this.score = 0;
    this.lives = 3;
    this.isGameActive = false;
    this.isPortalOpen = false;
    this.isQuestComplete = false;
    this.isPlayerInvulnerable = false;
    this.isPlayerDying = false;
    this.isBossArenaReady = false;
    this.isBossEncounterStarted = false;
    this.isBossIntroPlaying = false;
    this.isBossDefeated = false;
    this.isBossResetting = false;
    this.isManualPaused = false;
    this.pendingGameMusicRetry = false;
    this.audioUnlockRequest = null;
    this.runTimer = new RunTimer();
    this.completionTimeMs = null;
    this.deathCount = 0;
    this.codexesCollected = 0;
    this.currentCheckpoint = {
      id: 'start',
      x: PLAYER.START_X,
      y: WORLD.HEIGHT - PLAYER.START_Y_OFFSET,
    };
    this.scoreText = null;
    this.livesText = null;
    this.throwsText = null;
    this.timerText = null;
    this.statusText = null;
    this.gameMusic = null;
    this.gameSoundButton = null;
    this.gameSoundButtonLabel = null;
    this.gameAudioPanel = null;
    this.gameMusicSlider = null;
    this.gameSfxSlider = null;
    this.gameSoundInlineLabel = null;
    this.gameAudioPanelBounds = null;
    this.handleGamePanelOutsideClick = null;
    this.lastExternalHoverSoundAt = 0;
    this.pendingGameMusicRetry = false;
    this.handleGameUnlockRetry = null;
    this.handleGameUnlockRetryKey = null;
    this.handleGameNativeUnlockRetry = null;
    this.handlePauseToggleKey = null;
    this.audioUnlockRequest = null;
    this.shouldAutoStart = false;
  }

  init(data = {}) {
    this.shouldAutoStart = data.autoStart === true;
  }

  preload() {
    preloadGameAssets(this);
  }

  create() {
    createGameAnimations(this);
    if (GATE_PROBE_BUILD) this.gateProbe = gateProbeConfig();
    if (GATE_TRACE_BUILD && questDiagnosticsEnabled()) {
      this.gateCounts = { defeatCalls: 0, defeats: 0, portalCalls: 0, portals: 0, overlaps: 0, completions: 0 };
    }
    if (QUEST_DIAGNOSTICS_BUILD) {
      this.diagnosticsEnabled = questDiagnosticsEnabled();
      this.diagnosticZone = null;
      this.diagnosticApproachingBoss = false;
      this.diagnosticBossState = null;
    }
    this.score = 0;
    this.lives = 3;
    this.isGameActive = false;
    this.isPortalOpen = false;
    this.isQuestComplete = false;
    this.isPlayerInvulnerable = false;
    this.isPlayerDying = false;
    this.isBossArenaReady = false;
    this.isBossEncounterStarted = false;
    this.isBossIntroPlaying = false;
    this.isBossDefeated = false;
    this.isBossResetting = false;
    this.isManualPaused = false;
    this.runTimer.reset();
    this.completionTimeMs = null;
    this.deathCount = 0;
    this.codexesCollected = 0;
    this.currentCheckpoint = {
      id: 'start',
      x: PLAYER.START_X,
      y: WORLD.HEIGHT - PLAYER.START_Y_OFFSET,
    };
    this.collectibles = [];
    this.enemies = [];
    this.boss = null;
    this.wallJumpSurfaces = [];
    this.levelPowerups = LEVEL_POWERUP_IDS
      .map(id => resumePowerups.find(powerup => powerup.id === id))
      .filter(Boolean);

    this.configureMobileGameplaySize();
    this.physics.world.setBounds(0, 0, WORLD.WIDTH, WORLD.HEIGHT);

    this.createBackground();
    this.platforms = this.physics.add.staticGroup();
    this.createZoneBackdrops();
    this.createZoneSigns();
    PLATFORM_LAYOUT.forEach(platform => this.createPlatform(platform));
    this.platforms.refresh();
    this.createDecor();

    this.collectibles = this.levelPowerups.map((powerup) => {
      const position = POWERUP_LAYOUT[powerup.id];

      return new Collectible(this, position.x, position.y, powerup.id);
    });

    this.player = new Player(this, PLAYER.START_X, WORLD.HEIGHT - PLAYER.START_Y_OFFSET);
    this.enemies = ENEMY_LAYOUT.map(enemy => new Enemy(this, enemy.x, enemy.y, enemy));
    this.createBossArena();

    this.createHud();
    this.setupEvents();
    this.setupCollisions();
    this.physics.pause();

    this.cameras.main.setBounds(0, 0, WORLD.WIDTH, WORLD.HEIGHT);
    this.cameras.main.startFollow(this.player.getSprite());
    this.cameras.main.setLerp(0.1, 0);

    if (this.shouldAutoStart) {
      this.startGame();
    }

    if (QUEST_DIAGNOSTICS_BUILD) questCheckpoint('level-initialized');
    eventBridge.emit('game:ready');
  }

  update() {
    this.refreshTimerHud();

    if (!this.isGameActive || this.isQuestComplete) {
      return;
    }

    this.player?.update();
    this.enemies.forEach(enemy => enemy.update(this.player.getSprite()));
    this.boss?.update(this.player.getSprite());

    if (QUEST_DIAGNOSTICS_BUILD && this.diagnosticsEnabled) this.recordGameplayLocation();

    if (this.player.getSprite().y > WORLD.HEIGHT + 100) {
      if (this.currentCheckpoint.id === 'bossArena' && this.isBossEncounterStarted && !this.isBossDefeated) {
        this.handleBossPlayerDefeat();
        return;
      }

      this.resetPlayer('Careful down there.');
    }
  }

  recordGameplayLocation() {
    const x = this.player.getSprite().x;
    const zone = LEVEL_ZONES.find(zone => x >= zone.startX && x < zone.endX)?.id;
    if (zone && zone !== this.diagnosticZone) {
      this.diagnosticZone = zone;
      questCheckpoint('environment', { zone });
    }
    const approachingBoss = this.isBossArenaReady && !this.isBossEncounterStarted
      && !this.isBossDefeated && x >= BOSS_ARENA.triggerX - 200;
    if (approachingBoss && !this.diagnosticApproachingBoss) questCheckpoint('boss-approach');
    this.diagnosticApproachingBoss = approachingBoss;
    if (this.boss.isActive() && this.boss.state !== this.diagnosticBossState) {
      this.diagnosticBossState = this.boss.state;
      questCheckpoint('boss-state', { state: this.boss.state });
    }
  }

  configureMobileGameplaySize() {
    if (typeof window === 'undefined') {
      return;
    }

    const maxTouchPoints = navigator.maxTouchPoints ?? 0;
    const primaryCoarse = window.matchMedia('(pointer: coarse)').matches;
    const anyCoarse = window.matchMedia('(any-pointer: coarse)').matches;
    const touchCapable = maxTouchPoints > 0 || primaryCoarse || anyCoarse;

    if (!touchCapable) {
      return;
    }

    const viewport = window.visualViewport;
    const width = Math.round(viewport?.width ?? window.innerWidth);
    const height = Math.round(viewport?.height ?? window.innerHeight);

    if (width < height || width <= 0 || height <= 0) {
      return;
    }

    const nextWidth = Phaser.Math.Clamp(
      Math.round(MOBILE_GAME_HEIGHT * (width / height)),
      MOBILE_GAME_MIN_WIDTH,
      MOBILE_GAME_MAX_WIDTH,
    );

    if (Math.abs(this.scale.width - nextWidth) <= 1 && this.scale.height === MOBILE_GAME_HEIGHT) {
      return;
    }

    this.scale.setGameSize(nextWidth, MOBILE_GAME_HEIGHT);
  }

  isMobileGameplayDevice() {
    if (typeof window === 'undefined') {
      return false;
    }

    const maxTouchPoints = navigator.maxTouchPoints ?? 0;
    const primaryCoarse = window.matchMedia('(pointer: coarse)').matches;
    const anyCoarse = window.matchMedia('(any-pointer: coarse)').matches;
    const noHover = window.matchMedia('(hover: none)').matches;
    const touchCapable = maxTouchPoints > 0 || primaryCoarse || anyCoarse;
    const viewport = window.visualViewport;
    const width = Math.round(viewport?.width ?? window.innerWidth);
    const height = Math.round(viewport?.height ?? window.innerHeight);
    const shortestSide = Math.min(width, height);
    const longestSide = Math.max(width, height);
    const phoneViewport = shortestSide <= 760 && longestSide <= 980;
    const tabletViewport = shortestSide <= 1024 && longestSide <= 1366;
    const likelyTablet = touchCapable && tabletViewport && (primaryCoarse || anyCoarse || noHover || maxTouchPoints > 1);

    return touchCapable && (phoneViewport || likelyTablet);
  }

  setupEvents() {
    eventBridge.on('game:start', this.startGame, this);
    eventBridge.on('powerup:continue', this.resumeGameplay, this);
    eventBridge.on('codex:open', this.handleCodexOpen, this);
    eventBridge.on('codex:hover', this.handleCodexHover, this);
    eventBridge.on('codex:confirm', this.handleCodexConfirm, this);
    eventBridge.on('ui:menu-hover', this.handleExternalMenuHover, this);
    eventBridge.on('ui:menu-confirm', this.handleExternalMenuConfirm, this);
    eventBridge.on('ui:press-start', this.handleExternalPressStart, this);
    eventBridge.on('game:pause-request', this.toggleManualPause, this);
    eventBridge.on('game:pause-resume', this.resumeFromManualPause, this);
    eventBridge.on('game:pause-restart-checkpoint', this.restartFromCheckpointPause, this);
    this.installPauseInputHandlers();
    this.installGameUnlockRetryHandlers();
    // A device can start rendering after the gesture request timed out.
    const onAudioRunning = () => {
      if (this.pendingGameMusicRetry && this.sound.context.state === 'running') {
        this.requestGameAudioUnlockAndStart({ force: true });
      }
    };
    this.sound.context?.addEventListener('statechange', onAudioRunning);
    const unsubscribeAudio = audioPreference.subscribe((enabled, gesture) => {
      this.refreshGameSoundHud();
      if (!enabled) {
        this.audioUnlockRequest = null;
        this.pendingGameMusicRetry = false;
        this.startGameMusic();
      } else {
        this.requestGameAudioUnlockAndStart({ force: gesture });
      }
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.sound.context?.removeEventListener('statechange', onAudioRunning);
      unsubscribeAudio();
      if (this.isManualPaused) {
        eventBridge.emit('game:pause-change', { paused: false });
      }

      eventBridge.off('game:start', this.startGame, this);
      eventBridge.off('powerup:continue', this.resumeGameplay, this);
      eventBridge.off('codex:open', this.handleCodexOpen, this);
      eventBridge.off('codex:hover', this.handleCodexHover, this);
      eventBridge.off('codex:confirm', this.handleCodexConfirm, this);
      eventBridge.off('ui:menu-hover', this.handleExternalMenuHover, this);
      eventBridge.off('ui:menu-confirm', this.handleExternalMenuConfirm, this);
      eventBridge.off('ui:press-start', this.handleExternalPressStart, this);
      eventBridge.off('game:pause-request', this.toggleManualPause, this);
      eventBridge.off('game:pause-resume', this.resumeFromManualPause, this);
      eventBridge.off('game:pause-restart-checkpoint', this.restartFromCheckpointPause, this);
      this.cleanupPauseInputHandlers();
      this.cleanupLevelAudio();
    });
  }

  setupCollisions() {
    this.physics.add.collider(this.player.getSprite(), this.platforms);
    this.physics.add.collider(this.player.getSprite(), this.bossGate);
    this.physics.add.collider(this.player.getThrowProjectiles(), this.platforms, (projectile) => {
      this.player.destroyThrowProjectile(projectile);
    });

    this.enemies.forEach((enemy) => {
      this.physics.add.collider(enemy.getDaggers(), this.platforms, (projectile) => {
        enemy.destroyProjectile(projectile);
      });
      this.physics.add.overlap(
        this.player.getSprite(),
        enemy.getSprite(),
        () => this.onPlayerHitEnemy(enemy),
        null,
        this
      );
      this.physics.add.overlap(
        this.player.getSwordHitbox(),
        enemy.getSprite(),
        () => this.onSwordHitEnemy(enemy),
        null,
        this
      );
      this.physics.add.overlap(
        this.player.getThrowProjectiles(),
        enemy.getSprite(),
        // Phaser passes the standalone sprite first, then the group child.
        (_enemySprite, projectile) => this.onThrowHitEnemy(enemy, projectile),
        null,
        this
      );
      this.physics.add.overlap(
        this.player.getSprite(),
        enemy.getDaggers(),
        (_playerSprite, projectile) => this.onPlayerHitProjectile(enemy, projectile),
        null,
        this
      );
    });

    this.collectibles.forEach(collectible => {
      this.physics.add.overlap(
        this.player.getSprite(),
        collectible.getSprite(),
        () => this.onCollectibleCollected(collectible),
        null,
        this
      );
    });

    if (this.boss) {
      this.physics.add.collider(this.boss.getSprite(), this.platforms);
      this.physics.add.overlap(
        this.player.getSprite(),
        this.bossTrigger,
        this.onBossArenaEntered,
        null,
        this
      );
      this.physics.add.overlap(
        this.player.getSwordHitbox(),
        this.boss.getSprite(),
        this.onSwordHitBoss,
        null,
        this
      );
      this.physics.add.overlap(
        this.player.getThrowProjectiles(),
        this.boss.getSprite(),
        (_bossSprite, projectile) => this.onThrowHitBoss(projectile),
        null,
        this
      );
      this.physics.add.overlap(
        this.player.getSprite(),
        this.boss.getAttackHitbox(),
        this.onPlayerHitBossAttack,
        null,
        this
      );
    }
  }

  createBackground() {
    this.add.rectangle(WORLD.WIDTH / 2, WORLD.HEIGHT / 2, WORLD.WIDTH, WORLD.HEIGHT, COLORS.BACKGROUND).setDepth(0);

    createBackgroundTile(this, WORLD.WIDTH / 2, WORLD.HEIGHT / 2, WORLD.WIDTH, WORLD.HEIGHT, TEXTURE_KEYS.AUTUMN_BG_FAR)
      .setTileScale(3.35, 3.35)
      .setAlpha(0.58)
      .setDepth(1);
    createBackgroundTile(this, WORLD.WIDTH / 2, WORLD.HEIGHT / 2, WORLD.WIDTH, WORLD.HEIGHT, TEXTURE_KEYS.AUTUMN_BG_MID)
      .setTileScale(3.35, 3.35)
      .setAlpha(0.34)
      .setDepth(2);
    createBackgroundTile(this, WORLD.WIDTH / 2, WORLD.HEIGHT / 2, WORLD.WIDTH, WORLD.HEIGHT, TEXTURE_KEYS.AUTUMN_BG_NEAR)
      .setTileScale(3.35, 3.35)
      .setAlpha(0.38)
      .setDepth(3);
  }

  onCollectibleCollected(collectible) {
    // Arcade can still evaluate other overlaps in the physics step that paused it.
    if (!this.isGameActive || !collectible.collect()) {
      return;
    }

    this.score += 100;
    this.codexesCollected += 1;
    if (QUEST_DIAGNOSTICS_BUILD && this.diagnosticsEnabled) this.recordGameplayLocation();
    playSfx(this, SFX_KEYS.PICKUP, { volume: 0.34 });
    eventBridge.emit('collectible:collected', collectible.powerup, this.codexesCollected);
    this.collectibles = this.collectibles.filter(c => c !== collectible);
    this.updateHud('Powerup collected!');

    if (this.collectibles.length === 0) {
      this.unlockBossArena();
    }

    this.pauseForPowerupCard();
  }

  createPlatform({ x, y, width, height, wallJump = false }) {
    const platform = this.add.rectangle(x, y, width, height, 0x000000, 0).setVisible(false);

    this.platforms.add(platform);
    platform.body.updateFromGameObject();
    this.paintTerrain(x, y, width, height, wallJump);

    if (wallJump) {
      this.wallJumpSurfaces.push({ x, y, width, height });
    }

    return platform;
  }

  paintTerrain(x, y, width, height, extendFaces = false) {
    const cols = Math.max(1, Math.round(width / TILE_SIZE));
    const rows = Math.max(1, Math.round(height / TILE_SIZE));
    const left = x - (cols * TILE_SIZE) / 2;
    const top = y - (rows * TILE_SIZE) / 2;

    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        this.add.image(
          left + (col * TILE_SIZE) + (TILE_SIZE / 2),
          top + (row * TILE_SIZE) + (TILE_SIZE / 2),
          TEXTURE_KEYS.AUTUMN_TILES,
          this.getTerrainFrame(row, col, rows, cols)
        ).setDepth(9);
      }
    }

    if (extendFaces) {
      this.paintWallFaceExtensions(left, top, rows, cols);
    }
  }

  paintWallFaceExtensions(left, top, rows, cols) {
    for (let row = 0; row < rows; row += 1) {
      const centerY = top + (row * TILE_SIZE) + (TILE_SIZE / 2);

      this.add.image(
        left + (TILE_SIZE / 2) - WALL_FACE_VISUAL_EXTENSION,
        centerY,
        TEXTURE_KEYS.AUTUMN_TILES,
        this.getTerrainFrame(row, 0, rows, cols)
      ).setDepth(10);

      this.add.image(
        left + ((cols - 1) * TILE_SIZE) + (TILE_SIZE / 2) + WALL_FACE_VISUAL_EXTENSION,
        centerY,
        TEXTURE_KEYS.AUTUMN_TILES,
        this.getTerrainFrame(row, cols - 1, rows, cols)
      ).setDepth(10);
    }
  }

  getTerrainFrame(row, col, rows, cols) {
    const isLeft = col === 0;
    const isRight = col === cols - 1;

    // The Autumn tileset is a 32px grid. Frame 0 is transparent, so left
    // edges start at frame 1 to keep terrain art aligned with collision.
    if (row === 0 || rows === 1) {
      if (cols === 1) return 2;
      if (isLeft) return 1;
      if (isRight) return 3;

      return 2;
    }

    if (row === rows - 1) {
      if (cols === 1) return 28;
      if (isLeft) return 27;
      if (isRight) return 29;

      return 28;
    }

    if (cols === 1) return 15;
    if (isLeft) return 14;
    if (isRight) return 16;

    return 15;
  }

  createZoneBackdrops() {
    LEVEL_ZONES.forEach((zone) => {
      this.add.rectangle(
        zone.startX + ((zone.endX - zone.startX) / 2),
        WORLD.HEIGHT / 2,
        zone.endX - zone.startX,
        WORLD.HEIGHT,
        zone.color,
        0.07
      ).setDepth(4);

      if (zone.startX > 0) {
        this.add.rectangle(zone.startX, WORLD.HEIGHT / 2, 2, WORLD.HEIGHT - 80, 0xffffff, 0.12).setDepth(5);
      }
    });
  }

  getWallJumpSideForPlayer(playerSprite) {
    const body = playerSprite?.body;

    if (!body) {
      return 0;
    }

    const playerLeft = body.x;
    const playerRight = body.x + body.width;
    const playerTop = body.y;
    const playerBottom = body.y + body.height;

    for (const wall of this.wallJumpSurfaces) {
      const wallLeft = wall.x - (wall.width / 2);
      const wallRight = wall.x + (wall.width / 2);
      const wallTop = wall.y - (wall.height / 2);
      const wallBottom = wall.y + (wall.height / 2);
      const overlapsVertically = playerBottom > wallTop - 24 && playerTop < wallBottom + 24;

      if (!overlapsVertically) {
        continue;
      }

      const nearLeftFace = playerRight >= wallLeft - WALL_JUMP_MARGIN
        && playerRight <= wallLeft + WALL_JUMP_FACE_TOLERANCE;
      const nearRightFace = playerLeft <= wallRight + WALL_JUMP_MARGIN
        && playerLeft >= wallRight - WALL_JUMP_FACE_TOLERANCE;

      if (nearLeftFace) {
        return 1;
      }

      if (nearRightFace) {
        return -1;
      }
    }

    return 0;
  }

  createZoneSigns() {
    LEVEL_ZONES.forEach((zone) => {
      this.createZoneSign(zone.signX, zone.signY ?? WORLD.HEIGHT - 220, zone.label, zone.color);
    });
  }

  createDecor() {
    DECOR_LAYOUT.forEach(({ key, frame, x, y, scale = 1, depth = 8, flipX = false }) => {
      this.add.image(x, y, key, frame)
        .setOrigin(0.5, 1)
        .setScale(scale)
        .setFlipX(flipX)
        .setDepth(depth)
        .setAlpha(0.96);
    });
  }

  createBossArena() {
    const arenaStart = BOSS_ARENA.gateX;
    const arenaWidth = WORLD.WIDTH - arenaStart;

    this.add.rectangle(
      arenaStart + (arenaWidth / 2),
      WORLD.HEIGHT / 2,
      arenaWidth,
      WORLD.HEIGHT,
      0x09040a,
      0.18
    ).setDepth(4.5);

    this.createZoneSign(BOSS_ARENA.signX, BOSS_ARENA.signY, 'Gatekeeper of the Golden Resume', 0xef4444);

    this.bossTrigger = this.add.zone(BOSS_ARENA.triggerX, WORLD.HEIGHT / 2, 42, WORLD.HEIGHT);
    this.physics.add.existing(this.bossTrigger, true);

    this.bossGate = this.add.rectangle(
      BOSS_ARENA.gateX,
      WORLD.HEIGHT - 168,
      28,
      304,
      0x12070a,
      0
    )
      .setStrokeStyle(2, 0xf97316, 0)
      .setDepth(28);
    this.physics.add.existing(this.bossGate, true);
    this.bossGate.body.enable = false;

    this.bossGateLabel = this.add.text(BOSS_ARENA.gateX, WORLD.HEIGHT - 338, 'SEALED', {
      fontFamily: 'Georgia, Times New Roman, serif',
      fontSize: '14px',
      fontStyle: 'bold',
      color: '#fecaca',
      stroke: '#1f0508',
      strokeThickness: 4,
    })
      .setOrigin(0.5)
      .setDepth(29)
      .setAlpha(0);

    if (GATE_TRACE_BUILD) questCheckpoint('gate:prepare:before', { kind: 'geometry and text' });
    this.portal = this.add.circle(BOSS_ARENA.portalX, BOSS_ARENA.portalY, 42, 0xfacc15, 0.08).setDepth(13);
    this.portalCore = this.add.circle(BOSS_ARENA.portalX, BOSS_ARENA.portalY, 18, 0xfef3c7, 0.12).setDepth(14);
    this.portalLabel = this.add.text(BOSS_ARENA.portalX, BOSS_ARENA.portalY - 62, 'GOLDEN RESUME', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '14px',
      fontStyle: 'bold',
      color: '#fff7ad',
      stroke: '#3f2602',
      strokeThickness: 4,
    }).setOrigin(0.5).setDepth(32).setAlpha(0);

    if (GATE_TRACE_BUILD) questCheckpoint('gate:prepare:after', {
      kind: 'two arcs and one pre-created text object', texture: this.portalLabel.texture.key,
    });

    this.boss = new DemonSamuraiBoss(this, BOSS_ARENA.bossX, BOSS_ARENA.bossY, {
      leftBound: BOSS_ARENA.leftBound,
      rightBound: BOSS_ARENA.rightBound,
    });
  }

  createZoneSign(x, y, label, color) {
    try {
      return createSectionSign(this, x, y, label, color);
    } catch (error) {
      console.error('Failed to create custom zone sign:', error);

      const signWidth = Phaser.Math.Clamp((label.length * 9) + 44, 190, 280);
      const fontSize = label.length > 22 ? '15px' : '17px';
      const rodHeight = 44;
      const signHeight = 44;
      const rodBottomY = y - 2;
      const rodCenterY = rodBottomY - (rodHeight / 2);
      const signCenterY = rodCenterY - (rodHeight / 2) - 8 - (signHeight / 2);

      this.add.rectangle(x, rodCenterY, 8, rodHeight, 0x111827, 0.9).setDepth(14);
      this.add.rectangle(x, signCenterY, signWidth, signHeight, 0x111827, 0.92)
        .setStrokeStyle(2, color, 0.85)
        .setDepth(15);

      return this.add.text(x, signCenterY, label, {
        fontFamily: 'Arial, sans-serif',
        fontSize,
        fontStyle: 'bold',
        color: '#ffffff',
      }).setOrigin(0.5).setDepth(16);
    }
  }

  startGame() {
    if (this.runTimer.isStarted || this.isQuestComplete) {
      return;
    }

    this.isGameActive = true;
    this.physics.resume();
    this.runTimer.startRun();
    this.runTimer.resumeRun('objective_screen');
    const timer = this.runTimer;
    eventBridge.emit('game:started', () => timer.getElapsedMs());
    this.updateHud('Collect the career powerups.');
    if (this.pendingGameMusicRetry) this.requestGameAudioUnlockAndStart();
    if (GATE_PROBE_BUILD && this.gateProbe?.checkpoint && this.currentCheckpoint.id === 'start') {
      this.isBossArenaReady = true;
      this.player.resetToPosition(BOSS_ARENA.checkpointX, BOSS_ARENA.checkpointY);
      this.onBossArenaEntered();
    }
  }

  pauseForPowerupCard() {
    if (this.isQuestComplete) {
      return;
    }

    this.hideGameAudioPanel(true);
    this.runTimer.pauseRun('codex_open');
    this.isGameActive = false;
    this.player.getSprite().body.setVelocity(0, 0);
    this.player.getSwordHitbox().body.enable = false;
    this.enemies.forEach(enemy => enemy.clearDaggers());
    this.physics.pause();
  }

  resumeGameplay() {
    if (this.isQuestComplete || this.isManualPaused) {
      return;
    }

    this.hideGameAudioPanel(true);
    this.isGameActive = true;
    this.enemies.forEach(enemy => enemy.resumePatrol());
    this.physics.resume();
    this.runTimer.resumeRun('codex_open');
    this.updateHud(
      this.isPortalOpen
        ? 'Find the final portal.'
        : this.isBossArenaReady
          ? 'Reach the final gate.'
        : 'Keep collecting powerups.'
    );
  }

  installPauseInputHandlers() {
    this.handlePauseToggleKey = (event) => {
      event?.preventDefault?.();
      this.toggleManualPause();
    };

    this.input.keyboard?.on('keydown-P', this.handlePauseToggleKey, this);
    this.input.keyboard?.on('keydown-ESC', this.handlePauseToggleKey, this);
  }

  cleanupPauseInputHandlers() {
    if (!this.handlePauseToggleKey) {
      return;
    }

    this.input.keyboard?.off('keydown-P', this.handlePauseToggleKey, this);
    this.input.keyboard?.off('keydown-ESC', this.handlePauseToggleKey, this);
    this.handlePauseToggleKey = null;
  }

  canOpenManualPause() {
    return this.isGameActive
      && !this.isQuestComplete
      && !this.isBossIntroPlaying
      && !this.isBossDefeated
      && !this.isBossResetting
      && !this.isPlayerDying;
  }

  toggleManualPause() {
    if (this.isManualPaused) {
      this.resumeFromManualPause();
      return;
    }

    this.openManualPause();
  }

  openManualPause() {
    if (!this.canOpenManualPause()) {
      return;
    }

    this.hideGameAudioPanel(true);
    this.isManualPaused = true;
    this.isGameActive = false;
    this.player.getSprite().body.setVelocity(0, 0);
    this.player.getSwordHitbox().body.enable = false;
    this.enemies.forEach(enemy => enemy.clearDaggers());
    this.physics.pause();
    this.runTimer.pauseRun('pause_menu');
    this.updateHud('Quest paused.');
    eventBridge.emit('game:pause-change', { paused: true });
  }

  resumeFromManualPause() {
    if (!this.isManualPaused || this.isQuestComplete) {
      return;
    }

    this.isManualPaused = false;
    this.isGameActive = true;
    this.enemies.forEach(enemy => enemy.resumePatrol());
    this.physics.resume();
    this.runTimer.resumeRun('pause_menu');
    this.updateHud(
      this.isPortalOpen
        ? 'Find the final portal.'
        : this.isBossArenaReady
          ? 'Reach the final gate.'
          : 'Keep collecting powerups.'
    );
    eventBridge.emit('game:pause-change', { paused: false });
  }

  restartFromCheckpointPause() {
    if (!this.isManualPaused || this.isQuestComplete) {
      return;
    }

    this.hideGameAudioPanel(true);
    this.isManualPaused = false;
    eventBridge.emit('game:pause-change', { paused: false });

    this.lives = 3;
    this.isPlayerDying = false;
    this.isPlayerInvulnerable = false;
    this.enemies.forEach(enemy => enemy.clearDaggers());
    this.player.getSwordHitbox().body.enable = false;
    this.player.getSprite().body.setVelocity(0, 0);
    this.resetPlayer('Checkpoint restored.');

    if (this.currentCheckpoint.id === 'bossArena' && this.isBossEncounterStarted && !this.isBossDefeated) {
      this.runTimer.pauseRun('boss_intro');
      this.runTimer.resumeRun('pause_menu');
      this.beginBossAttempt({ retry: true });
      return;
    }

    this.isGameActive = true;
    this.physics.resume();
    this.runTimer.resumeRun('pause_menu');
    this.flashPlayer();
  }

  handleCodexOpen({ rarity = 'default' } = {}) {
    audioManager.playSfx(this, SFX_KEYS.PICKUP, {
      volume: 0.045,
      rate: 0.82,
      detune: -220,
    }, {
      category: 'ui',
      minInterval: 140,
    });

    audioManager.playSfx(this, SFX_KEYS.MENU_CONFIRM, {
      volume: 0.055,
      rate: 0.88,
      detune: -120,
    }, {
      category: 'ui',
      minInterval: 140,
    });

    const rarityAccent = {
      uncommon: { key: SFX_KEYS.PICKUP, volume: 0.032, rate: 0.88, detune: -170 },
      rare: { key: SFX_KEYS.FIREBALL_CAST, volume: 0.035, rate: 1.02, detune: 60 },
      epic: { key: SFX_KEYS.PORTAL, volume: 0.042, rate: 0.78, detune: -210 },
      legendary: { key: SFX_KEYS.PORTAL, volume: 0.06, rate: 0.7, detune: -300 },
    }[rarity];

    if (!rarityAccent) {
      return;
    }

    audioManager.playSfx(this, rarityAccent.key, rarityAccent, {
      category: 'ui',
      minInterval: 180,
    });
  }

  handleCodexHover() {
    audioManager.playSfx(this, SFX_KEYS.MENU_HOVER, {
      volume: 0.045,
      rate: 1.05,
      detune: 20,
    }, {
      category: 'ui',
      minInterval: 90,
    });
  }

  handleCodexConfirm({ rarity = 'default', action = 'continue' } = {}) {
    audioManager.playSfx(this, SFX_KEYS.MENU_CONFIRM, {
      volume: action === 'continue' ? 0.13 : 0.11,
      rate: action === 'continue' ? 0.96 : 1,
    }, {
      category: 'ui',
      minInterval: 120,
    });

    if (rarity === 'epic' || rarity === 'legendary') {
      audioManager.playSfx(this, SFX_KEYS.PORTAL, {
        volume: rarity === 'legendary' ? 0.05 : 0.035,
        rate: rarity === 'legendary' ? 0.74 : 0.82,
        detune: rarity === 'legendary' ? -260 : -160,
      }, {
        category: 'ui',
        minInterval: 160,
      });
    }
  }

  createHud() {
    const textStyle = {
      fontFamily: 'Arial, sans-serif',
      fontSize: '20px',
      fontStyle: 'bold',
      color: '#ffffff',
      stroke: '#0f172a',
      strokeThickness: 4,
    };

    this.scoreText = this.add.text(18, 16, '', textStyle).setScrollFactor(0).setDepth(1000);
    this.livesText = this.add.text(18, 44, '', textStyle).setScrollFactor(0).setDepth(1000);
    this.throwsText = this.add.text(18, 72, '', {
      ...textStyle,
      fontSize: '18px',
      color: '#fde68a',
    }).setScrollFactor(0).setDepth(1000);
    this.timerText = this.add.text(this.scale.width - 96, 16, '00:00.00', {
      ...textStyle,
      fontSize: '16px',
      color: '#f3d38b',
      align: 'right',
    }).setOrigin(1, 0).setScrollFactor(0).setDepth(1000);
    this.statusText = this.add.text(this.scale.width / 2, 22, '', {
      ...textStyle,
      fontSize: '18px',
      color: '#facc15',
    }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(1000);

    this.createSoundToggleHud();
    this.createBossHud();
    this.startGameMusic();

    this.updateHud('Collect the career powerups.');
  }

  createSoundToggleHud() {
    const layout = this.getGameAudioPanelLayout();
    const x = this.scale.width - 54;
    const y = 50;
    const panelX = layout.isModal ? 0 : Phaser.Math.Clamp(x - layout.width, 8, this.scale.width - layout.width - 8);
    const panelY = layout.isModal ? 0 : y + 70;
    const buttonGlow = this.add.circle(x, y, 27, 0xf59e0b, 0.08)
      .setScrollFactor(0)
      .setDepth(1001);
    const button = this.add.circle(x, y, 21, 0x090b11, 0.84)
      .setStrokeStyle(1, 0xf3d38b, 0.48)
      .setScrollFactor(0)
      .setDepth(1002)
      .setInteractive({ useHandCursor: true });
    const label = this.add.text(x, y - 0.5, 'AUD', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '10px',
      fontStyle: 'bold',
      color: '#f7d6dc',
      letterSpacing: 0.8,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(1003);

    button.on('pointerover', () => {
      button.setFillStyle(0x151b25, 0.96);
      buttonGlow.setFillStyle(0xf59e0b, 0.14);
      playSfx(this, SFX_KEYS.MENU_HOVER, { volume: 0.06 });
    });

    button.on('pointerout', () => {
      button.setFillStyle(0x090b11, 0.84);
      buttonGlow.setFillStyle(0xf59e0b, 0.08);
    });

    button.on('pointerdown', (pointer) => {
      pointer.event?.preventDefault?.();
      pointer.event?.stopPropagation?.();
      this.toggleGameAudioPanel();
    });

    this.gameSoundButtonGlow = buttonGlow;
    this.gameSoundButton = button;
    this.gameSoundButtonLabel = label;
    this.gameAudioPanel = this.createGameAudioPanel(panelX, panelY);
    this.gameAudioPanelBounds = new Phaser.Geom.Rectangle(
      panelX,
      layout.isModal ? panelY : panelY - 6,
      layout.width,
      layout.isModal ? layout.height : layout.height + 6,
    );
    this.gameAudioPanel.setVisible(false).setAlpha(0).setScale(0.94);
    this.installGamePanelOutsideClickHandler();
    this.refreshGameSoundHud();
  }

  getGameAudioPanelLayout() {
    const maxTouchPoints = navigator.maxTouchPoints ?? 0;
    const primaryCoarse = window.matchMedia('(pointer: coarse)').matches;
    const anyCoarse = window.matchMedia('(any-pointer: coarse)').matches;
    const noHover = window.matchMedia('(hover: none)').matches;
    const touchCapable = maxTouchPoints > 0 || primaryCoarse || anyCoarse;
    const shortestSide = Math.min(this.scale.width, this.scale.height);
    const longestSide = Math.max(this.scale.width, this.scale.height);
    const phoneViewport = shortestSide <= 760 && longestSide <= 980;
    const tabletViewport = shortestSide <= 1024 && longestSide <= 1366;
    const likelyTablet = touchCapable && tabletViewport && (primaryCoarse || anyCoarse || noHover || maxTouchPoints > 1);
    const useLargeTouchLayout = touchCapable && (phoneViewport || likelyTablet);

    if (useLargeTouchLayout) {
      const uiScale = this.getGameAudioUiScale();
      const ui = (value) => Math.round(value * uiScale);
      const modalWidth = Math.max(260, this.scale.width - 24);
      const modalHeight = Math.max(220, this.scale.height - 24);

      return {
        isModal: true,
        width: this.scale.width,
        height: this.scale.height,
        innerWidth: modalWidth,
        innerHeight: modalHeight,
        panelX: (this.scale.width - modalWidth) / 2,
        panelY: (this.scale.height - modalHeight) / 2,
        headerPadX: ui(22),
        statusInset: ui(78),
        closeInset: ui(32),
        titleY: ui(25),
        titleFontSize: `${ui(26)}px`,
        statusFontSize: `${ui(16)}px`,
        toggleWidth: modalWidth - ui(56),
        toggleHeight: ui(68),
        toggleY: ui(78),
        toggleFontSize: `${ui(20)}px`,
        labelFontSize: `${ui(16)}px`,
        sliderWidth: modalWidth - ui(168),
        sliderStartX: ui(112),
        musicY: ui(140),
        sfxY: ui(218),
        closeRadius: ui(24),
        closeY: ui(25),
      };
    }

    return {
      isModal: false,
      width: 208,
      height: 126,
      innerWidth: 192,
      innerHeight: 110,
      panelX: 0,
      panelY: 0,
      titleFontSize: '13px',
      statusFontSize: '10px',
      toggleWidth: 168,
      toggleHeight: 28,
      toggleFontSize: '11px',
      labelFontSize: '10px',
      sliderWidth: 92,
      sliderStartX: 90,
      musicY: 74,
      sfxY: 98,
      closeRadius: 10,
      closeY: 16,
    };
  }

  getGameAudioUiScale() {
    if (typeof window === 'undefined') {
      return 1;
    }

    const viewportWidth = window.visualViewport?.width ?? window.innerWidth ?? this.scale.width;

    if (!viewportWidth) {
      return 1;
    }

    return Phaser.Math.Clamp(this.scale.width / viewportWidth, 1, 1.85);
  }

  setGameAudioPanelInputEnabled(enabled) {
    const interactiveTargets = [
      this.gameAudioPanelBackdrop,
      this.gameAudioPanelCloseButton,
      this.gameSoundInlineToggle,
      this.gameMusicSlider?.track,
      this.gameMusicSlider?.knob,
      this.gameSfxSlider?.track,
      this.gameSfxSlider?.knob,
    ].filter(Boolean);

    interactiveTargets.forEach((target) => {
      if (target.input) {
        target.input.enabled = enabled;
      }
    });
  }

  createBossHud() {
    const centerX = this.scale.width / 2;

    this.bossDarkness = this.add.rectangle(
      centerX,
      this.scale.height / 2,
      this.scale.width,
      this.scale.height,
      0x030107,
      0
    )
      .setScrollFactor(0)
      .setDepth(890)
      .setVisible(false);

    this.bossIntroTitle = this.add.text(centerX, this.scale.height * 0.28, 'DEMON SAMURAI', {
      fontFamily: 'Georgia, Times New Roman, serif',
      fontSize: '44px',
      fontStyle: 'bold',
      color: '#fff7ed',
      stroke: '#31080b',
      strokeThickness: 8,
      align: 'center',
    })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(1006)
      .setAlpha(0)
      .setVisible(false);

    this.bossIntroSubtitle = this.add.text(centerX, (this.scale.height * 0.28) + 52, 'THE GATEKEEPER', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '16px',
      fontStyle: 'bold',
      color: '#facc15',
      stroke: '#111827',
      strokeThickness: 5,
      letterSpacing: 2,
    })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(1006)
      .setAlpha(0)
      .setVisible(false);

    this.bossHealthContainer = this.add.container(centerX, 82)
      .setScrollFactor(0)
      .setDepth(1004)
      .setVisible(false)
      .setAlpha(0);

    const barWidth = 420;
    const barHeight = 16;
    const bg = this.add.rectangle(0, 0, barWidth, barHeight, 0x18070a, 0.92)
      .setStrokeStyle(2, 0xf59e0b, 0.72);
    this.bossHealthFill = this.add.rectangle(-(barWidth / 2) + 2, 0, barWidth - 4, barHeight - 4, 0xdc2626, 0.95)
      .setOrigin(0, 0.5);
    this.bossHealthText = this.add.text(0, -28, 'DEMON SAMURAI', {
      fontFamily: 'Georgia, Times New Roman, serif',
      fontSize: '15px',
      fontStyle: 'bold',
      color: '#fee2e2',
      stroke: '#111827',
      strokeThickness: 4,
    }).setOrigin(0.5);

    this.bossHealthContainer.add([bg, this.bossHealthFill, this.bossHealthText]);
  }

  createGameAudioPanel(x, y) {
    const layout = this.getGameAudioPanelLayout();
    const panel = this.add.container(x, y).setDepth(1005).setScrollFactor(0);
    const shellX = layout.panelX;
    const shellY = layout.panelY;
    const shellWidth = layout.isModal ? layout.innerWidth : layout.width;
    const shellHeight = layout.isModal ? layout.innerHeight : layout.height;
    const shellCenterX = shellX + (shellWidth * 0.5);
    const shellCenterY = shellY + (shellHeight * 0.5);

    if (layout.isModal) {
      const backdrop = this.add.rectangle(0, 0, layout.width, layout.height, 0x020307, 0.88)
        .setOrigin(0, 0)
        .setScrollFactor(0);
      panel.add(backdrop);
      this.gameAudioPanelBackdrop = backdrop;
    }

    const shell = this.add.rectangle(shellX, shellY, shellWidth, shellHeight, 0x0b0a0f, 0.94)
      .setOrigin(0, 0)
      .setStrokeStyle(1, 0xf3d38b, 0.34)
      .setScrollFactor(0);
    const inner = this.add.rectangle(
      shellCenterX,
      shellCenterY,
      layout.isModal ? layout.innerWidth - 20 : layout.innerWidth,
      layout.isModal ? layout.innerHeight - 22 : layout.innerHeight,
      0x121117,
      0.72,
    )
      .setStrokeStyle(1, 0xfff0c8, 0.06)
      .setScrollFactor(0);
    const glow = this.add.rectangle(
      layout.isModal ? shellCenterX : 104,
      layout.isModal ? shellY + 18 : 18,
      layout.isModal ? Math.min(240, layout.innerWidth - 76) : 132,
      18,
      0xf59e0b,
      0.06,
    )
      .setScrollFactor(0);
    const title = this.add.text(
      layout.isModal ? shellX + (layout.headerPadX ?? 18) : 18,
      layout.isModal ? shellY + (layout.titleY ?? 16) : 16,
      'Audio',
      {
      fontFamily: 'Georgia, Times New Roman, serif',
      fontSize: layout.titleFontSize,
      fontStyle: 'bold',
      color: '#f5ddb0',
      letterSpacing: 0.8,
      }
    ).setOrigin(0, 0.5).setScrollFactor(0);
    const statusText = this.add.text(
      layout.isModal ? shellX + layout.innerWidth - (layout.statusInset ?? 58) : 190,
      layout.isModal ? shellY + (layout.titleY ?? 16) : 16,
      'Muted',
      {
      fontFamily: 'Arial, sans-serif',
      fontSize: layout.statusFontSize,
      fontStyle: 'bold',
      color: '#d6b98f',
      }
    ).setOrigin(1, 0.5).setScrollFactor(0);

    let closeButton = null;
    let closeLabel = null;

    if (layout.isModal) {
      const closeX = shellX + layout.innerWidth - (layout.closeInset ?? 26);
      closeButton = this.add.circle(closeX, shellY + layout.closeY, layout.closeRadius, 0x17161d, 0.96)
        .setStrokeStyle(1, 0xf3d38b, 0.34)
        .setInteractive({ useHandCursor: true })
        .setScrollFactor(0);
      closeLabel = this.add.text(closeX, shellY + layout.closeY - 0.5, 'X', {
        fontFamily: 'Arial, sans-serif',
        fontSize: layout.labelFontSize,
        fontStyle: 'bold',
        color: '#f7e4b1',
      }).setOrigin(0.5).setScrollFactor(0);
    }

    const soundToggle = this.add.rectangle(layout.isModal ? shellCenterX : 104, layout.isModal ? shellY + (layout.toggleY ?? 66) : 43, layout.toggleWidth, layout.toggleHeight, 0x17161d, 0.96)
      .setStrokeStyle(1, 0xf3d38b, 0.38)
      .setInteractive({ useHandCursor: true })
      .setScrollFactor(0);
    const soundToggleLabel = this.add.text(layout.isModal ? shellCenterX : 104, layout.isModal ? shellY + (layout.toggleY ?? 66) : 43, 'AUDIO OFF', {
      fontFamily: 'Arial, sans-serif',
      fontSize: layout.toggleFontSize,
      fontStyle: 'bold',
      color: '#f7d6dc',
      letterSpacing: 0.7,
    }).setOrigin(0.5).setScrollFactor(0);

    soundToggle.on('pointerover', () => {
      soundToggle.setFillStyle(0x201b19, 0.98);
      playSfx(this, SFX_KEYS.MENU_HOVER, { volume: 0.05 });
    });
    soundToggle.on('pointerout', () => soundToggle.setFillStyle(0x17161d, 0.96));
    soundToggle.on('pointerdown', (pointer) => {
      pointer.event?.preventDefault?.();
      pointer.event?.stopPropagation?.();
      this.toggleGameMusic();
    });

    if (closeButton) {
      closeButton.on('pointerdown', (pointer) => {
        pointer.event?.preventDefault?.();
        pointer.event?.stopPropagation?.();
        this.hideGameAudioPanel();
      });
    }

    const musicLabel = this.add.text(layout.isModal ? shellX + (layout.headerPadX ?? 18) : 18, layout.isModal ? shellY + layout.musicY : layout.musicY, 'MUSIC', {
      fontFamily: 'Arial, sans-serif',
      fontSize: layout.labelFontSize,
      fontStyle: 'bold',
      color: '#d7c2a0',
      letterSpacing: 0.8,
    }).setOrigin(0, 0.5).setScrollFactor(0);
    const sfxLabel = this.add.text(layout.isModal ? shellX + (layout.headerPadX ?? 18) : 18, layout.isModal ? shellY + layout.sfxY : layout.sfxY, 'SFX', {
      fontFamily: 'Arial, sans-serif',
      fontSize: layout.labelFontSize,
      fontStyle: 'bold',
      color: '#d7c2a0',
      letterSpacing: 0.8,
    }).setOrigin(0, 0.5).setScrollFactor(0);

    this.gameMusicSlider = this.createHudSlider(layout.isModal ? shellX + layout.sliderStartX : layout.sliderStartX, layout.isModal ? shellY + layout.musicY : layout.musicY, 'music', layout.sliderWidth);
    this.gameSfxSlider = this.createHudSlider(layout.isModal ? shellX + layout.sliderStartX : layout.sliderStartX, layout.isModal ? shellY + layout.sfxY : layout.sfxY, 'sfx', layout.sliderWidth);

    panel.add([
      shell,
      inner,
      glow,
      title,
      statusText,
      soundToggle,
      soundToggleLabel,
      musicLabel,
      sfxLabel,
      this.gameMusicSlider.container,
      this.gameSfxSlider.container,
    ]);

    if (closeButton && closeLabel) {
      panel.add([closeButton, closeLabel]);
    }

    this.gameSoundStatusText = statusText;
    this.gameSoundInlineLabel = soundToggleLabel;
    this.gameSoundInlineToggle = soundToggle;
    this.gameAudioPanelCloseButton = closeButton;
    this.setGameAudioPanelInputEnabled(false);

    return panel;
  }

  installGamePanelOutsideClickHandler() {
    if (this.getGameAudioPanelLayout().isModal) {
      return;
    }

    this.handleGamePanelOutsideClick = (pointer) => {
      if (!this.gameAudioPanel?.visible || !this.gameAudioPanelBounds) {
        return;
      }

      const pointerX = pointer.x;
      const pointerY = pointer.y;
      const overToggle = this.gameSoundButton?.getBounds()?.contains(pointerX, pointerY);
      const insidePanel = Phaser.Geom.Rectangle.Contains(this.gameAudioPanelBounds, pointerX, pointerY);

      if (!overToggle && !insidePanel) {
        this.hideGameAudioPanel();
      }
    };

    this.input.on('pointerdown', this.handleGamePanelOutsideClick, this);
  }

  hideGameAudioPanel(immediate = false) {
    if (!this.gameAudioPanel?.visible) {
      return;
    }

    this.setGameAudioPanelInputEnabled(false);
    this.tweens.killTweensOf(this.gameAudioPanel);

    if (immediate) {
      this.gameAudioPanel.setVisible(false);
      this.gameAudioPanel.setAlpha(0);
      this.gameAudioPanel.setScale(0.94);
      eventBridge.emit('game:audio-panel', { visible: false });
      return;
    }

    eventBridge.emit('game:audio-panel', { visible: false });
    this.tweens.add({
      targets: this.gameAudioPanel,
      alpha: 0,
      scaleX: 0.96,
      scaleY: 0.96,
      duration: 170,
      ease: 'Sine.out',
      onComplete: () => {
        this.gameAudioPanel?.setVisible(false);
        this.gameAudioPanel?.setAlpha(0);
      },
    });
  }

  createHudSlider(x, y, type, width = 92) {
    const settings = audioManager.getSettings();
    const value = type === 'music' ? settings.musicVolume : settings.sfxVolume;
    const touchOptimized = width > 120;
    const uiScale = touchOptimized ? this.getGameAudioUiScale() : 1;
    const ui = (nextValue) => Math.round(nextValue * uiScale);
    const trackGlowHeight = touchOptimized ? ui(40) : 10;
    const trackHeight = touchOptimized ? ui(14) : 3;
    const knobGlowRadius = touchOptimized ? ui(24) : 7;
    const knobRadius = touchOptimized ? ui(18) : 4.5;
    const hitAreaHeight = touchOptimized ? ui(76) : 14;
    let activePointerId = null;

    const container = this.add.container(x, y).setScrollFactor(0);
    const trackGlow = this.add.rectangle(width * 0.5, 0, width + 6, trackGlowHeight, 0xf59e0b, 0.04)
      .setScrollFactor(0);
    const trackHit = this.add.rectangle(width * 0.5, 0, width, hitAreaHeight, 0x000000, 0.001)
      .setInteractive({ useHandCursor: true })
      .setScrollFactor(0);
    const track = this.add.rectangle(0, 0, width, trackHeight, 0x332a22, 1).setOrigin(0, 0.5).setScrollFactor(0);
    const fill = this.add.rectangle(0, 0, width * value, trackHeight, 0xe9c27a, 1).setOrigin(0, 0.5).setScrollFactor(0);
    const knobGlow = this.add.circle(width * value, 0, knobGlowRadius, 0xf59e0b, 0.12).setScrollFactor(0);
    const knob = this.add.circle(width * value, 0, knobRadius, 0xfff2cf, 1)
      .setStrokeStyle(1, 0x6b4d1d, 0.95)
      .setInteractive({ draggable: true, useHandCursor: true })
      .setScrollFactor(0);

    const updateFromPointer = (pointer) => {
      const localX = Phaser.Math.Clamp(pointer.x - track.getWorldTransformMatrix().tx, 0, width);
      const next = localX / width;

      if (type === 'music') {
        audioManager.setMusicVolume(next);
      } else {
        audioManager.setSfxVolume(next);
      }

      fill.width = width * next;
      knob.x = width * next;
      knobGlow.x = width * next;
      this.refreshGameSoundHud();
      this.startGameMusic();
    };

    const clearActivePointer = (pointer) => {
      if (!pointer || activePointerId === pointer.id) {
        activePointerId = null;
      }
    };

    const handlePointerMove = (pointer) => {
      if (activePointerId !== pointer.id || !pointer.isDown) {
        return;
      }

      updateFromPointer(pointer);
    };

    knob.on('drag', (pointer) => updateFromPointer(pointer));
    knob.on('pointerover', () => knobGlow.setFillStyle(0xf59e0b, 0.18));
    knob.on('pointerout', () => knobGlow.setFillStyle(0xf59e0b, 0.12));
    knob.on('pointerdown', (pointer) => {
      activePointerId = pointer.id;
      updateFromPointer(pointer);
    });
    knob.on('pointerup', clearActivePointer);
    knob.on('pointercancel', clearActivePointer);
    trackHit.on('pointerdown', (pointer) => {
      activePointerId = pointer.id;
      updateFromPointer(pointer);
    });
    trackHit.on('pointermove', handlePointerMove);
    trackHit.on('pointerup', clearActivePointer);
    trackHit.on('pointerout', clearActivePointer);
    this.input.on('pointermove', handlePointerMove);
    this.input.on('pointerup', clearActivePointer);
    this.input.on('gameout', () => {
      activePointerId = null;
    });

    container.add([trackGlow, trackHit, track, fill, knobGlow, knob]);

    return { container, track: trackHit, fill, knob, knobGlow, width };
  }

  toggleGameAudioPanel() {
    if (!this.gameAudioPanel) {
      return;
    }

    const show = !this.gameAudioPanel.visible;

    if (show) {
      const settings = audioManager.getSettings();

      if (settings.musicEnabled && !settings.muted && this.pendingGameMusicRetry) {
        this.requestGameAudioUnlockAndStart();
      }
    }

    this.gameAudioPanel.setVisible(true);
    eventBridge.emit('game:audio-panel', { visible: show });
    this.setGameAudioPanelInputEnabled(show);
    this.tweens.killTweensOf(this.gameAudioPanel);
    this.tweens.add({
      targets: this.gameAudioPanel,
      alpha: show ? 1 : 0,
      scaleX: show ? 1 : 0.94,
      scaleY: show ? 1 : 0.94,
      duration: 160,
      ease: show ? 'Back.out(2.4)' : 'Sine.out',
      onComplete: () => {
        if (!show) {
          this.gameAudioPanel.setVisible(false);
        }
      },
    });
  }

  refreshGameSoundHud() {
    if (!this.gameSoundButton || !this.gameSoundButtonLabel) {
      return;
    }

    const settings = audioManager.getSettings();
    const audioOn = settings.musicEnabled && !settings.muted;

    this.gameSoundButtonLabel.setText(audioOn ? 'AUD' : 'MUTE');
    this.gameSoundButtonLabel.setColor(audioOn ? '#f7e4b1' : '#f7d6dc');
    this.gameSoundButton.setStrokeStyle(1, 0xf3d38b, audioOn ? 0.7 : 0.4);
    this.gameSoundButton.setFillStyle(audioOn ? 0x131712 : 0x090b11, audioOn ? 0.92 : 0.84);

    if (this.gameSoundButtonGlow) {
      this.gameSoundButtonGlow.setFillStyle(audioOn ? 0xf59e0b : 0x6b7280, audioOn ? 0.14 : 0.06);
    }

    if (this.gameSoundInlineLabel) {
      this.gameSoundInlineLabel.setText(audioOn ? 'AUDIO ON' : 'AUDIO OFF');
      this.gameSoundInlineLabel.setColor(audioOn ? '#f3e1b3' : '#f7d6dc');
    }

    if (this.gameSoundInlineToggle) {
      this.gameSoundInlineToggle.setStrokeStyle(1, 0xf3d38b, audioOn ? 0.52 : 0.34);
    }

    if (this.gameSoundStatusText) {
      this.gameSoundStatusText.setText(audioOn ? 'Live' : 'Muted');
      this.gameSoundStatusText.setColor(audioOn ? '#c7e4b0' : '#c9ad97');
    }

    if (this.gameMusicSlider) {
      this.gameMusicSlider.fill.width = this.gameMusicSlider.width * settings.musicVolume;
      this.gameMusicSlider.knob.x = this.gameMusicSlider.width * settings.musicVolume;
      this.gameMusicSlider.knobGlow.x = this.gameMusicSlider.width * settings.musicVolume;
    }

    if (this.gameSfxSlider) {
      this.gameSfxSlider.fill.width = this.gameSfxSlider.width * settings.sfxVolume;
      this.gameSfxSlider.knob.x = this.gameSfxSlider.width * settings.sfxVolume;
      this.gameSfxSlider.knobGlow.x = this.gameSfxSlider.width * settings.sfxVolume;
    }
  }

  handleExternalMenuHover() {
    if (!this.scene.isActive()) {
      return;
    }

    if (this.time.now - this.lastExternalHoverSoundAt <= 180) {
      return;
    }

    playSfx(this, SFX_KEYS.MENU_HOVER, { volume: 0.08 });
    this.lastExternalHoverSoundAt = this.time.now;
  }

  handleExternalMenuConfirm() {
    if (!this.scene.isActive()) {
      return;
    }

    playSfx(this, SFX_KEYS.MENU_CONFIRM, { volume: 0.14 });
  }

  handleExternalPressStart() {
    if (!this.scene.isActive()) {
      return;
    }

    if (audioManager.enableMusicFromUserGesture()) {
      this.requestGameAudioUnlockAndStart({ force: true });
      return;
    }

    this.refreshGameSoundHud();
  }

  startGameMusic() {
    if (this.isBossDefeated || this.isQuestComplete) return false;
    const musicKey = this.shouldUseBossMusic() ? SFX_KEYS.BOSS_BGM : SFX_KEYS.GAME_BGM;

    if (!this.sound || !this.cache.audio.exists(musicKey)) {
      return false;
    }

    if (audioPreference.get() === true && (!audioManager.isActive(this) || this.sound.locked ||
        ['suspended', 'interrupted'].includes(this.sound.context?.state))) {
      this.pendingGameMusicRetry = true;
      this.refreshGameSoundHud();
      return false;
    }

    this.gameMusic = audioManager.syncMusicTrack(this, 'level1', musicKey, 1, 420);
    this.pendingGameMusicRetry = false;
    this.refreshGameSoundHud();

    return true;
  }

  shouldUseBossMusic() {
    return this.isBossEncounterStarted && !this.isBossDefeated && !this.isQuestComplete;
  }

  toggleGameMusic() {
    const enabled = audioPreference.toggle();
    if (enabled) playSfx(this, SFX_KEYS.MENU_CONFIRM, { volume: 0.14 });
    eventBridge.emit('game:audio-toggle', enabled);
  }

  installGameUnlockRetryHandlers() {
    this.handleGameUnlockRetry = () => {
      if (this.pendingGameMusicRetry) {
        this.requestGameAudioUnlockAndStart();
      }
    };

    this.handleGameUnlockRetryKey = () => {
      if (this.pendingGameMusicRetry) {
        this.requestGameAudioUnlockAndStart();
      }
    };

    this.handleGameNativeUnlockRetry = () => {
      if (this.game.isPaused) return;
      const settings = audioManager.getSettings();
      const contextState = this.sound?.context?.state;
      const shouldRetry = settings.musicEnabled
        && !settings.muted
        && (
          this.pendingGameMusicRetry
          || this.sound?.locked
          || contextState === 'suspended'
          || contextState === 'interrupted'
        );

      if (shouldRetry) {
        this.requestGameAudioUnlockAndStart({ force: true });
      }
    };

    this.game.events.on(Phaser.Core.Events.RESUME, this.handleGameUnlockRetry, this);
    this.input.on('pointerdown', this.handleGameUnlockRetry, this);
    this.input.on('pointerup', this.handleGameUnlockRetry, this);
    this.input.keyboard?.on('keydown', this.handleGameUnlockRetryKey, this);
    window.addEventListener('touchend', this.handleGameNativeUnlockRetry, { passive: true });
    window.addEventListener('pointerup', this.handleGameNativeUnlockRetry, { passive: true });
    window.addEventListener('click', this.handleGameNativeUnlockRetry, { passive: true });
  }

  requestGameAudioUnlockAndStart({ force = false } = {}) {
    if (!this.sound || audioPreference.get() !== true || this.isBossDefeated || this.isQuestComplete) return;
    this.pendingGameMusicRetry = true;
    // The existing RESUME handler retries requests deferred by rotation or visibility.
    if (this.game.isPaused || !audioManager.isActive(this) || (this.audioUnlockRequest && !force)) return;

    const request = {};
    this.audioUnlockRequest = request;
    const finish = unlocked => {
      if (this.audioUnlockRequest !== request) return;
      this.audioUnlockRequest = null;
      if (!this.sys.isActive() || this.game.isPaused || !audioManager.isActive(this) ||
          audioPreference.get() !== true || this.isBossDefeated || this.isQuestComplete) return;
      const blocked = !unlocked || this.sound.locked;
      eventBridge.emit('game:audio-blocked', blocked);
      if (blocked) this.refreshGameSoundHud();
      else this.startGameMusic();
    };
    audioManager.unlockSceneAudio(this).then(finish, () => finish(false));
  }

  cleanupLevelAudio() {
    if (!this.sound) {
      return;
    }

    this.tweens.killTweensOf(this.gameMusic);
    const cachedTrack = this.__audioTracks?.level1;

    if (this.gameMusic) {
      this.gameMusic.stop();
      this.gameMusic.destroy();
      this.gameMusic = null;
    }

    if (cachedTrack && !cachedTrack.pendingRemove) {
      this.tweens.killTweensOf(cachedTrack);
      cachedTrack.stop(); cachedTrack.destroy();
    }
    this.sound.stopByKey(SFX_KEYS.GAME_BGM);
    this.sound.stopByKey(SFX_KEYS.BOSS_BGM);
    if (this.__audioTracks?.level1) {
      this.__audioTracks.level1 = null;
    }
    this.gameSoundButton = null;
    this.gameSoundButtonLabel = null;
    this.gameAudioPanel = null;
    this.gameMusicSlider = null;
    this.gameSfxSlider = null;
    this.gameSoundInlineLabel = null;
    this.gameAudioPanelBounds = null;
    this.pendingGameMusicRetry = false;
    this.audioUnlockRequest = null;
    eventBridge.emit('game:audio-panel', { visible: false });

    if (this.handleGamePanelOutsideClick) {
      this.input.off('pointerdown', this.handleGamePanelOutsideClick, this);
      this.handleGamePanelOutsideClick = null;
    }

    if (this.handleGameUnlockRetry) {
      this.game.events.off(Phaser.Core.Events.RESUME, this.handleGameUnlockRetry, this);
      this.input.off('pointerdown', this.handleGameUnlockRetry, this);
      this.input.off('pointerup', this.handleGameUnlockRetry, this);
      this.handleGameUnlockRetry = null;
    }

    if (this.handleGameUnlockRetryKey) {
      this.input.keyboard?.off('keydown', this.handleGameUnlockRetryKey, this);
      this.handleGameUnlockRetryKey = null;
    }

    if (this.handleGameNativeUnlockRetry) {
      window.removeEventListener('touchend', this.handleGameNativeUnlockRetry);
      window.removeEventListener('pointerup', this.handleGameNativeUnlockRetry);
      window.removeEventListener('click', this.handleGameNativeUnlockRetry);
      this.handleGameNativeUnlockRetry = null;
    }
  }

  unlockBossArena() {
    if (this.isBossArenaReady) {
      return;
    }

    this.isBossArenaReady = true;
    if (QUEST_DIAGNOSTICS_BUILD) questCheckpoint('boss-arena-unlocked');
    playSfx(this, SFX_KEYS.PORTAL, { volume: 0.34, rate: 0.78, detune: -180 });
    this.updateHud('The final gate has awakened.');
  }

  onBossArenaEntered() {
    if (!this.isGameActive || this.isBossDefeated || this.isBossEncounterStarted || this.isBossIntroPlaying || this.isBossResetting) {
      return;
    }

    if (!this.isBossArenaReady) {
      this.updateHud('Recover every resume powerup before the final gate.');
      return;
    }

    this.currentCheckpoint = {
      id: 'bossArena',
      x: BOSS_ARENA.checkpointX,
      y: BOSS_ARENA.checkpointY,
    };
    this.isBossEncounterStarted = true;
    this.beginBossAttempt();
    eventBridge.emit('quest:boss-encounter', this.runTimer.getElapsedMs(), this.codexesCollected, this.deathCount);
  }

  beginBossAttempt({ retry = false } = {}) {
    if (!this.boss) {
      return;
    }

    const mobileGameplayDevice = this.isMobileGameplayDevice();
    if (QUEST_DIAGNOSTICS_BUILD) questCheckpoint('boss-intro-start', { retry, mobileGameplayDevice });

    this.isBossIntroPlaying = true;
    this.isBossResetting = false;
    this.isGameActive = false;
    this.runTimer.pauseRun('boss_intro');
    this.lives = 3;
    this.player.getSprite().body.setVelocity(0, 0);
    this.player.getSwordHitbox().body.enable = false;
    this.enemies.forEach(enemy => enemy.clearDaggers());
    this.lockBossArena({ immediate: mobileGameplayDevice });
    this.startGameMusic();
    this.showBossIntro(retry, { immediate: mobileGameplayDevice });
    this.showBossHealthBar(true, { immediate: mobileGameplayDevice });
    this.updateBossHealthBar();

    if (!mobileGameplayDevice) {
      this.cameras.main.stopFollow();
      this.cameras.main.pan(BOSS_ARENA.bossX - 90, WORLD.HEIGHT / 2, 900, 'Sine.easeInOut');
      this.cameras.main.zoomTo(1.08, 900, 'Sine.easeInOut');
      this.cameras.main.shake(220, 0.004);
    }

    this.boss.resetForRetry();
    this.boss.startIntro({ immediate: mobileGameplayDevice });
    if (QUEST_DIAGNOSTICS_BUILD) questCheckpoint('boss-visible', { retry });

    this.time.delayedCall(mobileGameplayDevice ? 1260 : 1550, () => {
      if (this.isQuestComplete || this.isBossDefeated) {
        return;
      }

      this.isBossIntroPlaying = false;
      this.isGameActive = true;
      this.physics.resume();
      this.runTimer.resumeRun('boss_intro');
      if (!mobileGameplayDevice) {
        this.cameras.main.zoomTo(1, 520, 'Sine.easeInOut');
      }
      this.cameras.main.startFollow(this.player.getSprite());
      this.updateHud(retry ? 'Face the Gatekeeper again.' : 'Defeat the Gatekeeper.');
      if (GATE_PROBE_BUILD && this.gateProbe?.checkpoint) {
        const boss = this.boss.getSprite();
        const playerX = boss.x - 52;
        this.player.resetToPosition(playerX, boss.y);
        this.player.facingDirection = 1;
        this.boss.hp = 1;
        this.isPlayerInvulnerable = true;
        this.updateBossHealthBar();
        this.updateHud('Diagnostic checkpoint. Strike once.');
        questCheckpoint('gate:probe-final-hit-ready', { checkpoint: this.gateProbe.checkpoint, variant: this.gateProbe.variant });
      }
      if (QUEST_DIAGNOSTICS_BUILD) questCheckpoint('boss-combat', { retry });
    });
  }

  lockBossArena({ immediate = false } = {}) {
    if (!this.bossGate) {
      return;
    }

    this.bossGate.body.enable = true;
    this.bossGate
      .setVisible(true)
      .setAlpha(0.18)
      .setFillStyle(0x12070a, 0.7)
      .setStrokeStyle(2, 0xf97316, 0.82);

    if (immediate) {
      this.tweens.killTweensOf([this.bossGate, this.bossGateLabel]);
      this.bossGate.setAlpha(0.9);
      this.bossGateLabel?.setAlpha(0.92);
      return;
    }

    this.tweens.killTweensOf([this.bossGate, this.bossGateLabel]);
    this.tweens.add({
      targets: this.bossGate,
      alpha: 0.9,
      duration: 420,
      ease: 'Sine.out',
    });
    this.tweens.add({
      targets: this.bossGateLabel,
      alpha: 0.92,
      duration: 420,
      ease: 'Sine.out',
    });
  }

  unlockBossGate({ immediate = false } = {}) {
    if (!this.bossGate) {
      return;
    }

    this.bossGate.body.enable = false;

    if (immediate) {
      this.tweens.killTweensOf([this.bossGate, this.bossGateLabel]);
      this.bossGate.setAlpha(0).setVisible(false);
      this.bossGateLabel?.setAlpha(0);
      return;
    }

    this.tweens.killTweensOf([this.bossGate, this.bossGateLabel]);
    this.tweens.add({
      targets: [this.bossGate, this.bossGateLabel],
      alpha: 0,
      duration: 520,
      ease: 'Sine.out',
      onComplete: () => {
        this.bossGate?.setVisible(false);
      },
    });
  }

  showBossIntro(retry = false, { immediate = false } = {}) {
    if (!this.bossDarkness || !this.bossIntroTitle || !this.bossIntroSubtitle) {
      return;
    }

    this.bossIntroTitle.setText(retry ? 'THE GATEKEEPER' : 'DEMON SAMURAI');
    this.bossIntroSubtitle.setText(retry ? 'FACE HIM AGAIN' : 'FINAL PROTECTOR OF THE GOLDEN RESUME');
    this.bossDarkness.setVisible(true);
    this.bossIntroTitle.setVisible(true).setAlpha(0);
    this.bossIntroSubtitle.setVisible(true).setAlpha(0);

    if (immediate) {
      this.tweens.killTweensOf([this.bossDarkness, this.bossIntroTitle, this.bossIntroSubtitle]);
      this.bossDarkness.setAlpha(0.22);
      this.bossIntroTitle.setVisible(false).setAlpha(0);
      this.bossIntroSubtitle.setVisible(false).setAlpha(0);
      return;
    }

    this.tweens.killTweensOf([this.bossDarkness, this.bossIntroTitle, this.bossIntroSubtitle]);
    this.tweens.add({
      targets: this.bossDarkness,
      alpha: 0.34,
      duration: 420,
      ease: 'Sine.out',
    });
    this.tweens.add({
      targets: [this.bossIntroTitle, this.bossIntroSubtitle],
      alpha: 1,
      yoyo: true,
      hold: 760,
      duration: 340,
      ease: 'Sine.out',
      onComplete: () => {
        this.bossIntroTitle?.setVisible(false);
        this.bossIntroSubtitle?.setVisible(false);
        this.tweens.add({
          targets: this.bossDarkness,
          alpha: 0.22,
          duration: 380,
          ease: 'Sine.out',
        });
      },
    });
  }

  showBossHealthBar(show, { immediate = false } = {}) {
    if (!this.bossHealthContainer) {
      return;
    }

    if (immediate) {
      this.tweens.killTweensOf(this.bossHealthContainer);
      this.bossHealthContainer.setVisible(show).setAlpha(show ? 1 : 0);
      return;
    }

    this.bossHealthContainer.setVisible(true);
    this.tweens.killTweensOf(this.bossHealthContainer);
    this.tweens.add({
      targets: this.bossHealthContainer,
      alpha: show ? 1 : 0,
      duration: 260,
      ease: 'Sine.out',
      onComplete: () => {
        if (!show) {
          this.bossHealthContainer?.setVisible(false);
        }
      },
    });
  }

  updateBossHealthBar() {
    if (!this.boss || !this.bossHealthFill) {
      return;
    }

    const fullWidth = 416;
    this.bossHealthFill.width = fullWidth * Phaser.Math.Clamp(this.boss.getHealthRatio(), 0, 1);
  }

  onSwordHitBoss() {
    if (!this.player.isSwordActive() || !this.boss?.isActive()) {
      return;
    }

    this.damageBoss(this.player.getSprite().x, 75, 'Gatekeeper wounded.');
  }

  onThrowHitBoss(projectile) {
    const fromX = projectile.x;
    this.player.destroyThrowProjectile(projectile);

    if (!this.boss?.isActive()) {
      return;
    }

    this.damageBoss(fromX, 55, 'Shuriken found its mark.');
  }

  damageBoss(fromX, scoreBonus, status) {
    if (!this.boss) {
      return;
    }

    const didHit = this.boss.takeDamage(fromX);

    if (!didHit) {
      return;
    }

    this.score += scoreBonus;
    this.updateBossHealthBar();
    this.updateHud(status);

    if (this.boss.isDefeated()) {
      this.onBossDefeated();
    }
  }

  onPlayerHitBossAttack() {
    if (!this.boss?.isActive()) {
      return;
    }

    this.damagePlayer('Defend, dodge, and strike back.');
  }

  handleBossPlayerDefeat() {
    if (this.isBossResetting) {
      return;
    }

    this.isBossResetting = true;
    this.isPlayerDying = true;
    this.isGameActive = false;
    this.isPlayerInvulnerable = true;
    this.deathCount += 1;
    eventBridge.emit('player:died', { death_count: this.deathCount, zone_id: 'boss_arena' });
    this.runTimer.pauseRun('game_over');
    this.score = Math.max(0, this.score - 100);
    playSfx(this, SFX_KEYS.PLAYER_HURT, { volume: 0.44 });
    this.player.playDeath();
    this.player.getSprite().body.setVelocity(0, 0);
    this.player.getSwordHitbox().body.enable = false;
    this.boss?.resetForRetry();
    this.updateBossHealthBar();
    this.updateHud('Face the Gatekeeper again.');

    if (this.bossDarkness) {
      this.bossDarkness.setVisible(true);
      this.tweens.add({
        targets: this.bossDarkness,
        alpha: 0.48,
        duration: 180,
        yoyo: true,
        hold: 260,
        ease: 'Sine.out',
      });
    }

    this.time.delayedCall(850, () => {
      this.lives = 3;
      this.isPlayerDying = false;
      this.runTimer.resumeRun('game_over');
      this.player.resetToPosition(this.currentCheckpoint.x, this.currentCheckpoint.y);
      this.flashPlayer();
      this.beginBossAttempt({ retry: true });
    });
  }

  onBossDefeated() {
    if (GATE_TRACE_BUILD && this.gateCounts) {
      this.gateCounts.defeatCalls++;
      questCheckpoint('gate:defeat-handler:before', { alreadyDefeated: this.isBossDefeated });
    }
    if (this.isBossDefeated) {
      return;
    }

    const mobileGameplayDevice = this.isMobileGameplayDevice();

    gameControls.resetTouch();
    this.isBossDefeated = true;
    if (GATE_TRACE_BUILD && this.gateCounts) this.gateCounts.defeats++;
    if (QUEST_DIAGNOSTICS_BUILD) questCheckpoint('boss-defeated');
    this.isBossEncounterStarted = false;
    this.isBossIntroPlaying = false;
    this.isBossResetting = false;
    this.completionTimeMs = this.runTimer.stopRun();
    this.score += 1000;
    this.updateHud('THE GOLDEN RESUME RECOVERED');
    this.updateBossHealthBar();
    this.showBossHealthBar(false);
    this.unlockBossGate();

    if (!mobileGameplayDevice) {
      this.cameras.main.shake(520, 0.008);
    }

    if (GATE_TRACE_BUILD) questCheckpoint('gate:boss-music-fade:before');
    if (this.gameMusic) {
      const track = this.gameMusic;
      audioManager.fadeOutAndStop(this, track, 900, () => {
        if (this.gameMusic === track) this.gameMusic = null;
        if (GATE_TRACE_BUILD) questCheckpoint('gate:boss-music-fade:complete');
      });
    }
    if (GATE_TRACE_BUILD) questCheckpoint('gate:boss-music-fade:after');

    eventBridge.emit('quest:boss-defeated', {
      completion_time_ms: this.completionTimeMs,
      completion_time_display: this.runTimer.formatElapsedTime(this.completionTimeMs),
      death_count: this.deathCount,
      codexes_collected: this.codexesCollected,
      total_codexes: this.levelPowerups.length,
      score: this.score,
    });

    const reveal = () => {
      if (GATE_TRACE_BUILD) questCheckpoint('gate:victory-cue:before');
      if (!GATE_PROBE_BUILD || this.gateProbe?.variant !== 'no-victory-audio') {
        playSfx(this, SFX_KEYS.PORTAL, { volume: 0.55, rate: 0.7, detune: -260 });
      }
      if (GATE_TRACE_BUILD) questCheckpoint('gate:victory-cue:after');
      this.openPortal();
    };
    if (GATE_PROBE_BUILD && this.gateProbe?.checkpoint === 'before-gate') {
      queueGateProbeReveal(() => {
        if (this.sys.isActive() && this.isBossDefeated && !this.isPortalOpen) reveal();
      });
    } else if (mobileGameplayDevice) {
      reveal();
    } else {
      this.time.delayedCall(1000, () => this.createGoldenResumeGlow(BOSS_ARENA.bossX, BOSS_ARENA.bossY));
      this.time.delayedCall(1600, reveal);
    }
    if (GATE_TRACE_BUILD) questCheckpoint('gate:defeat-handler:after');
  }

  createGoldenResumeGlow(x, y) {
    if (GATE_PROBE_BUILD && ['quiet-effects', 'minimal'].includes(this.gateProbe?.variant)) return;
    if (GATE_TRACE_BUILD) questCheckpoint('gate:desktop-glow:before');
    const glow = this.add.circle(x, y - 42, 20, 0xfacc15, 0.64).setDepth(34);
    const ring = this.add.circle(x, y - 42, 42, 0xfef3c7, 0.18).setDepth(33);

    this.tweens.add({
      targets: [glow, ring],
      scale: 2.2,
      alpha: 0,
      duration: 1250,
      ease: 'Sine.out',
      onComplete: () => {
        glow.destroy();
        ring.destroy();
      },
    });

    for (let index = 0; index < 18; index += 1) {
      const angle = (Math.PI * 2 * index) / 18;
      const spark = this.add.circle(x, y - 42, 3, 0xfff7ad, 0.9).setDepth(35);

      this.tweens.add({
        targets: spark,
        x: x + Math.cos(angle) * Phaser.Math.Between(42, 108),
        y: y - 42 + Math.sin(angle) * Phaser.Math.Between(24, 82),
        alpha: 0,
        duration: 760,
        ease: 'Cubic.out',
        onComplete: () => spark.destroy(),
      });
    }
    if (GATE_TRACE_BUILD) questCheckpoint('gate:desktop-glow:after', { transientShapes: 20, emittersCreated: 0 });
  }

  openPortal() {
    if (GATE_TRACE_BUILD && this.gateCounts) {
      this.gateCounts.portalCalls++;
      questCheckpoint('gate:activate:before', { alreadyOpen: this.isPortalOpen });
    }
    if (this.isPortalOpen) {
      return;
    }

    gameControls.resetTouch();
    this.isPortalOpen = true;
    if (GATE_TRACE_BUILD && this.gateCounts) this.gateCounts.portals++;

    const portalX = BOSS_ARENA.portalX;
    const portalY = BOSS_ARENA.portalY;

    const variant = GATE_PROBE_BUILD ? this.gateProbe?.variant : null;
    const minimal = variant === 'minimal';
    const staticEffects = variant === 'quiet-effects' || minimal;
    if (GATE_TRACE_BUILD) questCheckpoint('gate:style:before', { variant });
    this.portal
      .setPosition(portalX, portalY)
      .setDepth(30)
      .setFillStyle(0xfacc15, 0.72)
      .setStrokeStyle(minimal ? 0 : 5, 0xfef3c7, 0.95)
      .setScale(1);
    this.portalCore
      .setPosition(portalX, portalY)
      .setDepth(31)
      .setFillStyle(0x5f3705, 0.92)
      .setScale(1);
    this.portalLabel
      .setPosition(portalX, portalY - 62)
      .setAlpha(staticEffects ? 1 : 0);
    if (minimal) {
      this.portalCore.setVisible(false);
      this.portalLabel.setVisible(false);
    }
    if (GATE_TRACE_BUILD) questCheckpoint('gate:style:after', { runtimeTextureGeneration: false, emittersCreated: 0 });
    if (GATE_TRACE_BUILD) questCheckpoint('gate:static-body:before');
    this.physics.add.existing(this.portal, true);
    this.portal.body.setCircle(42);

    if (GATE_TRACE_BUILD) {
      questCheckpoint('gate:static-body:after');
      questCheckpoint('gate:animation:before');
    }
    if (!staticEffects) {
      this.tweens.add({
        targets: this.portal,
        scale: 1.12,
        alpha: 0.85,
        duration: 650,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut',
      });
      this.tweens.add({
        targets: this.portalCore,
        scale: 1.22,
        alpha: 0.96,
        duration: 520,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut',
      });
      this.tweens.add({
        targets: this.portalLabel,
        alpha: 1,
        y: portalY - 68,
        duration: 420,
        ease: 'Cubic.out',
      });
    }
    if (GATE_TRACE_BUILD) {
      questCheckpoint('gate:animation:after', { tweenCount: staticEffects ? 0 : 3 });
      questCheckpoint('gate:overlap:before');
    }

    this.physics.add.overlap(
      this.player.getSprite(),
      this.portal,
      this.onPortalEntered,
      null,
      this
    );

    if (GATE_TRACE_BUILD && this.gateCounts) {
      this.gateCounts.overlaps++;
      questCheckpoint('gate:overlap:after');
      traceGateProgress(this);
    }
    if (GATE_TRACE_BUILD) questCheckpoint('gate:activation-cue:before');
    if (!GATE_PROBE_BUILD || variant !== 'no-victory-audio') playSfx(this, SFX_KEYS.PORTAL, { volume: 0.42 });
    if (GATE_TRACE_BUILD) questCheckpoint('gate:activation-cue:after');
    this.updateHud('Enter the Golden Resume portal.');
    eventBridge.emit('quest:portal-open');
    if (GATE_TRACE_BUILD) questCheckpoint('gate:activate:after');
  }

  onPortalEntered() {
    if (!this.isPortalOpen || this.isQuestComplete) {
      return;
    }

    if (GATE_TRACE_BUILD) questCheckpoint('gate:portal-entered');
    this.completeQuest();
  }

  completeQuest() {
    if (this.isQuestComplete) {
      return;
    }

    gameControls.resetTouch();
    this.isQuestComplete = true;
    if (GATE_TRACE_BUILD && this.gateCounts) this.gateCounts.completions++;
    this.isGameActive = false;
    this.runTimer.pauseRun('completion_screen');
    this.player.getSprite().body.setVelocity(0, 0);
    this.physics.pause();
    playSfx(this, SFX_KEYS.PORTAL, { volume: 0.5 });
    this.updateHud('Resume Quest Complete!');
    if (GATE_TRACE_BUILD) questCheckpoint('gate:completion');
    if (QUEST_DIAGNOSTICS_BUILD) questCheckpoint('game-complete');

    eventBridge.emit('quest:complete', {
      score: this.score,
      powerups: this.levelPowerups,
      completion_time_ms: this.completionTimeMs ?? this.runTimer.stopRun(),
      completion_time_display: this.runTimer.formatElapsedTime(this.completionTimeMs ?? this.runTimer.getElapsedMs()),
      death_count: this.deathCount,
      codexes_collected: this.codexesCollected,
      total_codexes: this.levelPowerups.length,
    });
  }

  updateHud(status = '') {
    this.refreshHudCounters();
    this.statusText.setText(status);

    if (status) {
      this.time.delayedCall(1400, () => {
        if (this.statusText?.text === status) {
          this.statusText.setText('');
        }
      });
    }
  }

  refreshHudCounters() {
    this.scoreText?.setText(`Score: ${this.score}`);
    this.livesText?.setText(`Lives: ${this.lives}`);
    this.throwsText?.setText(`Throws: ${this.player?.getThrowsRemaining?.() ?? 5}/5`);
    this.refreshTimerHud();
  }

  refreshTimerHud() {
    this.timerText?.setText(this.runTimer.formatElapsedTime());
  }

  onPlayerHitEnemy(enemy) {
    if (enemy.isDefeated()) {
      return;
    }

    if (this.player.isSwordActive()) {
      this.slayEnemy(enemy);
      return;
    }

    this.damagePlayer('Demon tagged you. Back to the start!');
  }

  onPlayerHitProjectile(enemy, projectile) {
    enemy.destroyProjectile(projectile);
    playSfx(this, SFX_KEYS.FIREBALL_IMPACT, { volume: 0.45 });
    this.damagePlayer('Fire tagged you. Back to the start!');
  }

  onSwordHitEnemy(enemy) {
    if (!this.player.isSwordActive()) {
      return;
    }

    this.slayEnemy(enemy);
  }

  onThrowHitEnemy(enemy, projectile) {
    this.player.destroyThrowProjectile(projectile);

    if (enemy.isDefeated()) {
      return;
    }

    this.slayEnemy(enemy);
  }

  slayEnemy(enemy) {
    if (!enemy.slayAndRespawnFromRight()) {
      return;
    }

    this.score += 150;
    playSfx(this, SFX_KEYS.ENEMY_HIT, { volume: 0.42 });
    this.updateHud('Demon banished. It will return from the right!');
  }

  damagePlayer(hitStatus) {
    if (this.isPlayerInvulnerable || this.isPlayerDying) {
      return;
    }

    if (this.tryBlockPlayerDamage()) {
      return;
    }

    if (this.currentCheckpoint.id === 'bossArena' && this.isBossEncounterStarted && !this.isBossDefeated) {
      this.lives -= 1;

      if (this.lives <= 0) {
        this.handleBossPlayerDefeat();
        return;
      }

      playSfx(this, SFX_KEYS.PLAYER_HURT, { volume: 0.44 });
      this.player.playHurt();
      this.player.getSprite().body.setVelocity(
        this.player.getSprite().x < BOSS_ARENA.bossX ? -170 : 170,
        -140
      );
      this.updateHud(hitStatus);
      this.flashPlayer();
      return;
    }

    this.lives -= 1;
    playSfx(this, SFX_KEYS.PLAYER_HURT, { volume: 0.44 });

    if (this.lives <= 0) {
      this.handlePlayerDeathRespawn();
      return;
    }

    this.player.playHurt();
    this.updateHud(hitStatus);
    this.enemies.forEach(enemy => enemy.clearDaggers());
    this.resetPlayer();
    this.flashPlayer();
  }

  tryBlockPlayerDamage() {
    if (!this.player?.isDefendingNow?.()) {
      return false;
    }

    this.isPlayerInvulnerable = true;
    this.player.playDefendBlock();
    this.player.getSprite().body.setVelocityX(-this.player.facingDirection * 80);
    playSfx(this, SFX_KEYS.BLOCK, { volume: 0.34 });
    this.updateHud('Blocked.');

    this.time.delayedCall(300, () => {
      this.isPlayerInvulnerable = false;
    });

    return true;
  }

  handlePlayerDeathRespawn() {
    if (this.isPlayerDying) {
      return;
    }

    this.isPlayerDying = true;
    this.isGameActive = false;
    this.isPlayerInvulnerable = true;
    this.deathCount += 1;
    const x = this.player.getSprite().x;
    const zone = LEVEL_ZONES.find(area => x < area.endX) ?? LEVEL_ZONES.at(-1);
    eventBridge.emit('player:died', { death_count: this.deathCount, zone_id: zone.id });
    this.runTimer.pauseRun('game_over');
    this.enemies.forEach(enemy => enemy.clearDaggers());
    this.player.playDeath();
    this.updateHud('Fresh run. Lives restored!');

    this.time.delayedCall(850, () => {
      this.lives = 3;
      this.score = Math.max(0, this.score - 100);
      this.resetPlayer('New run. Keep going!');
      this.isPlayerDying = false;
      this.isGameActive = true;
      this.runTimer.resumeRun('game_over');
      this.flashPlayer();
    });
  }

  resetPlayer(status) {
    if (this.currentCheckpoint.id === 'bossArena' && !this.isBossDefeated) {
      this.player.resetToPosition(this.currentCheckpoint.x, this.currentCheckpoint.y);
    } else {
      this.player.resetToStart();
    }

    if (status) {
      this.updateHud(status);
    }
  }

  flashPlayer() {
    this.isPlayerInvulnerable = true;

    this.tweens.add({
      targets: this.player.getSprite(),
      alpha: 0.35,
      duration: 90,
      repeat: 7,
      yoyo: true,
      onComplete: () => {
        this.player.getSprite().setAlpha(1);
        this.isPlayerInvulnerable = false;
      },
    });
  }
}
