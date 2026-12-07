import { describe, expect, it, vi } from 'vitest';
import { analytics, analyticsConfig, createAnalytics } from '../services/analyticsService.js';
import { createCinematicAnalytics } from './cinematic.js';
import { createGameAnalytics } from './game.js';
import { analyticsPage, analyticsReferrer } from './pages.js';
import { validateEvent } from './schema.js';

const config = { id: 'G-FAKE123456', scriptUrl: '/mock.js', debug: true };
const homepage = { pathname: '/', search: '' };
const flush = () => new Promise(resolve => queueMicrotask(resolve));

function fixture(saved, lookup = null) {
  const scripts = [];
  const cookies = [];
  const handlers = {};
  const view = {
    console: { debug: vi.fn() },
    location: new URL('https://rzeczko.com/'),
    document: {
      get cookie() { return '_ga=test; _ga_FAKE123456=test; essential=one'; },
      set cookie(value) { cookies.push(value); },
      referrer: 'https://www.linkedin.com/private-path?email=secret@example.test#verification',
      head: { appendChild: node => scripts.push(node) },
      createElement: () => ({}),
      getElementById: id => scripts.find(node => node.id === id),
    },
    localStorage: { getItem: () => saved, setItem: vi.fn(), removeItem: vi.fn() },
    addEventListener: (name, handler) => { handlers[name] = handler; },
  };
  const service = createAnalytics(view, config, lookup);
  const commands = kind => (view.dataLayer ?? []).map(args => Array.from(args)).filter(([command]) => command === kind);
  const events = () => commands('event').map(([, name, payload]) => ({ name, payload }));
  const accept = () => {
    service.observeRoute(homepage);
    service.changePreference('accepted');
    scripts[0].onload();
  };
  return { service, view, scripts, cookies, commands, events, accept, handlers };
}

describe('configuration and payload safety', () => {
  const production = { PROD: true, MODE: 'production' };
  const origin = new URL('https://rzeczko.com');
  it('requires a valid production ID on the production origin', () => {
    expect(analyticsConfig(production, origin)).toBeNull();
    expect(analyticsConfig({ ...production, VITE_GA_MEASUREMENT_ID: 'G-invalid' }, origin)).toBeNull();
    const env = { ...production, VITE_GA_MEASUREMENT_ID: config.id };
    expect(analyticsConfig(env, origin)).toMatchObject({ id: config.id, debug: false });
    expect(analyticsConfig({ ...env, VITE_GA_DISABLED: 'true' }, origin)).toBeNull();
    expect(analyticsConfig(env, new URL('http://localhost'))).toBeNull();
    expect(analyticsConfig({ ...env, DEV: true, MODE: 'development' }, origin)).toBeNull();
    expect(analyticsConfig({ ...env, MODE: 'test' }, origin)).toBeNull();
    expect(analytics.available).toBe(false);
  });
  it('allows a same-origin mock on loopback only', () => {
    const mock = { VITE_GA_MOCK: 'true', MODE: 'development' };
    expect(analyticsConfig(mock, new URL('http://127.0.0.1')).scriptUrl).toBe('/__analytics-test/gtag.js');
    expect(analyticsConfig({ ...mock, MODE: 'test' }, new URL('http://127.0.0.1'))).toBeNull();
    expect(analyticsConfig(mock, origin)).toBeNull();
  });
  it('keeps only explicit campaign pairs and safe referrers', () => {
    expect(analyticsPage({ pathname: '/resume/', search: '?utm_source=LinkedIn&utm_campaign=private-value&email=somebody@example.test' }, origin.origin)).toEqual({
      page_path: '/resume', page_title: 'Gregory W. Rzeczko — Professional Résumé', page_location: 'https://rzeczko.com/resume?utm_source=linkedin',
    });
    expect(analyticsPage({ pathname: '/anything-private' }, origin.origin)).toBeNull();
    expect(analyticsReferrer('https://www.linkedin.com/private/path?secret=123#email', origin.origin)).toBe('https://www.linkedin.com/');
    expect(analyticsReferrer('https://rzeczko.com/press?token=secret', origin.origin)).toBe('https://rzeczko.com/press');
    expect(analyticsReferrer('https://private-user.example.test/', origin.origin)).toBe('');
    expect(analyticsReferrer('https://email:password@www.linkedin.com/', origin.origin)).toBe('');
  });
  it('rejects arbitrary categorical values and drops excess fields', () => {
    expect(validateEvent('bogus_event', {})).toBeNull();
    expect(validateEvent('game_enter', { entry_source: 'email@example.test', game_device_type: 'desktop' })).toBeNull();
    expect(validateEvent('leaderboard_submit', { rank: Infinity, completion_time_ms: 300, game_device_type: 'desktop' })).toBeNull();
    expect(validateEvent('generate_lead', { source_surface: 'contact_page', email: 'visitor@example.test', body: { token: 'secret' } }))
      .toEqual({ source_surface: 'contact_page' });
  });
});

