import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import CinematicHome from './components/CinematicHome.jsx';
import Home from './components/Home.jsx';
import GameContainer from './components/GameContainer.jsx';
import ContactPage from './components/ContactPage.jsx';
import ResumePage from './components/ResumePage.jsx';
import { applySeoForRoute } from './seo.js';

const IntroPreview = import.meta.env.DEV ? lazy(() => import('./parallax/IntroPreview.jsx')) : null;

function SeoRouteEffects() {
  const location = useLocation();

  useEffect(() => {
    applySeoForRoute(location.pathname);
  }, [location.pathname]);

  return null;
}

function App() {
  return (
    <Router>
      <SeoRouteEffects />
      <Routes>
        {import.meta.env.DEV && <Route path="/intro-preview" element={<Suspense fallback={<p>Loading preview…</p>}><IntroPreview /></Suspense>} />}
        <Route path="/" element={import.meta.env.VITE_PARALLAX_INTRO === 'true' ? <CinematicHome /> : <GameContainer />} />
        <Route path="/home" element={<Home />} />
        <Route path="/resume" element={<ResumePage />} />
        <Route path="/contact" element={<ContactPage />} />
      </Routes>
    </Router>
  );
}

export default App;
