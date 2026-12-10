export const mockTagScript = `
  const queue = window.dataLayer;
  const push = queue.push.bind(queue);
  const receive = command => {
    if (command[0] === 'config' && !window['ga-disable-' + command[1]]) {
      document.cookie = '_ga=fixture; Path=/';
    }
    if (command[0] === 'event' && !window['ga-disable-' + command[2].send_to]) {
      void fetch('/__analytics-test/collect', {
        method: 'POST',
        keepalive: true,
        body: JSON.stringify({ name: command[1], params: command[2] }),
      }).catch(() => {});
    }
  };
  queue.forEach(receive);
  queue.push = command => {
    push(command);
    receive(command);
    return queue.length;
  };
`;

export async function interceptAnalytics(page, { blocked = false, networkFailure = false, policy = 'consent_required' } = {}) {
  const payloads = [];
  const tagRequests = [];
  const external = [];
  await page.route(/https?:\/\/[^/]*(?:google-analytics\.com|googletagmanager\.com|doubleclick\.net)\//, route => {
    external.push(route.request().url());
    return route.abort();
  });
  await page.route('**/api/privacy-policy', route => typeof policy === 'function'
    ? policy(route)
    : route.fulfill({ json: { analytics_policy: policy, policy_version: '1' } }));
  await page.route('**/__analytics-test/gtag.js', route => {
    tagRequests.push(route.request().url());
    return blocked ? route.abort('blockedbyclient') : route.fulfill({
      status: 200, contentType: 'application/javascript', body: mockTagScript,
    });
  });
  await page.route('**/__analytics-test/collect', route => {
    payloads.push(route.request().postDataJSON());
    return networkFailure ? route.abort('failed') : route.fulfill({ status: 204 });
  });
  return {
    payloads, tagRequests, external,
    events: name => payloads.filter(payload => payload.name === name).map(payload => payload.params),
  };
}

export function restoreAnalyticsPreference(page, preference) {
  return page.addInitScript(choice => {
    if (localStorage.getItem('samurai-greg-analytics') === null) {
      localStorage.setItem('samurai-greg-analytics', choice);
    }
  }, preference);
}
