import { analyticsDecision, browserPrivacySignal, fetchAnalyticsPolicy } from '../analytics/policy.js';
import { analyticsPage, analyticsReferrer } from '../analytics/pages.js';
import { validateEvent } from '../analytics/schema.js';

const preferenceKey = 'samurai-greg-analytics';
const storageProbe = preferenceKey + '-storage-check';

function canSavePreference(view) {
  try {
    view.localStorage.setItem(storageProbe, '1');
    view.localStorage.removeItem(storageProbe);
    return true;
  } catch {
    return false;
  }
}
const advertisingDenied = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' };
const consentState = analytics_storage => ({ ...advertisingDenied, analytics_storage });
const tagOptions = {
  send_page_view: false,
  allow_google_signals: false,
  allow_ad_personalization_signals: false,
  cookie_path: '/',
  cookie_flags: 'SameSite=Lax;Secure',
};
const googleTagId = 'samurai-greg-google-tag';

export function analyticsConfig(env, location) {
  if (!location || env.MODE === 'test' || env.VITE_GA_DISABLED === 'true') return null;
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  if (loopback && env.VITE_GA_MOCK === 'true') {
    return { id: 'G-ANALYTICSTEST', scriptUrl: '/__analytics-test/gtag.js', debug: true };
  }
  const id = env.VITE_GA_MEASUREMENT_ID;
  if (!env.PROD || env.MODE !== 'production' || !/^G-[A-Z0-9]{10}$/.test(id ?? '') ||
      location.origin !== 'https://rzeczko.com') return null;
  return { id, scriptUrl: 'https://www.googletagmanager.com/gtag/js?id=' + id, debug: false };
}

