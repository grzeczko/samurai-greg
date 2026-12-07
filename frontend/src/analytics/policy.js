const policies = new Set(['opt_out_permitted', 'consent_required', 'unknown']);

export function analyticsDecision({ policy, preference, privacySignal }) {
  if (policy === 'disabled') return 'disabled';
  if (privacySignal || policy === 'privacy_signal') return 'privacy_signal';
  if (preference === 'rejected') return 'rejected';
  if (policy === 'pending') return 'pending';
  if (preference === 'accepted') return 'accepted';
  return policy === 'opt_out_permitted' ? 'regional_default' : 'consent_required';
}

export function browserPrivacySignal(view) {
  return view.navigator?.globalPrivacyControl === true ||
    [view.navigator?.doNotTrack, view.doNotTrack].some(value => value === '1' || value === 'yes');
}

export async function fetchAnalyticsPolicy(view, timeout = 1000) {
  const controller = new AbortController();
  let timer;
  try {
    const response = await Promise.race([
      (async () => {
        const result = await view.fetch('/api/privacy-policy', {
          method: 'POST',
          cache: 'no-store',
          credentials: 'omit',
          redirect: 'error',
          referrerPolicy: 'no-referrer',
          signal: controller.signal,
        });
        return result.ok ? result.json() : null;
      })(),
      new Promise(resolve => {
        timer = setTimeout(() => {
          resolve(null);
          controller.abort();
        }, timeout);
      }),
    ]);
    if (['disabled', 'privacy_signal'].includes(response?.analytics_policy)) return response.analytics_policy;
    if (policies.has(response?.analytics_policy) && /^\d{1,8}$/.test(response?.policy_version ?? '') &&
        typeof response.policy_version === 'string') return response.analytics_policy;
  } catch { /* Use affirmative consent on lookup failure. */ }
  finally { clearTimeout(timer); }
  return 'unknown';
}
