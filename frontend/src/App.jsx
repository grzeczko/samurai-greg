import { lazy, Suspense, useEffect } from 'react';
import { createBrowserRouter, RouterProvider, Outlet, useLocation } from 'react-router-dom';
import CinematicHome from './components/CinematicHome.jsx';
import Home from './components/Home.jsx';
const LegacyGame = lazy(() => import('./components/GameContainer.jsx'));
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

function SiteLayout() {
  return <><SeoRouteEffects /><Outlet /></>;
}

const router = createBrowserRouter([{
  element: <SiteLayout />,
  children: [
    ...(import.meta.env.DEV ? [{ path: '/intro-preview', element: <Suspense fallback={<p>Loading preview…</p>}><IntroPreview /></Suspense> }] : []),
    { path: '/', element: import.meta.env.VITE_PARALLAX_INTRO === 'true' ? <CinematicHome /> : <Suspense fallback={<p>Loading the quest…</p>}><LegacyGame /></Suspense> },
    { path: '/home', element: <Home /> },
    { path: '/resume', element: <ResumePage /> },
    { path: '/contact', element: <ContactPage /> },
  ],
}]);

function App() {
  return <RouterProvider router={router} />;
}

export default App;
