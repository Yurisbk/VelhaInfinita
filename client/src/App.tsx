import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { LazyMotion, domAnimation } from 'framer-motion';
import { PlayerProvider } from './context/PlayerContext';
import { I18nProvider } from './i18n/I18nContext';
import LanguageGate from './components/LanguageGate';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import RequireConsent from './components/RequireConsent';
import Home from './pages/Home';
import Perfil from './pages/Perfil';
import LocalGame from './pages/LocalGame';
import CPUGame from './pages/CPUGame';

// Online screens (socket.io), admin and legal pages stay out of the initial bundle.
const OnlineGame = lazy(() => import('./pages/OnlineGame'));
const QuickMatch = lazy(() => import('./pages/QuickMatch'));
const RankedMatch = lazy(() => import('./pages/RankedMatch'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const Privacidade = lazy(() => import('./pages/Privacidade'));
const ExcluirDados = lazy(() => import('./pages/ExcluirDados'));

/** Keeps canonical and og:url on the current page (index.html sets them to the production home) and keeps the admin out of search. */
function CanonicalUrl() {
  const { pathname } = useLocation();
  useEffect(() => {
    // The router matches /ADMIN and /admin// too, so compare the same way.
    const isAdmin = pathname.replace(/\/+$/, '').toLowerCase() === '/admin';
    document.querySelector('meta[name="robots"]')?.setAttribute('content', isAdmin ? 'noindex, nofollow' : 'index, follow');
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) return;
    const url = new URL(pathname, canonical.href).href;
    canonical.href = url;
    document.querySelector('meta[property="og:url"]')?.setAttribute('content', url);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    // `m` + LazyMotion instead of `motion`: smaller initial bundle (no layout/drag features are used).
    <LazyMotion features={domAnimation} strict>
      <BrowserRouter>
        <CanonicalUrl />
        <I18nProvider>
          <PlayerProvider>
            <LanguageGate>
              <div className="min-h-screen bg-page flex flex-col">
                <Navbar />
                <main className="flex-1 flex flex-col">
                  <Suspense fallback={null}>
                    <Routes>
                      <Route path="/" element={<Home />} />
                      <Route path="/perfil" element={<Perfil />} />
                      <Route path="/login" element={<Perfil />} />
                      <Route path="/local" element={<LocalGame />} />
                      <Route path="/cpu" element={<CPUGame />} />
                      <Route path="/online" element={<RequireConsent><OnlineGame /></RequireConsent>} />
                      <Route path="/partida-rapida" element={<RequireConsent><QuickMatch /></RequireConsent>} />
                      <Route path="/ranqueado" element={<RequireConsent><RankedMatch /></RequireConsent>} />
                      <Route path="/admin" element={<AdminDashboard />} />
                      <Route path="/privacidade" element={<Privacidade />} />
                      <Route path="/excluir-dados" element={<ExcluirDados />} />
                    </Routes>
                  </Suspense>
                </main>
                <Footer />
              </div>
            </LanguageGate>
          </PlayerProvider>
        </I18nProvider>
      </BrowserRouter>
    </LazyMotion>
  );
}
