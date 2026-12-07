import { useCallback, useEffect, useState } from 'react';
import BattleModal from './components/BattleModal';
import type { MapSelection } from './components/GalaxyMap';
import { useMemo } from 'react';
import Gate from './Gate';
import { createBackend } from './lib/createBackend';
import { useCampaign } from './data';
import PlayersView from './views/PlayersView';
import FactionsView from './views/FactionsView';
import HistoryView from './views/HistoryView';
import MapView from './views/MapView';
import RegisterView from './views/RegisterView';
import type { Battle, RegisterResult, ViewName } from './types';

const VIEWS: { id: ViewName; label: string }[] = [
  { id: 'map', label: 'Galactic Map' },
  { id: 'factions', label: 'Factions' },
  { id: 'history', label: 'Battle History' },
  { id: 'register', label: 'Register Battle' },
  { id: 'players', label: 'Players' },
];

function viewFromHash(): ViewName {
  const h = location.hash.replace(/^#\/?/, '');
  return (VIEWS.find((v) => v.id === h)?.id ?? 'map') as ViewName;
}

function Shell() {
  const { campaign, battles, meta, backend, issues } = useCampaign();
  const [view, setViewState] = useState<ViewName>(viewFromHash);
  const [selection, setSelection] = useState<MapSelection>({ planetId: null, territoryId: null });
  const [flash, setFlash] = useState<{ territoryId: string; key: number } | null>(null);
  const [focusRequest, setFocusRequest] = useState(0);
  const [openBattle, setOpenBattle] = useState<Battle | null>(null);
  const [prefill, setPrefill] = useState<string | null>(null);
  const { territoryById } = useCampaign();

  const setView = useCallback((v: ViewName) => {
    if (v !== 'register') setPrefill(null);
    location.hash = `/${v}`;
    setViewState(v);
  }, []);
  useEffect(() => {
    const on = () => setViewState(viewFromHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  const showTerritory = useCallback((territoryId: string, animate: boolean) => {
    const t = territoryById(territoryId);
    if (!t) return;
    setSelection({ planetId: t.planetId, territoryId });
    setFocusRequest((n) => n + 1);
    if (animate) setFlash({ territoryId, key: Date.now() });
    setView('map');
  }, [territoryById, setView]);

  const onShowRegistered = (r: RegisterResult) => {
    showTerritory(r.battle.territoryId, r.ownershipChanged);
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand" onClick={() => setView('map')} role="button" tabIndex={0}>
          <svg viewBox="0 0 64 64" width="34" height="34" aria-hidden="true">
            <polygon points="32,5 55,18.5 55,45.5 32,59 9,45.5 9,18.5" fill="none" stroke="currentColor" strokeWidth="3" />
            <circle cx="32" cy="32" r="8" fill="currentColor" />
            <circle cx="32" cy="32" r="15" fill="none" stroke="currentColor" strokeWidth="1.4" strokeDasharray="3 4" />
          </svg>
          <div>
            <b>Galactic Conquest</b>
            <small>{meta.name || campaign.sector.name}</small>
          </div>
        </div>
        <nav className="nav" aria-label="Main">
          {VIEWS.map((v) => (
            <button key={v.id} className={view === v.id ? 'nav-btn is-active' : 'nav-btn'} onClick={() => setView(v.id)} aria-current={view === v.id ? 'page' : undefined}>
              {v.label}
              {v.id === 'history' && battles.length > 0 && <span className="badge mono">{battles.length}</span>}
            </button>
          ))}
        </nav>
        <div className="topbar-right muted small mono">
          {backend.mode === 'demo' && <span className="demo-pill" title="No Firebase configured: data stays in this browser">demo</span>}
          {issues.length > 0 && <span className="demo-pill warn" title="The battle log has inconsistencies - see Players">⚠</span>}
          {campaign.totals.conquests} captured · {campaign.totals.battles} battles
        </div>
      </header>

      <main className={view === 'map' ? 'main main-map' : 'main'}>
        {view === 'map' && (
          <MapView
            selection={selection}
            onSelect={setSelection}
            flash={flash}
            focusRequest={focusRequest}
            onOpenBattle={setOpenBattle}
            onAssault={(id) => { setPrefill(id); setView('register'); }}
          />
        )}
        {view === 'factions' && <FactionsView />}
        {view === 'players' && <PlayersView />}
        {view === 'history' && <HistoryView onOpenBattle={setOpenBattle} onRegister={() => setView('register')} />}
        {view === 'register' && (
          <RegisterView
            key={prefill ?? 'blank'}
            prefillTerritoryId={prefill}
            onShowOnMap={onShowRegistered}
            onOpenHistory={() => setView('history')}
          />
        )}
      </main>

      {openBattle && (
        <BattleModal
          battle={openBattle}
          onClose={() => setOpenBattle(null)}
          onShowOnMap={(b) => { setOpenBattle(null); showTerritory(b.territoryId, false); }}
        />
      )}
    </div>
  );
}

export default function App() {
  const backend = useMemo(createBackend, []);
  return (
    <Gate backend={backend}>
      <Shell />
    </Gate>
  );
}
