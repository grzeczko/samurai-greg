import { trackProject } from '../analytics/portfolio.js';
import { analytics } from '../services/analyticsService.js';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen, BriefcaseBusiness, ChevronDown, Code2, Download, ExternalLink, FileText, RefreshCw,
  GraduationCap, Mail, Play, RotateCcw, Timer, Trophy,
} from 'lucide-react';
import { RESUME_FILES } from '../data/resumeFiles.js';
import { getPowerupTheme } from '../data/resumePowerups.js';
import HighScoresTable from './HighScoresTable.jsx';
import ScoreDevice from './ScoreDevice.jsx';
import { ShareAction } from './ShareQuestBar.jsx';
import '../parallax/fonts.css';
import './victory-screen.css';

function OverlayShell({ children }) {
  return (
    <div className="quest-overlay-shell absolute inset-0 z-20 flex items-center justify-center bg-slate-950/85 p-6 text-white backdrop-blur-sm">
      {children}
    </div>
  );
}

export function StartScreen({ onStart, title, subtitle }) {
  return (
    <OverlayShell>
      <div className="w-full max-w-2xl rounded-lg border border-cyan-300/40 bg-gray-900/95 px-8 py-10 text-center shadow-2xl">
        <p className="mb-3 text-sm font-bold uppercase tracking-widest text-cyan-300">
          Resume platformer
        </p>
        <h2 className="text-4xl font-bold leading-tight text-white">
          {title}
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-gray-300">
          {subtitle}
        </p>
        <button
          type="button"
          onClick={onStart}
          className="mt-8 inline-flex min-w-44 items-center justify-center gap-2 rounded-lg bg-cyan-300 px-8 py-4 text-base font-bold text-gray-950 shadow-lg transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200"
        >
          <Play size={18} aria-hidden="true" />
          Start Game
        </button>
        <p className="mx-auto mt-8 max-w-sm border-t border-white/10 pt-5 text-sm text-gray-400">
          Move with Arrow keys / WASD. Space jumps, Shift/K dashes, X/J swings, C/L throws, S/Down defends.
        </p>
      </div>
    </OverlayShell>
  );
}

const zones = [
  { id: 'education', name: 'Education Foundation', Icon: GraduationCap, accent: '#d8b4fe' },
  { id: 'skills', name: 'Core Technologies', Icon: Code2, accent: '#67e8f9' },
  { id: 'experience', name: 'Professional Experience', Icon: BriefcaseBusiness, accent: '#fda4af' },
  { id: 'earlier', name: 'Earlier Experience', Icon: BookOpen, accent: '#6ee7b7' },
  { id: 'achievements', name: 'Achievements & References', Icon: Trophy, accent: '#fcd34d' },
];

const rarityColor = {
  common: '#d0a27b', uncommon: '#cfca87', rare: '#9bc9f5', epic: '#c7a7f2', legendary: '#efc46b',
};

function Ornament() {
  return <div className="epilogue-ornament" aria-hidden="true"><span /></div>;
}

function VictoryHero({ codicesCollected, totalCodices, completionTime, rank, recorded }) {
  const hasRank = Number.isInteger(rank);
  return (
    <header className="victory-hero">
      <div className="victory-scene" aria-hidden="true"
        style={{ '--victory-temple-art': 'url("/parallax/assets/s6_06_temple_gate_stairs.webp")' }} />
      <div className="victory-hero-frame">
        <div className="victory-hero-copy">
          <p className="victory-eyebrow">The quest is complete</p>
          <h2 id="quest-victory-title">The Golden Résumé Reclaimed</h2>
          <p className="victory-narrative">The darkness has fallen. The legacy lives on.</p>
          <Ornament />
        </div>
        <div className="victory-art">
          <img src="/parallax/assets/s6_08_golden_resume.webp" width="241" height="288" alt="The recovered Golden Résumé scroll" />
        </div>
        <dl className="victory-stats" data-has-rank={hasRank}>
          <div>
            <dt><BookOpen aria-hidden="true" /> Codices recovered</dt>
            <dd>{codicesCollected}{totalCodices > 0 && <span> / {totalCodices}</span>}</dd>
          </div>
          <div>
            <dt><Timer aria-hidden="true" /> Official time</dt>
            <dd>{completionTime}</dd>
          </div>
          {hasRank && <div>
            <dt><Trophy aria-hidden="true" /> {recorded ? 'Hall of Fame rank' : 'Provisional rank'}</dt>
            <dd>#{rank}</dd>
          </div>}
        </dl>
      </div>
    </header>
  );
}

