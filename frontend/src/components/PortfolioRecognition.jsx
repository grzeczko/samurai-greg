import { Link } from 'react-router-dom';
import { recognitionByDate, formatPublicationDate } from '../data/recognition.js';

export default function PortfolioRecognition() {
  return (
    <section className="portfolio-recognition" aria-labelledby="recognition-heading">
      <h2 id="recognition-heading">Featured In</h2>
      <ul>
        {recognitionByDate.slice(0, 1).map(entry => (
          <li key={entry.url}>
            <div className="recognition-byline">
              <span>{entry.publication}</span>
              {entry.publishedOn && <time dateTime={entry.publishedOn}>{formatPublicationDate(entry.publishedOn)}</time>}
            </div>
            <a href={entry.url}>{entry.title}</a>
          </li>
        ))}
      </ul>
      <Link className="recognition-more" to="/press">View Press &amp; Recognition</Link>
    </section>
  );
}
