import { useEffect, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Medal, Timer, Trophy } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { fetchChronicle, formatCodices, formatCompletionDate } from '../services/highScoreService.js';
import QuestEntryLink from './QuestEntryLink.jsx';
import './hall-of-fame.css';

const placements = ['First place', 'Second place', 'Third place'];

function Spotlight({ entry }) {
  const Award = entry.rank === 1 ? Trophy : Medal;

  return <li className={`chronicle-spotlight chronicle-spotlight--${entry.rank}`}>
    <div className="chronicle-spotlight__corners" aria-hidden="true" />
    <Award size={30} strokeWidth={1.4} aria-hidden="true" />
    <p className="chronicle-label">{placements[entry.rank - 1]}</p>
    <h3>{entry.player_name}</h3>
    {entry.location && <bdi className="chronicle-location">{entry.location}</bdi>}
    <p className="chronicle-time">{entry.completion_time_display}</p>
    <p className="chronicle-spotlight__details">
      {entry.total_codexes > 0 && <span>{formatCodices(entry)} codices</span>}
      <time dateTime={entry.completed_at}>{formatCompletionDate(entry.completed_at)}</time>
    </p>
  </li>;
}

export default function HallOfFamePage() {
  const [entries, setEntries] = useState([]);
  const [statistics, setStatistics] = useState(null);
  const [nextPage, setNextPage] = useState(null);
  const [request, setRequest] = useState({ page: 1 });
  const [result, setResult] = useState(null);
  const { hash } = useLocation();
  const main = useRef(null);
  const loading = request !== result?.request;
  const error = loading ? false : result?.error;
  const loadingFirstPage = loading && request.page === 1;

  useEffect(() => {
    const controller = new AbortController();

    fetchChronicle(request.page, controller.signal)
      .then(payload => {
        if (controller.signal.aborted) return;
        setEntries(previous => {
          if (request.page === 1) return payload.scores;
          const shown = new Set(previous.map(entry => entry.id));
          return [...previous, ...payload.scores.filter(entry => !shown.has(entry.id))];
        });
        if (request.page === 1) setStatistics(payload.statistics);
        setNextPage(payload.next_page);
        setResult({ request });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ request, error: true });
      });

    return () => controller.abort();
  }, [request]);

  useEffect(() => {
    if (!hash || window.location.hash !== hash) return;
    const entry = document.getElementById(hash.slice(1));
    entry?.scrollIntoView({ block: 'center' });
  }, [entries, hash]);

  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0);
      main.current?.focus({ preventScroll: true });
    }
  }, [hash]);

  return <main className="chronicle" ref={main} tabIndex={-1}>
    <section className="chronicle-hero" aria-labelledby="chronicle-title">
      <div className="chronicle-hero__frame">
        <div className="chronicle-hero__crest" aria-hidden="true"><Trophy size={25} strokeWidth={1.4} /></div>
        <p className="chronicle-label">The Eternal Chronicle</p>
        <h1 id="chronicle-title">Hall of Fame</h1>
        <p className="chronicle-hero__subtitle">Their courage earned them a place in legend.</p>
        <p className="chronicle-hero__description">Honoring the warriors who defeated the Demon Samurai and recovered the Golden Résumé.</p>
      </div>
    </section>

    {loadingFirstPage ? <div className="chronicle-body chronicle-body--loading">
      <p className="chronicle-status" role="status">Loading rankings…</p>
    </div> : <div className="chronicle-body">
      {statistics && entries.length > 0 && <dl className="chronicle-stats" aria-label="Hall of Fame statistics">
        <div><dt><Trophy size={15} aria-hidden="true" /> Recorded runs</dt><dd>{statistics.recorded_runs.toLocaleString()}</dd></div>
        <div><dt><Timer size={15} aria-hidden="true" /> Fastest time</dt><dd>{statistics.fastest_time}</dd></div>
        <div><dt><BookOpen size={15} aria-hidden="true" /> Perfect collections</dt><dd>{statistics.perfect_collections.toLocaleString()}</dd></div>
      </dl>}

      {entries.length > 0 && <section className="chronicle-honors" aria-labelledby="chronicle-honors">
        <h2 id="chronicle-honors">The Highest Honors</h2>
        <ol className="chronicle-spotlights">
          {entries.slice(0, 3).map(entry => <Spotlight key={entry.id} entry={entry} />)}
        </ol>
      </section>}

      <section className="chronicle-rankings" aria-labelledby="chronicle-rankings">
        <header>
          <h2 id="chronicle-rankings">Quest Rankings</h2>
          <p>Ranked by fastest official time, measured through the defeat of the Demon Samurai.</p>
        </header>

        {entries.length > 0 && <table className="chronicle-table">
          <thead>
            <tr>
              <th scope="col">Rank</th>
              <th scope="col">Warrior</th>
              <th scope="col" className="chronicle-table__location">Location</th>
              <th scope="col" className="chronicle-table__time">Time</th>
              <th scope="col" className="chronicle-table__codices">Codices</th>
              <th scope="col" className="chronicle-table__completed">Completed</th>
            </tr>
          </thead>
          <tbody>
            {entries.map(entry => <tr id={`run-${entry.id}`} key={entry.id} className={hash === `#run-${entry.id}` ? 'chronicle-table__highlight' : undefined}>
              <td>#{entry.rank}</td>
              <th scope="row">
                <bdi>{entry.player_name}</bdi>
                {entry.location && <bdi className="chronicle-location chronicle-location--mobile">{entry.location}</bdi>}
              </th>
              <td className="chronicle-table__location"><bdi className="chronicle-location">{entry.location || '—'}</bdi></td>
              <td className="chronicle-table__time">{entry.completion_time_display}</td>
              <td>{formatCodices(entry)}</td>
              <td><time dateTime={entry.completed_at}>{formatCompletionDate(entry.completed_at)}</time></td>
            </tr>)}
          </tbody>
        </table>}

        {loading && <p className="chronicle-status" role="status">Loading rankings…</p>}
        {error && <div className="chronicle-status">
          <p role="alert">The rankings could not be loaded.</p>
          <button className="chronicle-button" type="button" onClick={() => setRequest({ page: request.page })}>Try again</button>
        </div>}
        {!loading && !error && entries.length === 0 && <p className="chronicle-status">The chronicle awaits its first recorded warrior.</p>}
        {!loading && !error && nextPage && <div className="chronicle-status">
          <button className="chronicle-button" type="button" onClick={() => setRequest({ page: nextPage })}>Load more rankings</button>
        </div>}
      </section>

      <section className="chronicle-invitation" aria-labelledby="chronicle-invitation">
        <h2 id="chronicle-invitation">Will your name be remembered?</h2>
        <p>The Demon Samurai awaits.</p>
        <QuestEntryLink className="chronicle-button chronicle-button--primary">
          Begin your quest <ArrowRight size={17} aria-hidden="true" />
        </QuestEntryLink>
      </section>
    </div>}
  </main>;
}