describe('tag lifecycle and page views', () => {
  it('waits for consent, configures once, and handles route revisits', async () => {
    const { service, scripts, commands, events } = fixture();
    service.observeRoute(homepage);
    service.track('sword_draw');
    service.changePreference('rejected');
    expect(scripts).toHaveLength(0);
    service.changePreference('accepted');
    service.changePreference('accepted');
    service.observeRoute(homepage);
    expect(scripts).toHaveLength(1);
    expect(scripts[0]).toMatchObject({ async: true, referrerPolicy: 'no-referrer' });
    scripts[0].onload();
    service.observeRoute({ pathname: '/resume', search: '?email=secret@example.test' });
    service.observeRoute({ pathname: '/resume', hash: '#overlay' });
    service.observeRoute(homepage);
    await flush();
    expect(commands('config')).toEqual([['config', config.id, expect.objectContaining({
      send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false,
    })]]);
    for (const [, , consent] of commands('consent')) {
      expect(consent).toMatchObject({ ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    }
    expect(events().map(event => [event.name, event.payload.page_path, event.payload.page_referrer])).toEqual([
      ['page_view', '/', 'https://www.linkedin.com/'],
      ['page_view', '/resume', 'https://rzeczko.com/'],
      ['page_view', '/', 'https://rzeczko.com/resume'],
    ]);
  });

  it('clears pending work and cookies after withdrawal, including before script load', async () => {
    const { service, view, scripts, cookies, events, commands, handlers } = fixture('accepted');
    service.observeRoute(homepage);
    const token = service.token();
    service.track('sword_draw');
    service.changePreference('rejected');
    scripts[0].onload();
    expect(commands('config')).toHaveLength(1);
    expect(events()).toHaveLength(0);
    expect(view['ga-disable-' + config.id]).toBe(true);
    expect(cookies).toHaveLength(4);
    expect(cookies.join(' ')).not.toContain('essential');
    expect(view.localStorage.setItem).toHaveBeenCalledWith('samurai-greg-analytics', 'rejected');
    service.changePreference('accepted');
    await flush();
    expect(service.track('sword_draw', {}, token)).toBe(false);
    service.track('sword_draw');
    handlers.storage({ key: 'samurai-greg-analytics', newValue: 'rejected' });
    await flush();
    expect(events().map(event => event.name)).toEqual(['page_view']);
    expect(scripts).toHaveLength(1);
    expect(commands('consent').at(-1)[2].analytics_storage).toBe('denied');
    expect(commands('config')).toHaveLength(1);
  });

  it('recovers from storage failure and ignores a blocked or failing tag', async () => {
    const { service, scripts, view, commands } = fixture();
    view.localStorage.setItem.mockImplementation(() => { throw new Error('storage blocked'); });
    service.observeRoute(homepage);
    service.changePreference('accepted');
    scripts[0].onerror();
    expect(service.track('sword_draw')).toBe(false);
    expect(commands('event')).toHaveLength(0);
    service.changePreference('rejected');
    expect(service.preference()).toBe('rejected');
    const healthy = fixture();
    healthy.accept();
    healthy.view.gtag = () => { throw new Error('tag blocked'); };
    healthy.service.track('sword_draw');
    await flush();
  });
});

describe('regional policy lifecycle', () => {
  it('resolves once per document, never stores automatic permission, and drops pre-permission actions', async () => {
    let resolve;
    const lookup = vi.fn(() => new Promise(done => { resolve = done; }));
    const { service, scripts, events, view } = fixture(undefined, lookup);
    service.observeRoute(homepage);
    service.track('sword_draw');
    service.observeRoute({ pathname: '/press' });
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(scripts).toHaveLength(0);

    resolve('opt_out_permitted');
    await flush();
    scripts[0].onload();
    expect(service.decision()).toBe('regional_default');
    expect(service.preference()).toBeNull();
    expect(view.localStorage.setItem).not.toHaveBeenCalledWith('samurai-greg-analytics', expect.anything());
    expect(events().map(event => [event.name, event.payload.page_path])).toEqual([['page_view', '/press']]);
  });

  it('revalidates restored documents, deduplicates the existing page and revokes a former regional default', async () => {
    const lookup = vi.fn().mockResolvedValueOnce('opt_out_permitted')
      .mockResolvedValueOnce('opt_out_permitted').mockResolvedValueOnce('consent_required');
    const { service, scripts, handlers, events, commands } = fixture(undefined, lookup);
    service.observeRoute(homepage);
    await flush();
    scripts[0].onload();
    handlers.pageshow({ persisted: true });
    expect(service.track('sword_draw')).toBe(false);
    await flush();
    expect(events()).toHaveLength(1);

    handlers.pageshow({ persisted: true });
    await flush();
    expect(service.decision()).toBe('consent_required');
    expect(commands('consent').at(-1)[2].analytics_storage).toBe('denied');
    expect(service.track('sword_draw')).toBe(false);
    service.changePreference('accepted');
    await flush();
    expect(events()).toHaveLength(2);
    expect(scripts).toHaveLength(1);
  });

  it('keeps saved rejection and avoids automatic collection if storage is unavailable', async () => {
    const lookup = async () => 'opt_out_permitted';
    const rejected = fixture('rejected', lookup);
    rejected.service.observeRoute(homepage);
    const blocked = fixture(undefined, lookup);
    blocked.view.localStorage.setItem.mockImplementation(() => { throw new Error('no storage'); });
    blocked.service.observeRoute(homepage);
    await flush();
    expect(rejected.scripts).toHaveLength(0);
    expect(rejected.service.decision()).toBe('rejected');
    expect(blocked.scripts).toHaveLength(0);
    expect(blocked.service.decision()).toBe('consent_required');
    blocked.service.changePreference('accepted');
    expect(blocked.scripts).toHaveLength(1);
  });
});

describe('experience lifecycle', () => {
  it('counts settled chapters, folio reads and once-only finales with meaningful revisits', async () => {
    const { service, events, accept } = fixture();
    let tick = 1;
    const cinematic = createCinematicAnalytics(service, () => tick++);
    const ignored = cinematic.request('chapter_rail', 0);
    accept();
    cinematic.settle(2, ignored, 'desktop');
    cinematic.settle(1, cinematic.request('begin_journey', 0), 'desktop');
    cinematic.settle(1, null, 'desktop');
    cinematic.read(1);
    cinematic.settle(7, cinematic.request('chapter_rail', 1), 'desktop');
    cinematic.settle(1, cinematic.request('chapter_rail', 7), 'desktop');
    cinematic.draw();
    cinematic.complete();
    cinematic.complete();
    await flush();
    expect(events().filter(event => event.name === 'chapter_view').map(event => event.payload.chapter_name))
      .toEqual(['The Beginning', 'Enter the Game', 'The Beginning']);
    expect(events().filter(event => event.name === 'cinematic_start')).toHaveLength(1);
    expect(events().filter(event => event.name === 'chapter_read')).toHaveLength(1);
    expect(events().filter(event => event.name === 'sword_draw')).toHaveLength(1);
    expect(events().filter(event => event.name === 'cinematic_complete'))
      .toEqual([{ name: 'cinematic_complete', payload: expect.objectContaining({ chapters_viewed: 2, chapters_read: 1 }) }]);
  });

  it('deduplicates callbacks within an attempt and supports a replay', async () => {
    const { service, events, accept } = fixture();
    const game = createGameAnalytics(service);
    accept();
    game.enter('cinematic_finale', 'tablet');
    game.enter('navigation', 'tablet');
    game.start('tablet', '1.0.0', () => 3000);
    game.start('tablet', '1.0.0', () => 3000);
    const codex = { id: 'ccsu', zone: 'education', player_name: 'Sensitive Name' };
    game.collect(codex, 1, 18);
    game.collect(codex, 1, 18);
    game.death('education', 1);
    game.death('education', 1);
    game.boss(1000, 18, 1);
    game.boss(1500, 18, 1);
    game.defeated(2500, 1);
    game.defeated(2500, 1);
    game.portal();
    const run = { completionTimeMs: 2500, deathCount: 1, codexesCollected: 18, totalCodexes: 18 };
    game.complete(run, true);
    game.complete(run, true);
    game.depart();
    game.replay();
    game.start('tablet', '1.0.0', () => 500);
    game.depart();
    game.depart();
    await flush();
    expect(events().map(event => event.name)).toEqual([
      'page_view', 'game_enter', 'game_start', 'codex_collected', 'codex_read', 'player_death',
      'boss_encounter', 'boss_defeated', 'game_complete', 'game_replay', 'game_start', 'game_exit',
    ]);
    expect(events().find(event => event.name === 'game_exit').payload).toMatchObject({ progression_stage: 'exploration', elapsed_time_ms: 500 });
    expect(JSON.stringify(events())).not.toContain('Sensitive Name');
  });

  it('does not report accumulated game stats if consent arrives mid-attempt', async () => {
    const { service, events, accept } = fixture();
    const game = createGameAnalytics(service);
    game.enter('navigation', 'desktop');
    game.start('desktop', '1.0.0', () => 10);
    accept();
    game.death('education', 1);
    game.complete({ completionTimeMs: 20, deathCount: 1, codexesCollected: 18, totalCodexes: 18 }, false);
    await flush();
    expect(events().map(event => event.name)).toEqual(['page_view']);
  });
});
