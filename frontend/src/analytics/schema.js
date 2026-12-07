import { chapterNames } from '../data/chapterNames.js';
import { LEVEL_POWERUP_IDS } from '../data/levelPowerups.js';

const oneOf = (...values) => value => values.includes(value);
const integer = (min, max) => value => Number.isSafeInteger(value) && value >= min && value <= max;
const boolean = value => typeof value === 'boolean';
const chapter = integer(1, chapterNames.length);
const chapters = integer(0, chapterNames.length);
const elapsed = integer(0, 86_400_000);
const count = integer(0, 1000);
const game_device_type = oneOf('desktop', 'mobile', 'tablet');
const selected_device = oneOf('all', 'desktop', 'mobile', 'tablet');
const experience = oneOf('cinematic', 'game');
const gameEntry = { entry_source: oneOf('cinematic_finale', 'navigation', 'epilogue', 'legacy_title'), game_device_type };
const chapterFields = { chapter_number: chapter, chapter_name: oneOf(...chapterNames) };
const careerZone = oneOf('education', 'skills', 'experience', 'earlier', 'achievements');
const codexFields = {
  codex_id: oneOf(...LEVEL_POWERUP_IDS),
  codex_category: careerZone,
};
const schema = {
  cinematic_start: { entry_source: oneOf('begin_journey', 'chapter_navigation', 'chapter_folio', 'sword'), rendering_profile: oneOf('desktop', 'mobile_balanced', 'mobile_low', 'tablet_balanced', 'tablet_low') },
  chapter_view: chapterFields,
  chapter_read: chapterFields,
  chapter_navigation: { from_chapter: chapters, to_chapter: chapters, navigation_method: oneOf('next', 'previous', 'chapter_rail', 'keyboard', 'scroll', 'swipe', 'progress_bar') },
  cinematic_complete: { chapters_viewed: chapters, chapters_read: chapters, elapsed_time_ms: elapsed },
  sword_draw: {},
  audio_toggle: { audio_enabled: boolean, experience },
  game_enter: gameEntry,
  game_start: { ...gameEntry, game_version: value => typeof value === 'string' && /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(value) },
  codex_collected: { ...codexFields, codices_collected: count, total_codices: count },
  codex_read: { ...codexFields, source_surface: oneOf('collection', 'victory_codex') },
  player_death: { zone_id: value => value === 'boss_arena' || careerZone(value), death_count: count },
  boss_encounter: { elapsed_time_ms: elapsed, codices_collected: count, death_count: count },
  boss_defeated: { elapsed_time_ms: elapsed, death_count: count },
  game_complete: { completion_time_ms: elapsed, death_count: count, codices_collected: count, total_codices: count, game_device_type, ranked_eligible: boolean },
  game_replay: {},
  game_exit: { progression_stage: oneOf('exploration', 'boss', 'portal'), codices_collected: count, elapsed_time_ms: elapsed },
  fullscreen_toggle: { fullscreen_enabled: boolean, experience },
  leaderboard_submit: { rank: integer(1, 100_000), completion_time_ms: elapsed, game_device_type },
  leaderboard_filter: { selected_device },
  leaderboard_view: { leaderboard_view: oneOf('overall', 'chronicle'), selected_device },
  resume_download: { file_format: oneOf('pdf', 'docx'), source_surface: oneOf('resume_page', 'victory', 'cinematic_opening', 'game_header') },
  share: { method: oneOf('native', 'clipboard'), content_type: oneOf('experience', 'resume', 'achievement') },
  generate_lead: { source_surface: oneOf('contact_page') },
  press_article_click: { publication: oneOf('Phaser News'), article_id: oneOf('samurai_greg_phaser_resume_game') },
  project_link_click: { project_id: oneOf('music_battle_x', 'the_music_hutch'), source_surface: oneOf('resume_page', 'collection', 'victory_codex') },
};

export function validateEvent(name, params) {
  if (!Object.hasOwn(schema, name)) return null;
  const result = {};
  for (const [key, validate] of Object.entries(schema[name])) {
    if (!validate(params[key])) return null;
    result[key] = params[key];
  }
  return result;
}
