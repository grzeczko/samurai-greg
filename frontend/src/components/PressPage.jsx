import { trackPress } from '../analytics/portfolio.js';
import { useEffect, useRef } from 'react';
import { pressPage } from '../data/pressPage.js';
import { recognitionByDate, formatPublicationDate } from '../data/recognition.js';

export default function PressPage() {
  const heading = useRef(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    heading.current.focus({ preventScroll: true });
  }, []);

  return (
    <main className="press-page">
      <header className="press-heading">
        <h1 ref={heading} tabIndex={-1}>{pressPage.heading}</h1>
        <p>{pressPage.description}</p>
      </header>
      <ul className="press-entries">
        {recognitionByDate.map((entry, index) => (
          <li key={entry.url}>
            <article className="press-entry">
              {entry.image && <img src={entry.image.src} alt={entry.image.alt} width={entry.image.width} height={entry.image.height} decoding="async" fetchPriority={index === 0 ? 'high' : undefined} loading={index === 0 ? undefined : 'lazy'} />}
              <div className="press-entry-copy">
                <div className="press-byline">
                  <span>{entry.publication}</span>
                  {entry.publishedOn && <time dateTime={entry.publishedOn}>{formatPublicationDate(entry.publishedOn)}</time>}
                  {entry.category && <span>{entry.category}</span>}
                </div>
                <h2>{entry.title}</h2>
                <p>{entry.description}</p>
                <a className="press-article-link" href={entry.url} onClick={() => trackPress(entry)}>
                  Read Full Article <span aria-hidden="true">↗</span>
                  <span className="sr-only"> on {entry.publication || entry.title}</span>
                </a>
              </div>
            </article>
          </li>
        ))}
      </ul>
    </main>
  );
}
