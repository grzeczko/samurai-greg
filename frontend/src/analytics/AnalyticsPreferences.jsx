import { useRef, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { analytics } from '../services/analyticsService.js';
import './analytics.css';

function Choices({ onChoose }) {
  return <div className="analytics-choices">
    <button type="button" onClick={() => onChoose('accepted')}>Accept Analytics</button>
    <button type="button" onClick={() => onChoose('rejected')}>Reject Analytics</button>
  </div>;
}

export function AnalyticsPreferences({ inline = false, compact = false }) {
  const preference = useSyncExternalStore(analytics.subscribe, analytics.preference);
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
    <p role="status">{preference === 'accepted' ? 'Analytics are enabled.' : 'Analytics are disabled.'}</p>
    <Choices onChoose={choose} />
  </section>;

  const open = expanded || preference === null;
  return <aside className="analytics-preferences" data-analytics-compact={compact || undefined} aria-label="Analytics preferences">
    <button ref={trigger} type="button" className="analytics-trigger"
      aria-expanded={open} aria-controls={open ? 'analytics-choice-panel' : undefined}
      onClick={() => setExpanded(value => !value)} hidden={preference === null}>
      Analytics preferences
    </button>
    {open && <div id="analytics-choice-panel" className="analytics-panel">
      <p>Allow optional Google Analytics to help improve the site. You can change your preference at any time.</p>
      <Choices onChoose={choose} />
      <Link to="/privacy" aria-label="Privacy notice" onClick={() => setExpanded(false)}>Privacy</Link>
    </div>}
  </aside>;
}
