import { Link, NavLink, Outlet } from 'react-router-dom';
import './cinematic-home.css';

export function PrimaryNavigation({ playAction, className, onActionHover, onActionPress }) {
  const linkEvents = { onPointerEnter: onActionHover, onFocus: onActionHover, onClick: onActionPress };
  return (
    <nav aria-label="Primary" className={className}>
      <NavLink to="/resume" {...linkEvents}>View Resume</NavLink>
      {playAction ?? <NavLink to="/" end {...linkEvents}>Play Game</NavLink>}
      <NavLink to="/press" {...linkEvents}>Press &amp; Recognition</NavLink>
      <NavLink to="/contact" {...linkEvents}>Contact Me</NavLink>
    </nav>
  );
}

export function SiteHeader({ onReplay, playAction }) {
  return (
    <header className="portfolio-nav resume-no-print">
      {onReplay ? (
        <a href="#cinematic-intro" aria-label="SG Samurai Greg, replay the story" className="portfolio-mark"
          onClick={event => { event.preventDefault(); onReplay(); }}>SG <span>Samurai Greg</span></a>
      ) : (
        <Link to="/" aria-label="SG Samurai Greg" className="portfolio-mark">SG <span>Samurai Greg</span></Link>
      )}
      <PrimaryNavigation playAction={playAction} />
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer aria-label="Site footer" className="portfolio-footer resume-no-print">
      <div className="portfolio-attribution">
        Built with <a href="https://phaser.io" target="_blank" rel="noreferrer">Phaser 4</a>
        <span className="mx-2" aria-hidden="true">|</span><a href="https://github.com/grzeczko/samurai-greg" target="_blank" rel="noreferrer">GitHub Repo</a>
      </div>
    </footer>
  );
}

export function PortfolioLayout() {
  return <div className="portfolio-pages"><SiteHeader /><Outlet /><SiteFooter /></div>;
}