function VictoryHallOfFame({ completionTime, leaderboard, record, unranked, onRecordRun, onRefreshRankings, showForm, headingRef, formRef }) {
  const [playerName, setPlayerName] = useState('');
  const [location, setLocation] = useState('');
  const privacyId = useId();
  const success = useRef(null);
  const showLeaderboard = !leaderboard.loading && !leaderboard.error
    && (record.accepted || (leaderboard.checked && leaderboard.qualified === false));

  useEffect(() => {
    if (record.accepted) success.current?.focus();
  }, [record.accepted]);

  return (
    <section id="victory-hof" className="victory-hof" aria-labelledby="victory-hof-title">
      <div className="victory-section-heading">
        <Trophy aria-hidden="true" />
        <h3 id="victory-hof-title" ref={headingRef} tabIndex={-1}>Claim Your Place in History</h3>
      </div>
      <div role="status" className="victory-status">
        {unranked && <p>Diagnostic runs are unranked.</p>}
        {leaderboard.loading && <p>{record.accepted ? 'Refreshing the Hall of Fame rankings…' : 'Checking the Samurai Greg Hall of Fame…'}</p>}
        {leaderboard.checked && leaderboard.qualified === false &&
          <p>Your time fell outside the qualifying ranks. The quest is complete.</p>}
      </div>
      {leaderboard.error && <p role="alert" className="victory-error">{leaderboard.error}</p>}
      {!showForm && record.error && <p role="alert" className="victory-error">{record.error}</p>}
      {showForm && (
        <form ref={formRef} className="victory-form" onSubmit={event => {
          event.preventDefault();
          onRecordRun?.({ playerName, location });
        }}>
          <p className="victory-rank-copy">
            Your run currently ranks <strong>#{leaderboard.provisionalRank}</strong> in the Samurai Greg Hall of Fame.
          </p>
          <div className="victory-fields">
            <label>
              Display name
              <input value={playerName} onChange={event => setPlayerName(event.target.value)}
                maxLength={40} required autoComplete="name" />
            </label>
            <label>
              Location
              <input value={location} onChange={event => setLocation(event.target.value)}
                maxLength={60} required autoComplete="address-level2" />
            </label>
          </div>
          <p className="victory-privacy" id={privacyId}>
            Your display name, location and device category are public.
            We collect your IP at submission for private administration and abuse investigations.
          </p>
          {record.error && <p role="alert" className="victory-error">{record.error}</p>}
          <button type="submit" className="victory-button victory-button--primary" disabled={record.submitting} aria-describedby={privacyId}>
            <Trophy aria-hidden="true" /> {record.submitting ? 'Recording…' : 'Record My Run'}
          </button>
        </form>
      )}
      {record.accepted && (
        <div className="victory-success" ref={success} tabIndex={-1}>
          <p>{record.message || 'Your legend has been recorded.'}</p>
          <p>Rank #{record.rank} · {record.score?.completion_time_display || completionTime}</p>
          <ScoreDevice type={record.score?.device_type} />
        </div>
      )}
      {record.accepted && onRefreshRankings && (
        <button type="button" className="victory-button" onClick={onRefreshRankings}>
          <RefreshCw aria-hidden="true" /> Refresh Rankings
        </button>
      )}
      {showLeaderboard && <HighScoresTable scores={leaderboard.scores} compact recordedScore={record.score} />}
    </section>
  );
}

function codexDestination(value) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (['https:', 'http:'].includes(url.protocol)) return url.href;
  } catch {
    return undefined;
  }
}

