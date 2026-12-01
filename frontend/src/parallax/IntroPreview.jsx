import { useCallback, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import ParallaxExperience from './ParallaxExperience.jsx';

export default function IntroPreview() {
  const [mounted, setMounted] = useState(true);
  const [errors, setErrors] = useState(0);
  const engine = useRef(null);
  const after = useRef(null);
  const attach = useCallback(value => {
    engine.current = value;
    // Development harness only. This module is unreachable in production builds.
    window.__intro = value;
  }, []);
  const enter = useCallback(() => {
    engine.current?.pause(); after.current?.scrollIntoView(); after.current?.focus();
  }, []);
  return <main>
    <header style={{ minHeight: '45vh', padding: 24 }}>
      <h1>Cinematic development preview</h1>
      <p>Scroll above and below the introduction to verify native boundaries.</p>
      <Link to="/home">Home</Link>{' · '}<Link to="/resume">Résumé</Link>{' · '}<Link to="/contact">Contact</Link>
      <p><label>Unrelated form control <input placeholder="Type here" /></label></p>
      <button onClick={() => setMounted(value => !value)}>{mounted ? 'Unmount cinematic' : 'Mount cinematic'}</button>
      <button onClick={() => engine.current?.pause()}>Pause</button>
      <button onClick={() => engine.current?.resume()}>Resume</button>
      <button onClick={() => engine.current?.render(6.4, 1)}>Finale frame</button>
      <output aria-label="Asset errors">Asset errors: {errors}</output>
    </header>
    {mounted && <ParallaxExperience debug onEngine={attach} onEnterGame={enter} onAssetError={() => setErrors(value => value + 1)} />}
    <section ref={after} tabIndex={-1} style={{ minHeight: '110vh', padding: 24 }}>
      <h2>After the cinematic</h2><p>Game hand-off placeholder for M4.</p><Link to="/">Existing game</Link>
    </section>
  </main>;
}
