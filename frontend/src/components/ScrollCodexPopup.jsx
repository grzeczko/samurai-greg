import { trackProject } from '../analytics/portfolio.js';
import { useEffect, useLayoutEffect, useRef } from 'react';
import {
  ArrowRight, BookOpen, BrainCircuit, BriefcaseBusiness, ChevronDown, Code2, Database,
  ExternalLink, Gamepad2, GraduationCap, Monitor, Music2, Newspaper, Server, Shield,
  ShoppingBag, Smartphone, Sparkles, Trophy, Tv, UserRound,
} from 'lucide-react';
import { eventBridge } from '../game/events.js';
import { ControlsButton } from './DesktopControls.jsx';
import './codex-folio.css';

const rarities = {
  common: { label: 'Common', color: '#d0a27b' },
  uncommon: { label: 'Uncommon', color: '#cfca87' },
  rare: { label: 'Rare', color: '#9bc9f5' },
  epic: { label: 'Epic', color: '#c7a7f2' },
  legendary: { label: 'Legendary', color: '#efc46b' },
  default: { label: 'Recovered', color: '#f1d3a3' },
};

const icons = {
  education: GraduationCap, aws: Server, react: Code2, laravel: Database, security: Shield,
  enterprise: BriefcaseBusiness, music: Music2, media: Tv, ecommerce: ShoppingBag,
  angular: Code2, game: Gamepad2, editorial: Newspaper,
};

const categoryIcons = {
  Achievements: Trophy, References: UserRound, Mobile: Smartphone, Frontend: Monitor,
};

const sectionLabels = {
  education: 'Study & training',
  skills: 'Applications',
  experience: 'Responsibilities & accomplishments',
  earlier: 'Responsibilities & accomplishments',
  achievements: 'Highlights',
};

