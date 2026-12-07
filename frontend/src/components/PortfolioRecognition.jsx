import { trackPress } from '../analytics/portfolio.js';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { recognitionByDate, formatPublicationDate } from '../data/recognition.js';

export default function PortfolioRecognition() {
  const entry = recognitionByDate[0];
  return (
    <section className="portfolio-recognition" aria-labelledby="recognition-heading">
      <h2 id="recognition-heading">Featured In</h2>
      <div className="recognition-feature">
        <img src={entry.image.src} width={entry.image.width} height={entry.image.height}
          alt={entry.image.alt} loading="lazy" decoding="async" />
        <div>
          <div className="recognition-byline">
            <strong>{entry.publication}</strong>
            <time dateTime={entry.publishedOn}>{formatPublicationDate(entry.publishedOn)}</time>
          </div>
          <h3>{entry.title}</h3>
        </div>
      </div>
      <div className="recognition-actions">
        <a href={entry.url} onClick={() => trackPress(entry)}>Read the Feature <ArrowRight size={15} aria-hidden="true" /></a>
        <Link to="/press">View Press &amp; Recognition</Link>
      </div>
    </section>
  );
}