function CodexEntry({ codex }) {
  const theme = getPowerupTheme(codex.iconKey);
  const title = codex.title || codex.label;
  const subtitle = codex.subtitle || codex.type;
  const detail = [...new Set([codex.description, codex.detail].filter(Boolean))];
  const bullets = [...new Set([...(codex.bullets ?? []), ...(codex.resumeBullets ?? [])])];
  const metadata = [...new Set([codex.category, codex.type, codex.dates].filter(value => value && value !== subtitle))];
  const destination = codexDestination(codex.url);

  return (
    <details className="victory-entry" onToggle={event => {
      if (event.currentTarget.open) analytics.track('codex_read', {
        codex_id: codex.id, codex_category: codex.zone, source_surface: 'victory_codex',
      });
    }}>
      <summary>
        <span className="victory-entry-icon" aria-hidden="true"
          style={{ '--icon-accent': theme.accent, '--rarity-accent': rarityColor[codex.rarity] }}>{theme.iconLabel}</span>
        <span><strong>{title}</strong>{subtitle && <small>{subtitle}</small>}</span>
        <ChevronDown className="victory-chevron" aria-hidden="true" />
      </summary>
      <div className="victory-entry-content">
        {metadata.length > 0 && <p className="victory-entry-meta">{metadata.join(' · ')}</p>}
        {detail.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
        {bullets.length > 0 && <ul>{bullets.map(bullet => <li key={bullet}>{bullet}</li>)}</ul>}
        {codex.technologies?.length > 0 && <p className="victory-entry-tech"><strong>Technologies studied</strong><br />
          {codex.technologies.join(', ')}
        </p>}
        {destination && <a href={destination} target="_blank" rel="noreferrer" className="victory-codex-link" onClick={() => trackProject(destination, 'victory_codex')}>
          <ExternalLink aria-hidden="true" /> {codex.urlLabel || `Visit ${title}`}
        </a>}
      </div>
    </details>
  );
}

function Codices({ collected }) {
  return (
    <section className="victory-codices" aria-labelledby="victory-codices-title">
      <div className="victory-section-heading">
        <BookOpen aria-hidden="true" />
        <h3 id="victory-codices-title">The Recovered Codices</h3>
      </div>
      <div className="victory-folios">
        {zones.map(({ id, name: zoneName, Icon, accent }) => {
          const codices = collected.filter(codex => codex.zone === id);
          if (!codices.length) return null;
          return (
            <details className="victory-folio" key={id} open={id === 'experience'} style={{ '--zone-accent': accent }}>
              <summary>
                <Icon className="victory-zone-icon" aria-hidden="true" />
                <span>{zoneName}</span>
                <small aria-label={`${codices.length} codices`}>{codices.length}</small>
                <ChevronDown className="victory-chevron" aria-hidden="true" />
              </summary>
              <div className="victory-entries">{codices.map(codex => <CodexEntry key={codex.id} codex={codex} />)}</div>
            </details>
          );
        })}
      </div>
    </section>
  );
}

function VictoryActions({ achievement, record, onPlayAgain }) {
  return (
    <nav className="victory-actions" aria-label="Victory actions">
      <Link className="victory-button victory-button--primary" to="/resume"><FileText aria-hidden="true" /> View Professional Résumé</Link>
      <div className="victory-secondary">
        {Object.entries(RESUME_FILES).map(([format, file]) => (
          <a key={format} className="victory-button" href={file.href} download={file.filename}
            onClick={() => analytics.track('resume_download', { file_format: format, source_surface: 'victory' })}>
            <Download aria-hidden="true" /> Download {format.toUpperCase()}
          </a>
        ))}
        {achievement && <ShareAction className="victory-button" achievement={achievement} />}
        <Link className="victory-button" to={record.score?.id ? `/hall-of-fame#run-${record.score.id}` : '/hall-of-fame'}
          target="_blank" rel="noopener"><Trophy aria-hidden="true" /> Hall of Fame</Link>
        <button className="victory-button" type="button" disabled={record.submitting} onClick={onPlayAgain}><RotateCcw aria-hidden="true" /> Play Again</button>
        <Link className="victory-button" to="/contact" aria-label="Contact Gregory about opportunities"><Mail aria-hidden="true" /> Contact</Link>
      </div>
    </nav>
  );
}

export function CompletionScreen({
  collectedPowerups,
  completionRun,
  leaderboardState,
  recordState,
  unranked,
  completionVerified,
  mobile = false,
  onRecordRun,
  onRefreshRankings,
  onPlayAgain,
  onRevealComplete,
}) {
  const overlay = useRef(null);
  const intro = useRef(null);
  const shortcut = useRef(null);
  const registration = useRef(null);
  const registrationHeading = useRef(null);
  const [needsRegistrationShortcut, setNeedsRegistrationShortcut] = useState(false);
  const showForm = leaderboardState.checked && leaderboardState.qualified && !recordState.accepted;

  useLayoutEffect(() => {
    const screen = overlay.current;
    screen.focus({ preventScroll: true });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !screen.animate) {
      onRevealComplete();
      return;
    }
    const reveal = screen.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 510, easing: 'ease-out' });
    reveal.finished.then(onRevealComplete, () => {});
    return () => reveal.cancel();
  }, [onRevealComplete]);

  useLayoutEffect(() => {
    if (!showForm) return;
    const screen = overlay.current;
    const form = registration.current;
    const viewport = window.visualViewport;
    const measure = () => {
      if (mobile && form.contains(document.activeElement) && document.activeElement.matches('input')) return;
      const frame = screen.getBoundingClientRect();
      const panel = form.closest('.victory-hof').getBoundingClientRect();
      const besideHero = mobile && panel.left >= intro.current.getBoundingClientRect().right - 1;
      const shortcutHeight = besideHero ? 0 : shortcut.current?.getBoundingClientRect().height ?? 0;
      const formEnd = form.getBoundingClientRect().bottom - frame.top + screen.scrollTop - shortcutHeight;
      const visibleHeight = mobile && viewport
        ? Math.min(screen.clientHeight, viewport.offsetTop + viewport.height - frame.top)
        : screen.clientHeight;
      const bottomInset = mobile ? (parseFloat(getComputedStyle(screen).scrollPaddingBottom) || 8) : 8;
      setNeedsRegistrationShortcut(formEnd > visibleHeight - bottomInset);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(screen);
    observer.observe(intro.current);
    observer.observe(form);
    if (mobile) {
      viewport?.addEventListener('resize', measure);
      window.addEventListener('scroll', measure);
    }
    measure();
    return () => {
      observer.disconnect();
      if (mobile) {
        viewport?.removeEventListener('resize', measure);
        window.removeEventListener('scroll', measure);
      }
    };
  }, [mobile, showForm]);

  const revealRegistration = () => {
    const screen = overlay.current;
    const heading = registrationHeading.current;
    const top = heading.getBoundingClientRect().top - screen.getBoundingClientRect().top + screen.scrollTop;
    heading.focus({ preventScroll: true });
    const inset = mobile ? Math.max(16, parseFloat(getComputedStyle(screen).scrollPaddingTop) || 0) : 16;
    screen.scrollTo({ top: top - inset, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  };

  const completionTime = completionRun?.completionTimeDisplay || '—';
  const rank = recordState.accepted ? recordState.rank
    : leaderboardState.qualified ? leaderboardState.provisionalRank : null;
  const achievement = completionVerified && completionRun?.codexesCollected === completionRun?.totalCodexes
    && completionRun?.totalCodexes > 0 ? {
      title: 'The Quest for the Golden Résumé completed',
      text: [
        'I completed the Quest for the Golden Résumé!',
        `Recovered all ${completionRun.totalCodexes} codices.`,
        recordState?.accepted && recordState.score?.completion_time_display
          ? `Finished in ${recordState.score.completion_time_display}.` : '',
        recordState?.accepted && Number.isInteger(recordState.rank)
          ? `Entered the Samurai Greg Hall of Fame at #${recordState.rank}.` : '',
      ].filter(Boolean).join(' '),
    } : null;

  return (
    <section ref={overlay} className="quest-victory-overlay victory"
      aria-labelledby="quest-victory-title" tabIndex={0} data-mobile-victory={mobile || undefined}>
      <div className="victory-layout" data-registration={showForm || undefined}>
        <div ref={intro} className="victory-intro">
          <VictoryHero codicesCollected={completionRun?.codexesCollected ?? collectedPowerups.length}
            totalCodices={completionRun?.totalCodexes} completionTime={completionTime} rank={rank}
            recorded={recordState.accepted} />
          {showForm && needsRegistrationShortcut && (
            <div ref={shortcut} className="victory-registration-entry">
              <button type="button" className="victory-button victory-button--primary victory-register-shortcut"
                aria-controls="victory-hof" onClick={revealRegistration}>
                <Trophy aria-hidden="true" />
                {mobile ? 'Record My Run' : 'Claim Your Place in History'}
                <ChevronDown aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
        <div className="victory-body">
          <div className="victory-content">
            <VictoryHallOfFame completionTime={completionTime} leaderboard={leaderboardState} record={recordState}
              unranked={unranked} onRecordRun={onRecordRun} onRefreshRankings={onRefreshRankings} showForm={showForm}
              headingRef={registrationHeading} formRef={registration} />
            <Codices collected={collectedPowerups} />
          </div>
          <VictoryActions achievement={achievement} record={recordState} onPlayAgain={onPlayAgain} />
          <footer className="victory-close">
            <Ornament />
            <p>Architect by discipline. Engineer by craft. Creator by nature.</p>
          </footer>
        </div>
      </div>
    </section>
  );
}
