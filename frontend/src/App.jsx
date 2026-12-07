import { lazy, Suspense, useEffect, useLayoutEffect } from 'react';
import { createBrowserRouter, RouterProvider, Outlet, useLocation } from 'react-router-dom';
import QuestDiagnosticExport from './components/QuestDiagnosticExport.jsx';
import { QUEST_DIAGNOSTICS_BUILD } from './experience/questDiagnostics.js';
import Home from './components/Home.jsx';
import PrivacyPage from './components/PrivacyPage.jsx';
import { AnalyticsPreferences } from './analytics/AnalyticsPreferences.jsx';
import { analytics } from './services/analyticsService.js';
const LegacyGame = lazy(() => import('./components/GameContainer.jsx'));
import ContactPage from './components/ContactPage.jsx';
import ResumePage from './components/ResumePage.jsx';
import { PortfolioLayout } from './components/SiteChrome.jsx';
import { applySeoForRoute } from './seo.js';
import { selectRenderingProfile } from './experience/renderingProfile.js';
import { getMobileGameDeviceState } from './hooks/useMobileGameDevice.js';
import { useDesktopFullscreen } from './experience/fullscreen.js';
import { DesktopFullscreenProvider } from './components/DesktopFullscreen.jsx';

const CinematicHome = lazy(() => import('./components/CinematicHome.jsx'));
const HallOfFamePage = lazy(() => import('./components/HallOfFamePage.jsx'));
const PressPage = lazy(() => import('./components/PressPage.jsx'));
const IntroPreview = import.meta.env.DEV ? lazy(() => import('./parallax/IntroPreview.jsx')) : null;

// Keep the renderer stable when the device rotates or changes input accessories.
const renderingProfile = selectRenderingProfile(window);
const lightweightHome = renderingProfile !== 'desktop';
const desktopFullscreen = !lightweightHome && !getMobileGameDeviceState().isMobileGameDevice;
const homepage = lightweightHome || import.meta.env.VITE_PARALLAX_INTRO === 'true'
  ? <Suspense fallback={null}><CinematicHome lightweight={lightweightHome} tablet={renderingProfile === 'tablet'} /></Suspense>
  : <Suspense fallback={<p>Loading the quest…</p>}><LegacyGame /></Suspense>;

function SeoRouteEffects() {
  const location = useLocation();

  useEffect(() => {
    applySeoForRoute(location.pathname);
  }, [location.pathname]);
  useLayoutEffect(() => { analytics.observeRoute(location); }, [location]);

  return null;
}

function SiteLayout() {
  const { pathname } = useLocation();
  const { exit } = useDesktopFullscreen();
  useEffect(() => {
    if (pathname !== '/') exit();
  }, [pathname, exit]);
  const privacyPage = /^\/privacy\/?$/i.test(pathname);
  return <><SeoRouteEffects /><Outlet />
    {!privacyPage && <AnalyticsPreferences compact={pathname === '/' && lightweightHome} />}
  </>;
}

const router = createBrowserRouter([{
  element: <SiteLayout />,
  children: [
    ...(import.meta.env.DEV ? [{ path: '/intro-preview', element: <Suspense fallback={<p>Loading preview…</p>}><IntroPreview /></Suspense> }] : []),
    { path: '/', element: homepage },
    { element: <PortfolioLayout />, children: [
      { path: '/privacy', element: <PrivacyPage /> },
      { path: '/home', element: <Home /> },
      { path: '/resume', element: <ResumePage /> },
      { path: '/press', element: <Suspense fallback={<p className="portfolio-route-loading" role="status">Loading press coverage…</p>}><PressPage /></Suspense> },
      { path: '/hall-of-fame', element: <Suspense fallback={<p className="portfolio-route-loading" role="status">Opening the chronicle…</p>}><HallOfFamePage /></Suspense> },
      { path: '/contact', element: <ContactPage /> },
    ] },
  ],
}]);

function App() {
  return <DesktopFullscreenProvider enabled={desktopFullscreen}>
    {QUEST_DIAGNOSTICS_BUILD && <QuestDiagnosticExport />}
    <RouterProvider router={router} />
  </DesktopFullscreenProvider>;
}

export default App;
