import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { analytics } from '../services/analyticsService.js';
import './analytics.css';

const settingsId = 'analytics-settings';
export const analyticsSettingsPath = '/privacy#' + settingsId;

const descriptions = {
  pending: 'Checking analytics settings.',
  consent_required: 'Allow optional Google Analytics to help improve the cinematic and gameplay experience. You can change your preference at any time.',
  regional_default: 'Optional usage analytics are enabled. You can disable analytics at any time.',
  accepted: 'Analytics are enabled.',
  rejected: 'Analytics are disabled.',
  privacy_signal: 'Analytics are disabled because your browser sends a privacy signal.',
  disabled: 'Analytics collection is currently disabled.',
};

function Choices({ decision, onChoose }) {
  if (['pending', 'disabled', 'privacy_signal'].includes(decision)) return null;
  return <div className="analytics-choices">
    {decision !== 'regional_default' && <button type="button" onClick={() => onChoose('accepted')}>Accept Analytics</button>}
    <button type="button" onClick={() => onChoose('rejected')}>
      {decision === 'regional_default' ? 'Disable Analytics' : 'Reject Analytics'}
    </button>
  </div>;
}

export function AnalyticsPreferences({ inline = false, compact = false }) {
  const decision = useSyncExternalStore(analytics.subscribe, analytics.decision);
  const { hash, key } = useLocation();
  const heading = useRef(null);
  useEffect(() => {
    if (inline && hash === '#' + settingsId) heading.current?.focus();
  }, [inline, hash, key]);
  if (!analytics.available) return null;

  if (inline) return <section className="analytics-inline" aria-labelledby={settingsId}>
    <h2 id={settingsId} ref={heading} tabIndex={-1}>Analytics preferences</h2>
    <p role="status">{descriptions[decision]}</p>
    <Choices decision={decision} onChoose={analytics.changePreference} />
  </section>;

  if (decision !== 'consent_required') return null;

  return <aside className="analytics-preferences" data-analytics-compact={compact || undefined} aria-label="Analytics preferences">
    <div className="analytics-panel">
      <p role="status">{descriptions.consent_required}</p>
      <Choices decision={decision} onChoose={analytics.changePreference} />
      <Link to="/privacy" aria-label="Privacy notice">Privacy</Link>
    </div>
  </aside>;
}
