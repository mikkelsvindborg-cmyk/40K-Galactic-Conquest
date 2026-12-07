import { useEffect, useState } from 'react';
import GalaxyMap, { type MapSelection } from '../components/GalaxyMap';
import MapPanel from '../components/MapPanel';
import { Emblem } from '../components/Emblem';
import { useCampaign } from '../data';
import type { Battle } from '../types';

interface Props {
  selection: MapSelection;
  onSelect: (s: MapSelection) => void;
  flash: { territoryId: string; key: number } | null;
  focusRequest: number;
  onOpenBattle: (b: Battle) => void;
  onAssault: (territoryId: string) => void;
}

const PANEL_W = 392;

function usePanelInset() {
  const [inset, setInset] = useState(() => (window.innerWidth >= 1000 ? PANEL_W : 0));
  useEffect(() => {
    const on = () => setInset(window.innerWidth >= 1000 ? PANEL_W : 0);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return inset;
}

export default function MapView({ selection, onSelect, flash, focusRequest, onOpenBattle, onAssault }: Props) {
  const { campaign, factions, battles } = useCampaign();
  const [hoverFaction, setHoverFaction] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const inset = usePanelInset();
  const highlight = hoverFaction ?? pinned;
  const total = campaign.totals.territories;
  const latest = battles.length ? battles.reduce((a, b) => (b.id > a.id ? b : a)) : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onSelect({ planetId: null, territoryId: null }); setPinned(null); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onSelect]);

  return (
    <div className="map-view">
      <GalaxyMap
        planets={campaign.planets}
        lanes={campaign.lanes}
        factions={factions}
        selection={selection}
        onSelect={onSelect}
        flash={flash}
        highlightFactionId={highlight}
        panelInset={inset}
        focusRequest={focusRequest}
      />

      <div className="faction-bar" style={{ right: inset }}>
        {factions.map((f) => (
          <button
            key={f.id}
            className={`fb-chip ${pinned === f.id ? 'is-pinned' : ''}`}
            style={{ ['--f' as string]: f.color }}
            onMouseEnter={() => setHoverFaction(f.id)}
            onMouseLeave={() => setHoverFaction(null)}
            onClick={() => setPinned(pinned === f.id ? null : f.id)}
            title={`${f.name} — click to pin highlight`}
          >
            <Emblem faction={f} size={24} />
            <span className="fb-text">
              <b>{f.shortName}</b>
              <small className="mono">{f.stats.territoriesControlled}<i>/{total}</i></small>
            </span>
            <span className="fb-bar"><i style={{ width: `${(f.stats.territoriesControlled / total) * 100}%` }} /></span>
          </button>
        ))}
      </div>

      {latest && (
        <button className="ticker" onClick={() => onOpenBattle(latest)}>
          <span className="eyebrow">Latest dispatch</span>
          <span>
            <b style={{ color: factions.find((f) => f.id === latest.winnerId)?.color }}>
              {factions.find((f) => f.id === latest.winnerId)?.shortName}
            </b>{' '}
            {latest.ownershipChanged
              ? <>{latest.previousOwnerId === null ? 'claimed' : 'captured'} <b>{latest.territoryName}</b></>
              : <>held <b>{latest.territoryName}</b></>}
          </span>
        </button>
      )}

      <MapPanel selection={selection} onSelect={onSelect} onOpenBattle={onOpenBattle} onAssault={onAssault} />
    </div>
  );
}
