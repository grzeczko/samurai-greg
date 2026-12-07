import { analytics } from '../services/analyticsService.js';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Medal, Timer, Trophy } from 'lucide-react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { fetchChronicle, formatCodices, formatCompletionDate } from '../services/highScoreService.js';
import QuestEntryLink from './QuestEntryLink.jsx';
import ScoreDevice from './ScoreDevice.jsx';
import { DEVICE_FILTERS } from './scoreDeviceOptions.js';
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
    <ScoreDevice type={entry.device_type} />
    <p className="chronicle-time">{entry.completion_time_display}</p>
    <p className="chronicle-spotlight__details">
      {entry.total_codexes > 0 && <span>{formatCodices(entry)} codices</span>}
      <time dateTime={entry.completed_at}>{formatCompletionDate(entry.completed_at)}</time>
    </p>
  </li>;
}

function ChronicleResults({ device, hash }) {
  const [entries, setEntries] = useState([]);
  const [statistics, setStatistics] = useState(null);
  const [nextPage, setNextPage] = useState(null);
  const [request, setRequest] = useState({ page: 1 });
  const [result, setResult] = useState(null);
  const loading = request !== result?.request;
  const error = loading ? false : result?.error;
  const loadingFirstPage = loading && request.page === 1;

  useEffect(() => {
    const controller = new AbortController();

    fetchChronicle(request.page, controller.signal, device.value)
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
  }, [device.value, request]);

  useEffect(() => {
    if (!hash || window.location.hash !== hash) return;
    const entry = document.getElementById(hash.slice(1));
    entry?.scrollIntoView({ block: 'center' });
  }, [entries, hash]);

  if (loadingFirstPage) return <p className="chronicle-status chronicle-body--loading" role="status">Loading rankings…</p>;

  return <>
    {statistics && (device.value || entries.length > 0) && <dl className="chronicle-stats" aria-label="Hall of Fame statistics">
      <div><dt><Trophy size={15} aria-hidden="true" /> Recorded runs</dt><dd>{statistics.recorded_runs.toLocaleString()}</dd></div>
      <div><dt><Timer size={15} aria-hidden="true" /> Fastest time</dt><dd>{statistics.fastest_time ?? '—'}</dd></div>
      <div><dt><BookOpen size={15} aria-hidden="true" /> Perfect collections</dt><dd>{statistics.perfect_collections.toLocaleString()}</dd></div>
    </dl>}

    {entries.length > 0 && <section className="chronicle-honors" aria-labelledby="chronicle-honors">
      <h2 id="chronicle-honors">The Highest Honors{device.value && ` · ${device.label}`}</h2>
      <ol className="chronicle-spotlights">
        {entries.slice(0, 3).map(entry => <Spotlight key={entry.id} entry={entry} />)}
      </ol>
    </section>}

    <section className="chronicle-rankings" aria-labelledby="chronicle-rankings">
      <header>
        <h2 id="chronicle-rankings">{device.value ? device.label : 'Overall'} Quest Rankings</h2>
        <p>Ranked by fastest official time, measured through the defeat of the Demon Samurai.</p>
      </header>

      {entries.length > 0 && <table className="chronicle-table">
        <thead>
          <tr>
            <th scope="col">Rank</th>
            <th scope="col">Warrior</th>
            <th scope="col" className="chronicle-table__location">Location</th>
            <th scope="col" className="chronicle-table__device">Device</th>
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
              <span className="chronicle-device--mobile"><ScoreDevice type={entry.device_type} /></span>
            </th>
            <td className="chronicle-table__location"><bdi className="chronicle-location">{entry.location || '—'}</bdi></td>
            <td className="chronicle-table__device"><ScoreDevice type={entry.device_type} /></td>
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
      {!loading && !error && entries.length === 0 && <p className="chronicle-status" role="status">
        {device.value ? `No recorded runs for ${device.label}.` : 'The chronicle awaits its first recorded warrior.'}
      </p>}
      {!loading && !error && nextPage && <div className="chronicle-status">
        <button className="chronicle-button" type="button" onClick={() => setRequest({ page: nextPage })}>Load more rankings</button>
      </div>}
    </section>
  </>;
}

export default function HallOfFamePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const device = DEVICE_FILTERS.find(option => option.value === searchParams.get('device')) ?? DEVICE_FILTERS[0];
  const { hash } = useLocation();
  const main = useRef(null);

  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0);
      main.current?.focus({ preventScroll: true });
    }
  }, [hash]);

  const lastView = useRef(null);
  useEffect(() => {
    if (lastView.current === device.value) return;
    lastView.current = device.value;
    analytics.track('leaderboard_view', { leaderboard_view: 'chronicle', selected_device: device.value || 'all' });
  }, [device.value]);

  function selectDevice(value) {
    if (value === device.value) return;
    analytics.track('leaderboard_filter', { selected_device: value || 'all' });
    const params = new URLSearchParams(searchParams);
    if (value) params.set('device', value);
    else params.delete('device');
    setSearchParams(params, { preventScrollReset: true });
  }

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

    <div className="chronicle-body">
      <div className="chronicle-filters" role="group" aria-label="Filter rankings by device">
        {DEVICE_FILTERS.map(({ value, label, Icon }) => <button key={value} type="button"
          className="chronicle-filter" aria-pressed={value === device.value} onClick={() => selectDevice(value)}>
          <Icon size={17} aria-hidden="true" />{label}
        </button>)}
      </div>
      <ChronicleResults key={device.value} device={device} hash={hash} />
      <section className="chronicle-invitation" aria-labelledby="chronicle-invitation">
        <h2 id="chronicle-invitation">Will your name be remembered?</h2>
        <p>The Demon Samurai awaits.</p>
        <QuestEntryLink className="chronicle-button chronicle-button--primary">
          Begin your quest <ArrowRight size={17} aria-hidden="true" />
        </QuestEntryLink>
      </section>
    </div>
  </main>;
}
