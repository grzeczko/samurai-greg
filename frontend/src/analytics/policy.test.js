import { describe, expect, it, vi } from 'vitest';
import { analyticsDecision, browserPrivacySignal, fetchAnalyticsPolicy } from './policy.js';

describe('analytics policy decisions', () => {
  it.each([
    ['opt_out_permitted', null, false, 'regional_default'],
    ['opt_out_permitted', 'rejected', false, 'rejected'],
    ['opt_out_permitted', 'accepted', true, 'privacy_signal'],
    ['privacy_signal', 'accepted', false, 'privacy_signal'],
    ['disabled', 'accepted', false, 'disabled'],
    ['unknown', 'accepted', false, 'accepted'],
    ['consent_required', 'accepted', false, 'accepted'],
    ['consent_required', null, false, 'consent_required'],
    ['unknown', null, false, 'consent_required'],
    ['pending', 'accepted', false, 'pending'],
  ])('applies precedence for %s, preference %s, browser signal %s', (policy, preference, privacySignal, expected) => {
    expect(analyticsDecision({ policy, preference, privacySignal })).toBe(expected);
  });

  it('honors GPC and voluntary DNT independently', () => {
    expect(browserPrivacySignal({ navigator: { globalPrivacyControl: true, doNotTrack: '0' } })).toBe(true);
    expect(browserPrivacySignal({ doNotTrack: '1' })).toBe(true);
    expect(browserPrivacySignal({ navigator: { doNotTrack: '1' } })).toBe(true);
    expect(browserPrivacySignal({ navigator: { globalPrivacyControl: false, doNotTrack: '0' } })).toBe(false);
  });
});

describe('same-origin resolution', () => {
  it.each(['1', '2'])('accepts a versioned policy response with no identifying request inputs (%s)', async version => {
    const fetch = vi.fn(async () => ({ ok: true, json: async () => ({
      analytics_policy: 'opt_out_permitted', policy_version: version,
    }) }));
    expect(await fetchAnalyticsPolicy({ fetch })).toBe('opt_out_permitted');
    expect(fetch).toHaveBeenCalledWith('/api/privacy-policy', expect.objectContaining({
      method: 'POST', credentials: 'omit', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer',
    }));
    expect(fetch.mock.calls[0][1]).not.toHaveProperty('body');
  });

  it.each([null, {}, { analytics_policy: 'opt_out_permitted' }, { analytics_policy: 'unsupported', policy_version: '1' }])(
    'treats malformed policy %j as unknown', async result => {
      expect(await fetchAnalyticsPolicy({ fetch: async () => ({ ok: true, json: async () => result }) })).toBe('unknown');
    },
  );

  it('fails closed for a rejected lookup, invalid JSON and a stalled response body', async () => {
    const fail = async () => { throw new Error('request failed'); };
    expect(await fetchAnalyticsPolicy({ fetch: fail })).toBe('unknown');
    expect(await fetchAnalyticsPolicy({ fetch: async () => ({ ok: true, json: fail }) })).toBe('unknown');
    const fetch = vi.fn(async () => ({ ok: true, json: () => new Promise(() => {}) }));
    expect(await fetchAnalyticsPolicy({ fetch }, 10)).toBe('unknown');
    expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
  });
});
