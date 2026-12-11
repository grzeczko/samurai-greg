import Phaser from 'phaser';
import { preloadGameAssets } from '../assets.js';
import { eventBridge } from '../events.js';

export class GameEntryScene extends Phaser.Scene {
  constructor(key = 'GameEntryScene', includeLegacyIntro = false) {
    super({ key });
    this.includeLegacyIntro = includeLegacyIntro;
  }

  preload() {
    const { ADD, PROGRESS, FILE_COMPLETE, FILE_LOAD_ERROR, POST_PROCESS } = Phaser.Loader.Events;
    const pending = new Map();
    this.bootAssetError = null;

    const added = (key, _type, _loader, file) => pending.set(key, file.url);
    const completed = key => pending.delete(key);
    const reportProgress = value => eventBridge.emit('game:load-progress', value);
    const reportFailure = (key, url) => {
      if (this.bootAssetError) return;
      this.bootAssetError = new Error(`Could not load game asset ${key} (${url})`);
      eventBridge.emit('game:load-error', this.bootAssetError);
    };
    const downloadFailed = file => reportFailure(file.key, file.url);
    this.load.on(ADD, added);
    this.load.on(FILE_COMPLETE, completed);
    this.load.on(PROGRESS, reportProgress);
    this.load.on(FILE_LOAD_ERROR, downloadFailed);
    this.load.once(POST_PROCESS, () => {
      this.load.off(ADD, added);
      this.load.off(FILE_COMPLETE, completed);
      this.load.off(PROGRESS, reportProgress);
      this.load.off(FILE_LOAD_ERROR, downloadFailed);
      // Phaser's transport error event does not cover image or audio decode failures.
      const failed = pending.entries().next().value;
      if (failed) reportFailure(...failed);
    });
    preloadGameAssets(this, { includeLegacyIntro: this.includeLegacyIntro });
  }

  create() {
    if (!this.bootAssetError) eventBridge.emit('game:entry-ready');
  }
}
