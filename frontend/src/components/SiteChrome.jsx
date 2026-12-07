import { useEffect, useId, useRef, useState } from 'react';
import { Menu, Trophy, X } from 'lucide-react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { analyticsSettingsPath } from '../analytics/AnalyticsPreferences.jsx';
import { analytics } from '../services/analyticsService.js';
import { GAME_HEADER_COPY } from './gameHeaderCopy.js';
import { ShareAction } from './ShareQuestBar.jsx';
import './cinematic-home.css';
import QuestEntryLink from './QuestEntryLink.jsx';

export function PrimaryNavigation({ playAction, onPlay, className, onActionHover, onActionPress, onDepart, collapsible = false, preserveQuest = false }) {
  const [expanded, setExpanded] = useState(false);
  const nav = useRef(null);
  const toggle = useRef(null);
  const linksId = useId();

  useEffect(() => {
    if (!expanded) return;
    const desktop = matchMedia('(width > 820px)');
    const dismiss = event => {
      if (!nav.current?.contains(event.target)) setExpanded(false);
    };
    const closeOnDesktop = event => { if (event.matches) setExpanded(false); };
    document.addEventListener('pointerdown', dismiss);
    desktop.addEventListener('change', closeOnDesktop);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      desktop.removeEventListener('change', closeOnDesktop);
    };
  }, [expanded]);

  const closeMenu = () => {
    toggle.current?.focus({ preventScroll: true });
    setExpanded(false);
  };
  const linkEvents = {
    onPointerEnter: onActionHover,
    onFocus: onActionHover,
    onClick: event => {
      if (expanded) closeMenu();
      onActionPress?.(event);
      if (event.currentTarget.getAttribute('href')?.startsWith('/') &&
          event.currentTarget.getAttribute('href') !== '/#quest-section' &&
          event.currentTarget.target !== '_blank' && event.button === 0 && !event.defaultPrevented &&
          !event.metaKey && !event.altKey && !event.ctrlKey && !event.shiftKey) onDepart?.();
    },
  };

  return (
    <nav aria-label="Primary" className={className} ref={nav}
      onBlur={event => {
        if (expanded && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setExpanded(false);
      }}
      onKeyDown={event => {
        if (expanded && event.key === 'Escape') {
          event.preventDefault();
          closeMenu();
        }
      }}>
      {collapsible && <button ref={toggle} className="portfolio-menu-toggle" type="button"
        aria-label="Menu" aria-expanded={expanded} aria-controls={linksId}
        onClick={event => {
          event.currentTarget.focus({ preventScroll: true });
          setExpanded(open => !open);
        }}>
        {expanded ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
      </button>}
      <div id={linksId} className="portfolio-nav-links" data-expanded={expanded}>
        <NavLink to="/resume" {...linkEvents}>Résumé</NavLink>
        <NavLink to="/press" {...linkEvents}>Press &amp; Recognition</NavLink>
        <NavLink to="/hall-of-fame" className="portfolio-hall-link"
          target={preserveQuest ? '_blank' : undefined} rel={preserveQuest ? 'noopener' : undefined}
          {...linkEvents}><Trophy size={15} aria-hidden="true" /> Hall of Fame</NavLink>
        <NavLink to="/contact" {...linkEvents}>Contact</NavLink>
      </div>
      <ShareAction className="portfolio-share" onActionHover={onActionHover} onActionPress={event => {
        setExpanded(false);
        onActionPress?.(event);
      }} />
      {onPlay ? <button type="button" className="portfolio-play" onClick={() => {
        setExpanded(false);
        onPlay();
      }}>Play Game</button> : playAction ?? (
        <QuestEntryLink className="portfolio-play" {...linkEvents}>Play Game</QuestEntryLink>
      )}
    </nav>
  );
}

function BrandMark() {
  const petalId = useId();
  return <>
    <svg className="portfolio-crest" viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <circle cx="20" cy="20" r="18.5" stroke="currentColor" />
      <circle cx="20" cy="20" r="15.5" stroke="currentColor" strokeOpacity=".4" />
      <g fill="currentColor">
        <path id={petalId} d="M20 16.8c-1.9-1.2-4.3-4.1-3.6-6.6.5-1.7 2.3-2 3.6-.4 1.3-1.6 3.1-1.3 3.6.4.7 2.5-1.7 5.4-3.6 6.6Z" />
        <use href={`#${petalId}`} transform="rotate(72 20 20)" />
        <use href={`#${petalId}`} transform="rotate(144 20 20)" />
        <use href={`#${petalId}`} transform="rotate(216 20 20)" />
        <use href={`#${petalId}`} transform="rotate(288 20 20)" />
        <circle cx="20" cy="20" r="1.45" />
      </g>
    </svg>
    <span>Samurai Greg</span>
  </>;
}

export function SiteHeader({ onReplay, replayHref, onPlay, progressRef, preserveQuest }) {
  return (
    <header className="portfolio-nav resume-no-print">
      {onReplay ? (
        <a href={replayHref} aria-label="Samurai Greg, return to the beginning" className="portfolio-mark"
          onClick={event => {
            if (event.button !== 0 || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
            event.preventDefault();
            onReplay();
          }}><BrandMark /></a>
      ) : (
        <Link to="/" className="portfolio-mark"><BrandMark /></Link>
      )}
      <PrimaryNavigation onPlay={onPlay} preserveQuest={preserveQuest} collapsible />
      {progressRef && <div className="portfolio-progress" data-sg="progress" aria-hidden="true"><i ref={progressRef} /></div>}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer aria-label="Site footer" className="portfolio-footer resume-no-print">
      <div className="portfolio-footer-inner">
        <div>
          <div className="portfolio-footer-mark"><BrandMark /></div>
          <p>{GAME_HEADER_COPY.tagline}</p>
        </div>
        <div className="portfolio-attribution">
          <span>Built with <a href="https://phaser.io" target="_blank" rel="noreferrer">Phaser 4</a></span>
          {analytics.available
            ? <Link to={analyticsSettingsPath}>Analytics Preferences</Link>
            : <Link to="/privacy">Privacy</Link>}
          <a href="https://github.com/grzeczko/samurai-greg" target="_blank" rel="noreferrer">GitHub Repo</a>
        </div>
      </div>
    </footer>
  );
}

export function PortfolioLayout() {
  return <div className="portfolio-pages"><SiteHeader /><Outlet /><SiteFooter /></div>;
}
