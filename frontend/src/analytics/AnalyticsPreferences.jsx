import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router-dom';
import { analytics } from '../services/analyticsService.js';
import './analytics.css';

const settingsId = 'analytics-settings';
export const analyticsSettingsPath = '/privacy#' + settingsId;

const descriptions = {
  pending: 'Checking analytics settings.',
  consent_required: 'You haven’t made a choice. Analytics are off until you turn them on.',
  regional_default: 'Optional usage analytics are enabled. You can disable analytics at any time.',
  accepted: 'Analytics are enabled.',
  rejected: 'Analytics are disabled.',
  privacy_signal: 'Analytics are disabled because your browser sends a privacy signal.',
  disabled: 'Analytics collection is currently disabled.',
};

export function AnalyticsPreferences() {
  const currentDecision = useSyncExternalStore(analytics.subscribe, analytics.decision);
  const decision = analytics.available ? currentDecision : 'disabled';
  const { hash, key } = useLocation();
  const heading = useRef(null);
  useEffect(() => {
    if (hash === '#' + settingsId) heading.current?.focus();
  }, [hash, key]);

  const enabled = decision === 'accepted' || decision === 'regional_default';
  const locked = ['pending', 'disabled', 'privacy_signal'].includes(decision);
  return <section className="analytics-inline" aria-labelledby={settingsId}>
    <h2 id={settingsId} ref={heading} tabIndex={-1}>Analytics preferences</h2>
    <button
      type="button"
      className="analytics-switch"
      role="switch"
      aria-checked={enabled}
      aria-describedby="analytics-status"
      disabled={locked}
      onClick={() => analytics.changePreference(enabled ? 'rejected' : 'accepted')}
    >
      Google Analytics
      <span className="analytics-switch-track" aria-hidden="true" />
    </button>
    <p id="analytics-status" role="status">{descriptions[decision]}</p>
    {decision === 'consent_required' &&
      <button type="button" className="analytics-keep-off" onClick={() => {
        analytics.changePreference('rejected');
        heading.current?.focus();
      }}>
        Keep analytics off
      </button>
    }
  </section>;
}
