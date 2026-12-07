import { Link } from 'react-router-dom';
import { privacySections } from '../data/privacyNotice.js';
import { AnalyticsPreferences } from '../analytics/AnalyticsPreferences.jsx';

export default function PrivacyPage() {
  return <main className="privacy-page">
    <h1>Privacy notice</h1>
    {privacySections.map(({ heading, text }) => <section key={heading}>
      <h2>{heading}</h2>
      <p>{text}</p>
    </section>)}
    <section>
      <h2>Privacy questions</h2>
      <p><Link to="/contact">Contact Gregory Rzeczko</Link> with questions about this notice or your data.</p>
    </section>
    <AnalyticsPreferences inline />
  </main>;
}
