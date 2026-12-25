import { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { HomeView } from './components/HomeView';
import { StoreView } from './components/StoreView';
import { PricingView } from './components/PricingView';
import { ConsoleView } from './components/ConsoleView';
import type { TokenRecord, ScheduleRecord } from './components/ConsoleView';
import { ActorDrawer } from './components/ActorDrawer';
import type { DatasetRecord } from './components/ActorDrawer';
import { AiCommandModal } from './components/AiCommandModal';
import { AuthModal } from './components/AuthModal';
import type { AuthUser } from './components/AuthModal';
import { DocsLegalView } from './components/DocsLegalView';
import { ACTORS } from './data/mockData';
import type { RouteKey, Actor, ConsoleRun } from './data/mockData';

const VALID_ROUTES: RouteKey[] = ['home', 'store', 'pricing', 'console', 'docs', 'legal'];

function getInitialRoute(): RouteKey {
  const hash = window.location.hash.replace(/^#\/?/, '').split('?')[0] as RouteKey;
  return VALID_ROUTES.includes(hash) ? hash : 'home';
}

export function App() {
  const [route, setRouteState] = useState<RouteKey>(getInitialRoute);
  const [storeQuery, setStoreQuery] = useState('');
  const [selectedActor, setSelectedActor] = useState<Actor | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [apiOnline, setApiOnline] = useState(false);

  const [runs, setRuns] = useState<ConsoleRun[]>([]);
  const [datasets, setDatasets] = useState<DatasetRecord[]>([]);
  const [kvStore, setKvStore] = useState<Record<string, string>>({});
  const [tokens, setTokens] = useState<TokenRecord[]>([]);
  const [schedules, setSchedules] = useState<ScheduleRecord[]>([]);
  const [dailyCap, setDailyCap] = useState(25);

  const setRoute = (r: RouteKey, section?: string) => {
    setRouteState(r);
    const targetHash = r === 'home' ? '' : `#/${r}${section ? `?tab=${encodeURIComponent(section)}` : ''}`;
    if (window.location.hash !== targetHash) {
      window.history.pushState(null, '', targetHash || window.location.pathname);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
  };

  useEffect(() => {
    const onHashChange = () => {
      setRouteState(getInitialRoute());
      setSelectedActor(null);
      setAiOpen(false);
      setAuthOpen(false);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setAiOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Keep automatic background jobs visible without a page reload.
  useEffect(() => {
    let active = true;
    let inFlight = false;
    let initial = true;
    const refresh = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const response = await fetch('/api/bootstrap');
        if (!response.ok) throw new Error('API unavailable');
        const data = await response.json();
        if (!active) return;
        setApiOnline(true);
        if (Array.isArray(data.runs)) setRuns(data.runs);
        if (Array.isArray(data.datasets)) setDatasets(data.datasets);
        if (Array.isArray(data.schedules)) setSchedules(data.schedules);
        if (initial) {
          if (data.kvStore) setKvStore(data.kvStore);
          if (Array.isArray(data.tokens)) setTokens(data.tokens);
          if (typeof data.settings?.dailyCapUsd === 'number') setDailyCap(data.settings.dailyCapUsd);
          initial = false;
        }
      } catch { if (active) setApiOnline(false); }
      finally { inFlight = false; }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 3000);
    window.addEventListener('focus', refresh);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, []);

  const handleRunLogged = (run: ConsoleRun, dataset?: DatasetRecord) => {
    setRuns((prev) => [run, ...prev.filter((row) => row.id !== run.id)].slice(0, 50));
    if (dataset) setDatasets((prev) => [dataset, ...prev.filter((d) => d.id !== dataset.id)]);
  };

  const handleDeleteRun = async (id: string) => {
    const res = await fetch(`/api/runs/${id}`, { method: 'DELETE' });
    if (res.ok) setRuns((prev) => prev.filter((r) => r.id !== id));
  };

  const handleDailyCapChange = async (cap: number) => {
    setDailyCap(cap);
    await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dailyCapUsd: cap })
    }).catch(() => {});
  };

  const handleTriggerRun = async (actor: Actor) => {
    const res = await fetch('/api/runs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        actorId: actor.id,
        actorName: actor.name,
        actorSlug: actor.slug,
        input: actor.sampleInput,
        volume: 100,
        estCost: actor.costPer1k * 0.1,
        useLiveCrawl: true,
        fallbackOutput: actor.sampleOutput
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Run failed');
    handleRunLogged(data.run, data.dataset);
  };

  useEffect(() => {
    const saved = localStorage.getItem('Crawlix2_session');
    if (saved) {
      fetch('/api/auth/me', { headers: { Authorization: `Bearer ${saved}` } })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => { if (d?.user) setCurrentUser(d.user); })
        .catch(() => {});
    }
  }, []);

  const handleAuthSuccess = (user: AuthUser, token: string) => {
    localStorage.setItem('Crawlix2_session', token);
    setCurrentUser(user);
    setRoute('console');
  };

  const handleLogout = async () => {
    const saved = localStorage.getItem('Crawlix2_session');
    if (saved) {
      await fetch('/api/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${saved}` } }).catch(() => {});
      localStorage.removeItem('Crawlix2_session');
    }
    setCurrentUser(null);
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: '#000' }}>
      <Navbar
        route={route}
        onNavigate={setRoute}
        onOpenAi={() => setAiOpen(true)}
        onOpenAuth={(mode = 'login') => { setAuthMode(mode); setAuthOpen(true); }}
        userEmail={currentUser?.email}
        onLogout={handleLogout}
      />

      <div style={{ flex: 1 }}>
        {route === 'home' && (
          <HomeView
            onSelectActor={setSelectedActor}
            onNavigate={setRoute}
            onOpenAi={() => setAiOpen(true)}
            onSearchStore={setStoreQuery}
            onRunLogged={handleRunLogged}
          />
        )}
        {route === 'store' && (
          <StoreView initialQuery={storeQuery} onSelectActor={setSelectedActor} />
        )}
        {route === 'pricing' && <PricingView onNavigate={setRoute} />}
        {route === 'docs' && <DocsLegalView mode="docs" onNavigate={setRoute} />}
        {route === 'legal' && <DocsLegalView mode="legal" onNavigate={setRoute} />}
        {route === 'console' && (
          <ConsoleView
            runs={runs}
            datasets={datasets}
            kvStore={kvStore}
            tokens={tokens}
            schedules={schedules}
            dailyCap={dailyCap}
            apiOnline={apiOnline}
            onRunActor={setSelectedActor}
            onDeleteRun={handleDeleteRun}
            onKvChange={setKvStore}
            onTokensChange={setTokens}
            onDatasetSaved={(dataset) => setDatasets((prev) => [dataset, ...prev.filter((d) => d.id !== dataset.id)])}
            onSchedulesChange={setSchedules}
            onDailyCapChange={handleDailyCapChange}
            onTriggerRun={handleTriggerRun}
            onRunLogged={handleRunLogged}
          />
        )}
      </div>

      {route !== 'console' && <Footer onNavigate={setRoute} />}

      <ActorDrawer
        actor={selectedActor}
        onClose={() => setSelectedActor(null)}
        onRunLogged={handleRunLogged}
      />

      <AiCommandModal
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        onSelectActor={setSelectedActor}
        onNavigate={setRoute}
      />

      <AuthModal
        open={authOpen}
        initialMode={authMode}
        onClose={() => setAuthOpen(false)}
        onAuthSuccess={handleAuthSuccess}
      />
    </div>
  );
}

export default App;
