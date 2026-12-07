import { useRef, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { analytics } from '../services/analyticsService.js';
import './analytics.css';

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
  const [expanded, setExpanded] = useState(false);
  const trigger = useRef(null);
  if (!analytics.available) return null;

  const choose = next => {
    analytics.changePreference(next);
    if (!inline) {
      setExpanded(false);
      requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
    }
  };
  if (inline) return <section className="analytics-inline" aria-labelledby="analytics-settings">
    <h2 id="analytics-settings">Analytics preferences</h2>
    <p role="status">{descriptions[decision]}</p>
    <Choices decision={decision} onChoose={choose} />
  </section>;

  const showPrompt = decision === 'consent_required';
  const open = expanded || showPrompt;
  return <aside className="analytics-preferences" data-analytics-compact={compact || undefined} aria-label="Analytics preferences">
    <button ref={trigger} type="button" className="analytics-trigger"
      aria-expanded={open} aria-controls={open ? 'analytics-choice-panel' : undefined}
      onClick={() => setExpanded(value => !value)} hidden={showPrompt}>
      Analytics preferences
    </button>
    {open && <div id="analytics-choice-panel" className="analytics-panel" data-analytics-expanded={!showPrompt || undefined}>
      <p role="status">{descriptions[decision]}</p>
      <Choices decision={decision} onChoose={choose} />
      <Link to="/privacy" aria-label="Privacy notice" onClick={() => setExpanded(false)}>Privacy</Link>
    </div>}
  </aside>;
}