function externalDestination(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function fitToStage(dialog, stage) {
  const rect = stage?.getBoundingClientRect();
  const width = window.innerWidth;
  const height = window.innerHeight;
  const phonePortrait = width <= 600 && height > width;
  dialog.toggleAttribute('data-phone-portrait', phonePortrait);
  dialog.toggleAttribute('data-short-viewport', height <= 500);
  dialog.style.setProperty('--codex-viewport-width', `${width}px`);
  dialog.style.setProperty('--codex-viewport-height', `${height}px`);
  const top = Math.max(0, rect?.top ?? 0);
  const left = Math.max(0, rect?.left ?? 0);
  const bottom = Math.min(height, rect?.bottom ?? height);
  const right = Math.min(width, rect?.right ?? width);
  const minimumStageHeight = height <= 500 ? 360 : 270;
  const fitsStage = bottom - top >= minimumStageHeight && right - left >= 360
    && !phonePortrait;

  for (const [edge, distance] of Object.entries({
    top, left, bottom: height - bottom, right: width - right,
  })) {
    dialog.style.setProperty(`--stage-${edge}`, `${fitsStage ? distance : 0}px`);
  }
}

function handleReaderBoundary(event) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (!['Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const reader = event.currentTarget;
  reader.scrollTop = event.key === 'Home' ? 0 : reader.scrollHeight;
}

function CodexContents({ powerup, headingId, readerRef }) {
  const technologies = powerup.technologies ?? [];
  const detail = powerup.detail || powerup.description;
  const bullets = powerup.bullets || powerup.resumeBullets || [];
  const sectionLabel = powerup.category === 'Technology' ? 'Applications'
    : powerup.category === 'References' ? 'References' : sectionLabels[powerup.section] || 'Details';

  return (
    <section ref={readerRef} className="codex-folio__reader" tabIndex={0} aria-labelledby={headingId}
      onKeyDown={handleReaderBoundary}>
      <div className="codex-folio__reading-content">
        <h4 id={headingId} className="codex-folio__section-label">{sectionLabel}</h4>
        {detail && <p className="codex-folio__detail">{detail}</p>}
        {bullets.length > 0 && (
          <ul className="codex-folio__list">
            {bullets.map((bullet, index) => <li key={index}>{bullet}</li>)}
          </ul>
        )}
        {technologies.length > 0 && (
          <div className="codex-folio__technologies">
            <h4 className="codex-folio__section-label">Technologies studied</h4>
            <ul className="codex-folio__tags">
              {technologies.map(technology => <li key={technology}>{technology}</li>)}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

function handleDialogKeyDown(event) {
  event.stopPropagation();
  if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return;
  // Keep the reader and footer in the tab order under Safari's default keyboard-navigation setting.
  const stops = Array.from(event.currentTarget.querySelectorAll('section[tabindex="0"], footer a[href], footer button'));
  const index = stops.indexOf(document.activeElement);
  const next = index < 0 ? (event.shiftKey ? stops.length - 1 : 0)
    : (index + (event.shiftKey ? -1 : 1) + stops.length) % stops.length;
  event.preventDefault();
  stops[next]?.focus({ preventScroll: true });
}

function isContinueShortcut(event) {
  return (event.key === 'Enter' || event.key === ' ')
    && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey
    && !event.nativeEvent.isComposing
    && !event.target.closest('[data-open-quest-controls]')
    && !(event.key === 'Enter' && event.target.closest('a[href]'));
}

export default function ScrollCodexPopup({ powerup, onContinue, onOpenControls }) {
  const dialogRef = useRef(null);
  const readerRef = useRef(null);
  const continueKey = useRef(null);
  const openAt = useRef(0);
  const hoverAt = useRef(0);
  const rarityKey = powerup.rarity || 'default';
  const rarity = rarities[rarityKey] || rarities.default;
  const Icon = powerup.category === 'Technology'
    ? (powerup.type === 'Language' ? Code2 : BrainCircuit)
    : categoryIcons[powerup.category] || icons[powerup.iconKey] || BookOpen;
  const titleId = `codex-folio-title-${powerup.id}`;
  const headingId = `codex-folio-reading-${powerup.id}`;
  const subtitle = powerup.subtitle || powerup.type;
  const category = powerup.category || powerup.section;
  const subtitleLabels = subtitle?.toLowerCase().split(/\s*\/\s*/) ?? [];
  const roleLabel = powerup.type?.replace(/ Role$/i, '');
  const metadata = [...new Set([category, powerup.subtitle && powerup.type].filter(Boolean))]
    .filter(label => !subtitleLabels.includes(label.toLowerCase())
      && !(label === powerup.type && roleLabel === category));
  if (powerup.dates) metadata.push(powerup.dates);
  const destination = externalDestination(powerup.url);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const stage = dialog.closest('.game-stage-shell__frame');
    const fit = () => fitToStage(dialog, stage);
    const observer = new ResizeObserver(fit);
    if (stage) observer.observe(stage);
    fit();
    dialog.showModal();
    window.addEventListener('resize', fit);
    window.visualViewport?.addEventListener('resize', fit);
    window.visualViewport?.addEventListener('scroll', fit);
    window.addEventListener('scroll', fit, { passive: true });
    document.addEventListener('fullscreenchange', fit);
    document.addEventListener('webkitfullscreenchange', fit);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', fit);
      window.visualViewport?.removeEventListener('resize', fit);
      window.visualViewport?.removeEventListener('scroll', fit);
      window.removeEventListener('scroll', fit);
      document.removeEventListener('fullscreenchange', fit);
      document.removeEventListener('webkitfullscreenchange', fit);
      dialog.close();
    };
  }, []);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const reader = readerRef.current;
    const updateScrollCue = () => {
      const remaining = reader.scrollHeight - reader.clientHeight - Math.max(0, reader.scrollTop);
      dialog.toggleAttribute('data-more-below', remaining > 1);
    };

    continueKey.current = null;
    reader.scrollTop = 0;
    reader.focus({ preventScroll: true });
    updateScrollCue();

    const observer = new ResizeObserver(updateScrollCue);
    observer.observe(reader);
    observer.observe(reader.firstElementChild);
    reader.addEventListener('scroll', updateScrollCue, { passive: true });
    return () => {
      observer.disconnect();
      reader.removeEventListener('scroll', updateScrollCue);
    };
  }, [powerup.id]);

  useEffect(() => {
    openAt.current = performance.now();
    eventBridge.emit('codex:open', { id: powerup.id, rarity: rarityKey });
  }, [powerup.id, rarityKey]);

  const hover = () => {
    const now = performance.now();
    if (now - openAt.current < 260 || now - hoverAt.current < 160) return;
    hoverAt.current = now;
    eventBridge.emit('codex:hover', { id: powerup.id, rarity: rarityKey });
  };

  const confirm = action => eventBridge.emit('codex:confirm', { id: powerup.id, rarity: rarityKey, action });
  const continueJourney = () => {
    confirm('continue');
    onContinue();
  };

  return (
    <dialog ref={dialogRef} className="codex-folio" aria-labelledby={titleId}
      data-rarity={rarityKey} style={{ '--codex-rarity': rarity.color }}
      onCancel={event => event.preventDefault()}
      onKeyDown={event => {
        handleDialogKeyDown(event);
        if (!isContinueShortcut(event)) return;
        event.preventDefault();
        if (!event.repeat) continueKey.current = event.key;
      }}
      onKeyUp={event => {
        event.stopPropagation();
        if (event.key !== continueKey.current) return;
        // Release the key before granting control back to the game.
        continueKey.current = null;
        event.preventDefault();
        continueJourney();
      }}>
      <header className="codex-folio__header">
        <div aria-hidden="true" className="codex-folio__seal"><Icon size={21} strokeWidth={1.55} /></div>
        <div className="codex-folio__identity">
          <p className="codex-folio__eyebrow"><Sparkles size={11} aria-hidden="true" /> Codex recovered</p>
          <h3 id={titleId}>{powerup.title || powerup.label}</h3>
          {subtitle && <p className="codex-folio__subtitle">{subtitle}</p>}
          <ul className="codex-folio__metadata" aria-label="Codex metadata">
            <li className="codex-folio__rarity">{rarity.label}</li>
            {metadata.map(entry => <li key={entry}>{entry}</li>)}
          </ul>
        </div>
      </header>
      <CodexContents powerup={powerup} headingId={headingId} readerRef={readerRef} />
      <footer className="codex-folio__footer">
        <span className="codex-folio__scroll-cue" aria-hidden="true">
          <ChevronDown size={16} /> <span>More below</span>
        </span>
        {onOpenControls && <ControlsButton onClick={onOpenControls} />}
        {destination && (
          <a className="codex-folio__site" href={destination} target="_blank" rel="noreferrer"
            onClick={() => { confirm('visit-site'); trackProject(destination, 'collection'); }} onFocus={hover} onPointerEnter={hover}>
            {powerup.urlLabel || 'Visit Site'} <ExternalLink size={13} aria-hidden="true" />
          </a>
        )}
        <button type="button" className="codex-folio__continue" aria-keyshortcuts="Enter Space"
          onFocus={hover} onPointerEnter={hover} onClick={continueJourney}>
          Continue Journey <ArrowRight size={16} aria-hidden="true" />
        </button>
      </footer>
    </dialog>
  );
}