export function createAnalytics(view, config, lookupPolicy = fetchAnalyticsPolicy) {
  const listeners = new Set();
  const doc = view?.document;
  let preference = null;
  let policy = lookupPolicy ? 'pending' : 'consent_required';
  let decision;
  let permitted = false;
  let checking = false;
  let checkedAt = 0;
  let epoch = 0;
  let page = null;
  let sentPath = null;
  let previousLocation = '';
  let latestContext = null;
  let pending = [];
  let status = 'idle';
  let configured = false;
  let transport = view;
  const disableKey = config && 'ga-disable-' + config.id;
  if (config) {
    try {
      const saved = view.localStorage.getItem(preferenceKey);
      if (['accepted', 'rejected'].includes(saved)) preference = saved;
    } catch { /* A blocked store is limited to this document. */ }
    view[disableKey] = true;
    view.addEventListener('storage', event => {
      if (event.key !== preferenceKey && event.key !== null) return;
      changePreference(event.newValue === 'accepted' ? 'accepted' : 'rejected', false);
    });
    view.addEventListener('pageshow', event => {
      if (event.persisted) void refreshPolicy();
    });
    doc.addEventListener?.('visibilitychange', () => {
      if (doc.visibilityState !== 'visible') return;
      if (checkedAt && Date.now() - checkedAt >= 300_000) void refreshPolicy();
      else applyDecision();
    });
  }
  decision = analyticsDecision({ policy, preference, privacySignal: config && browserPrivacySignal(view) });
  permitted = decision === 'accepted' || decision === 'regional_default';
  if (config && ['rejected', 'privacy_signal'].includes(decision)) clearCookies();

  const active = () => !!config && permitted && !checking && status !== 'failed';
  const token = () => active() ? epoch : null;
  const command = (...args) => {
    try { transport.gtag(...args); } catch { /* Analytics remains best effort. */ }
  };

  function settings(context) {
    command('set', context);
  }

  function send({ name, payload, context, generation }) {
    if (!active() || generation !== epoch || status !== 'loaded') return;
    command('event', name, { ...context, ...payload, send_to: config.id, ...(config.debug && { debug_mode: true }) });
    if (config.debug) view.console?.debug('[analytics]', name, payload);
  }

  function failTag() {
    status = 'failed';
    pending = [];
    if (transport) transport[disableKey] = true;
  }

  function loadTag(tagWindow) {
    try {
      transport = tagWindow;
      const tagDocument = tagWindow.document;
      tagWindow[disableKey] = !active();
      const script = tagDocument.createElement('script');
      script.id = googleTagId;
      script.src = config.scriptUrl;
      script.async = true;
      script.referrerPolicy = 'no-referrer';
      script.onerror = failTag;
      if (tagDocument.getElementById(googleTagId)) throw new Error('Google tag already present');
      transport.dataLayer = transport.dataLayer || [];
      transport.gtag = function () { transport.dataLayer.push(arguments); };
      script.onload = () => {
        status = 'loaded';
        if (!active()) return;
        if (latestContext) settings(latestContext);
        flushPending();
      };
      queueConfiguration();
      configured = true;
      tagDocument.head.appendChild(script);
    } catch {
      failTag();
    }
  }

  function initialize() {
    if (!active() || status !== 'idle') return;
    status = 'loading';
    if (config.debug) {
      loadTag(view);
      return;
    }
    // Keep the Google tag in a history-free document. Remote enhanced measurement
    // uses that document's history and DOM for automatic event detection.
    const frame = doc.createElement('iframe');
    frame.className = 'analytics-transport';
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.title = 'Analytics transport';
    frame.referrerPolicy = 'no-referrer';
    frame.src = '/analytics-frame.html';
    frame.addEventListener('load', () => {
      if (!active()) {
        frame.remove();
        status = 'idle';
        sentPath = null;
        return;
      }
      loadTag(frame.contentWindow);
    }, { once: true });
    try { doc.body.appendChild(frame); } catch { failTag(); }
  }

  function queueConfiguration() {
    command('consent', 'default', consentState('denied'));
    command('consent', 'update', consentState('granted'));
    settings({ ...tagOptions, ...latestContext });
    command('js', new Date());
    command('config', config.id, { ...tagOptions, ...(config.debug && { debug_mode: true }) });
  }

  function flushPending() {
    const queued = pending;
    pending = [];
    queued.forEach(send);
  }

  function deliver(name, payload) {
    if (!active() || !latestContext) return false;
    const event = { name, payload, context: latestContext, generation: epoch };
    if (status !== 'loaded') {
      if (pending.length < 64) pending.push(event);
    } else queueMicrotask(() => send(event));
    return true;
  }

  function pageView() {
    if (!config) return;
    if (!page) {
      sentPath = null;
      latestContext = null;
      return;
    }
    if (!active() || sentPath === page.page_path) return;
    latestContext = {
      ...page,
      page_referrer: previousLocation || analyticsReferrer(doc.referrer, view.location.origin),
    };
    sentPath = page.page_path;
    previousLocation = new URL(page.page_path, view.location.origin).href;
    if (status === 'loaded') settings(latestContext);
    deliver('page_view', {});
    if (status === 'idle') initialize();
  }

  function clearCookies() {
    try {
      const host = view.location.hostname;
      const domain = host === 'rzeczko.com' || host.endsWith('.rzeczko.com') ? 'rzeczko.com' : host;
      for (const item of doc.cookie.split(';')) {
        const name = item.split('=')[0].trim();
        if (!/^_ga(?:_[A-Z0-9]+)?$/.test(name)) continue;
        doc.cookie = name + '=; Max-Age=0; Path=/';
        doc.cookie = name + '=; Max-Age=0; Path=/; Domain=' + domain;
      }
    } catch { /* Cookies can be inaccessible under browser privacy settings. */ }
  }

  function applyDecision() {
    const before = decision;
    const wasPermitted = permitted;
    decision = analyticsDecision({ policy, preference, privacySignal: browserPrivacySignal(view) });
    permitted = decision === 'accepted' || decision === 'regional_default';
    view[disableKey] = transport[disableKey] = !active();

    if (wasPermitted !== permitted) {
      epoch++;
      if (configured) command('consent', 'update', consentState(permitted ? 'granted' : 'denied'));
      if (!permitted) {
        pending = [];
        sentPath = null;
        previousLocation = '';
        latestContext = null;
      }
    }

    if (!permitted && (wasPermitted || ['privacy_signal', 'disabled', 'rejected'].includes(decision))) {
      if (before !== decision) clearCookies();
    }
    if (active()) pageView();
    if (before !== decision) listeners.forEach(listener => listener());
  }

  async function refreshPolicy() {
    if (!lookupPolicy || checking) return;
    checking = true;
    if (pending.some(event => event.name === 'page_view')) sentPath = null;
    pending = [];
    view[disableKey] = transport[disableKey] = true;

    let next;
    try { next = await lookupPolicy(view); } catch { next = 'unknown'; }
    if (next === 'opt_out_permitted' && !preference && !canSavePreference(view)) next = 'consent_required';
    if (next !== 'unknown' || !['disabled', 'privacy_signal'].includes(policy)) policy = next;
    checking = false;
    checkedAt = Date.now();
    applyDecision();
  }

  function changePreference(next, persist = true) {
    if (!config || preference === next || !['accepted', 'rejected'].includes(next)) return;
    if (persist && ['disabled', 'privacy_signal'].includes(decision)) return;
    preference = next;
    if (persist) {
      try { view.localStorage.setItem(preferenceKey, next); } catch { /* Keep this document’s preference. */ }
    }
    applyDecision();
  }

  function track(name, params = {}, generation = token()) {
    if (generation === null || generation !== token()) return false;
    const payload = validateEvent(name, params);
    return payload !== null && deliver(name, payload);
  }

  return {
    available: !!config,
    preference: () => preference,
    decision: () => decision,
    subscribe: listener => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    changePreference,
    token,
    observeRoute(location) {
      if (!config) return;
      page = analyticsPage(location, view.location.origin);
      if (lookupPolicy && !checkedAt) void refreshPolicy();
      else pageView();
    },
    track,
    once(scope, key, name, params, generation = token()) {
      if (scope.has(key)) return false;
      // Mark the action even without consent so a repeated callback cannot replay it.
      scope.add(key);
      return track(name, params, generation);
    },
  };
}

const browser = typeof window === 'undefined' ? null : window;
export const analytics = createAnalytics(browser, analyticsConfig(import.meta.env, browser?.location));
