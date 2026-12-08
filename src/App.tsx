import { lazy, Suspense, useLayoutEffect } from "react";
import { BrowserRouter as Router, Routes, Route, useLocation } from "react-router-dom";
import { Index } from "./pages/Index";
import { Home } from "./pages/Home";
import { useTranslation } from "react-i18next";
import { AppShell } from "./components/ui/AppShell";
import { PrefetchLink } from "./components/ui/PrefetchLink";
import "./App.css";
import { NotificationProvider } from "./contexts/NotificationContext";
import { SettingsProvider, useSettings } from "./contexts/SettingsContext";
import { AccountProvider, useAccount } from "./contexts/AccountContext";
import { RouteSkeleton } from "./components/ui/RouteSkeleton";
import { RouteErrorBoundary } from "./components/ui/RouteErrorBoundary";
import { loadRoutePage, routes, type RoutePageKey } from "./utils/routeRegistry";
import { RouteMetadata } from "./components/ui/RouteMetadata";

const lazyPage = (page: RoutePageKey) => lazy(() => loadRoutePage(page));
const routePages = {
  index: Index,
  practice: Home,
  quiz: lazyPage("quiz"),
  stats: lazyPage("stats"),
  canvas: lazyPage("canvas"),
  kanji: lazyPage("kanji"),
  kanjiQuiz: lazyPage("kanjiQuiz"),
  vocabulary: lazyPage("vocabulary"),
  vocabularyQuiz: lazyPage("vocabularyQuiz"),
  numbers: lazyPage("numbers"),
  grammar: lazyPage("grammar"),
  grammarQuiz: lazyPage("grammarQuiz"),
  login: lazyPage("login"),
  createAccount: lazyPage("createAccount"),
  usefulLinks: lazyPage("usefulLinks"),
  settings: lazyPage("settings"),
};

const ScrollToTop = () => {
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [pathname]);

  return null;
};

function NotFound() {
  const { t } = useTranslation();
  return <AppShell title={t("loading.notFoundTitle")}><section className="route-load-error glass-panel"><h1>{t("loading.notFoundTitle")}</h1><p>{t("loading.notFoundDescription")}</p><PrefetchLink to="/" className="btn-primary">{t("common.home")}</PrefetchLink></section></AppShell>;
}

function App() {
  const basename = import.meta.env.BASE_URL === "/" ? undefined : import.meta.env.BASE_URL.replace(/\/$/, "");
  return (
    <Router basename={basename}>
      <ScrollToTop />
      <AccountProvider>
        <NotificationProvider>
          <ScopedSettings />
        </NotificationProvider>
      </AccountProvider>
    </Router>
  );
}

const ScopedSettings = () => {
  const { user, authReady } = useAccount();
  if (!authReady) return null;
  return <SettingsProvider key={user?.id ?? "guest"}><SettingsContextConsumer /></SettingsProvider>;
};

const SettingsContextConsumer = () => {
  const { settings } = useSettings();
  return (
    <div className={`app-container ${!settings.animationsEnabled ? "no-animations" : ""}`}>
      <RouteMetadata />
      <RouteErrorBoundary>
        <Suspense fallback={<RouteSkeleton />}>
          <Routes>
            {routes.map(({ page, path }) => {
              const Page = routePages[page];
              return <Route key={path} path={path} element={<Page />} />;
            })}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </RouteErrorBoundary>
    </div>
  );
};

export default App;
