import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { analytics } from '../services/analyticsService.js';
import './analytics.css';

const settingsId = 'analytics-settings';
export const analyticsSettingsPath = '/privacy#' + settingsId;
const consentPrompt = 'Allow optional Google Analytics to help improve the cinematic and gameplay experience. You can change your preference at any time.';

const descriptions = {
  pending: 'Checking analytics settings.',
  consent_required: 'Analytics are disabled. Turn on Google Analytics to allow collection.',
  regional_default: 'Optional usage analytics are enabled. You can disable analytics at any time.',
  accepted: 'Analytics are enabled.',
  rejected: 'Analytics are disabled.',
  privacy_signal: 'Analytics are disabled because your browser sends a privacy signal.',
  disabled: 'Analytics collection is currently disabled.',
};

export function AnalyticsPreferences({ inline = false, compact = false }) {
  const currentDecision = useSyncExternalStore(analytics.subscribe, analytics.decision);
  const decision = analytics.available ? currentDecision : 'disabled';
  const { hash, key } = useLocation();
  const heading = useRef(null);
  useEffect(() => {
    if (inline && hash === '#' + settingsId) heading.current?.focus();
  }, [inline, hash, key]);

  if (inline) {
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
    </section>;
  }

  if (decision !== 'consent_required') return null;

  return <aside className="analytics-preferences" data-analytics-compact={compact || undefined} aria-label="Analytics preferences">
    <div className="analytics-panel">
      <p role="status">{consentPrompt}</p>
      <div className="analytics-choices">
        <button type="button" onClick={() => analytics.changePreference('accepted')}>Accept Analytics</button>
        <button type="button" onClick={() => analytics.changePreference('rejected')}>Reject Analytics</button>
      </div>
      <Link to="/privacy" aria-label="Privacy notice">Privacy</Link>
    </div>
  </aside>;
}
