import { analytics } from '../services/analyticsService.js';

export function createGameAnalytics(service = analytics) {
  let entrySource = 'legacy_title';
  let entered = false;
  let attempt;

  function enter(source, device) {
    if (entered) return;
    entered = true;
    entrySource = source;
    service.track('game_enter', { entry_source: source, game_device_type: device });
  }

  function milestone(key, name, params) {
    if (!attempt || attempt.complete) return;
    service.once(attempt.once, key, name, params, attempt.token);
  }

  return {
    enter,
    returnToStory() { entered = false; },
    start(device, version, elapsed, generation = service.token()) {
      if (attempt) return;
      if (!entered) enter(entrySource, device);
      attempt = { device, elapsed, token: generation, once: new Set(), stage: 'exploration', collected: 0, complete: false };
      service.track('game_start', { entry_source: entrySource, game_device_type: device, game_version: version }, generation);
    },
    collect(codex, collected, total) {
      if (!attempt || attempt.complete || attempt.once.has('collect:' + codex.id)) return;
      attempt.collected = collected;
      const fields = { codex_id: codex.id, codex_category: codex.zone };
      milestone('collect:' + codex.id, 'codex_collected', { ...fields, codices_collected: collected, total_codices: total });
      milestone('read:' + codex.id, 'codex_read', { ...fields, source_surface: 'collection' });
    },
    death(zone, count) {
      milestone('death:' + count, 'player_death', { zone_id: zone, death_count: count });
    },
    boss(elapsed, collected, deaths) {
      if (attempt && !attempt.complete && attempt.stage === 'exploration') attempt.stage = 'boss';
      milestone('boss', 'boss_encounter', { elapsed_time_ms: elapsed, codices_collected: collected, death_count: deaths });
    },
    defeated(elapsed, deaths) {
      milestone('defeated', 'boss_defeated', { elapsed_time_ms: elapsed, death_count: deaths });
    },
    portal() {
      if (attempt && !attempt.complete) attempt.stage = 'portal';
    },
    complete(run, ranked) {
      if (!attempt || attempt.complete || !run) return;
      const { completionTimeMs, deathCount, codexesCollected, totalCodexes } = run;
      milestone('complete', 'game_complete', {
        completion_time_ms: completionTimeMs, death_count: deathCount,
        codices_collected: codexesCollected, total_codices: totalCodexes,
        game_device_type: attempt.device, ranked_eligible: ranked,
      });
      attempt.complete = true;
    },
    replay() {
      service.track('game_replay');
      attempt = null;
    },
    depart() {
      if (!attempt || attempt.complete) return;
      const { stage, collected, elapsed } = attempt;
      milestone('exit', 'game_exit', { progression_stage: stage, codices_collected: collected, elapsed_time_ms: elapsed() });
    },
  };
}
