import { recognition } from '../data/recognition.js';

const publicationDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' });

export default function PortfolioRecognition() {
  return (
    <section className="portfolio-recognition" aria-labelledby="recognition-heading">
      <h2 id="recognition-heading">Featured In</h2>
      <ul>
        {recognition.map(entry => (
          <li key={entry.url}>
            <div className="recognition-byline">
              <span>{entry.publication}</span>
              <time dateTime={entry.publishedOn}>{publicationDate.format(new Date(entry.publishedOn))}</time>
            </div>
            <a href={entry.url}>{entry.title}</a>
            <p>{entry.description}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
