import { useMemo } from 'react';
import { formatDate, useCampaign } from '../data';
import type { Battle, Faction, Planet } from '../types';
import type { MapSelection } from './GalaxyMap';
import BattleCard from './BattleCard';
import { Emblem } from './Emblem';

interface Props {
  selection: MapSelection;
  onSelect: (s: MapSelection) => void;
  onOpenBattle: (b: Battle) => void;
  onAssault: (territoryId: string) => void;
}

function ControlBar({ planet, factionById }: { planet: Planet; factionById: (id: string | null) => Faction }) {
  return (
    <div className="control-bar" title="Territory control">
      {planet.territories.map((t) => (
        <span key={t.id} style={{ background: factionById(t.ownerId).color }} />
      ))}
    </div>
  );
}

function Overview({ onOpenBattle }: { onOpenBattle: (b: Battle) => void }) {
  const { campaign, factions, battles } = useCampaign();
  const total = campaign.totals.territories;
  const ranked = [...factions].sort((a, b) => b.stats.territoriesControlled - a.stats.territoriesControlled);
  const latest = [...battles].sort((a, b) => b.id - a.id).slice(0, 3);
  return (
    <>
      <div className="mp-head">
        <span className="eyebrow">Sector overview</span>
        <h2>{campaign.sector.name}</h2>
        {campaign.sector.tagline && <p className="tagline">{campaign.sector.tagline}</p>}
      </div>
      {campaign.sector.description && <p className="mp-text">{campaign.sector.description}</p>}

      <h3 className="mp-sub">Dominion</h3>
      <ul className="dominion">
        {ranked.map((f) => (
          <li key={f.id} style={{ ['--f' as string]: f.color }}>
            <Emblem faction={f} size={22} />
            <span className="d-name">{f.name}</span>
            <span className="d-count mono">{f.stats.territoriesControlled}</span>
            <span className="d-bar"><i style={{ width: `${(f.stats.territoriesControlled / total) * 100}%` }} /></span>
          </li>
        ))}
      </ul>
      <p className="muted small">
        {total} territories across {campaign.planets.length} worlds · {campaign.totals.conquests} captured so far
        {campaign.totals.contested > 0 && <> · <b className="contested-text">{campaign.totals.contested} contested</b></>}
      </p>

      <h3 className="mp-sub">Latest dispatches</h3>
      {latest.length === 0 ? (
        <p className="muted">No battles fought yet. The sector holds its breath.</p>
      ) : (
        <div className="stack">{latest.map((b) => <BattleCard key={b.id} battle={b} variant="compact" onOpen={onOpenBattle} />)}</div>
      )}
      <p className="hint">Select a planet or territory on the map. Scroll to zoom, drag to pan.</p>
    </>
  );
}

function PlanetInfo({ planet, onSelect }: { planet: Planet; onSelect: Props['onSelect'] }) {
  const { factionById } = useCampaign();
  return (
    <>
      <button className="crumb" onClick={() => onSelect({ planetId: null, territoryId: null })}>‹ Sector overview</button>
      <div className="mp-head">
        <span className="eyebrow">{planet.system}</span>
        <h2>{planet.name}</h2>
      </div>
      <p className="mp-text">{planet.description}</p>
      <ControlBar planet={planet} factionById={factionById} />
      <h3 className="mp-sub">Territories</h3>
      <ul className="terr-list">
        {planet.territories.map((t) => {
          const o = factionById(t.ownerId);
          return (
            <li key={t.id}>
              <button onClick={() => onSelect({ planetId: planet.id, territoryId: t.id })} style={{ ['--f' as string]: o.color }}>
                <Emblem faction={o} size={26} />
                <span className="t-main"><b>{t.name}</b><small className="mono">{t.code}</small></span>
                <span className="t-owner">{o.shortName}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function TerritoryInfo({ territoryId, planet, onSelect, onOpenBattle, onAssault }: {
  territoryId: string; planet: Planet; onSelect: Props['onSelect']; onOpenBattle: Props['onOpenBattle']; onAssault: Props['onAssault'];
}) {
  const { factionById, territoryDetail, battles } = useCampaign();
  const ready = useMemo(() => territoryDetail(territoryId), [territoryDetail, territoryId, battles]);

  const terr = planet.territories.find((t) => t.id === territoryId);
  if (!terr) return null;
  const owner = factionById(terr.ownerId);

  return (
    <>
      <button className="crumb" onClick={() => onSelect({ planetId: planet.id, territoryId: null })}>‹ {planet.name}</button>
      <div className="mp-head">
        <span className="eyebrow mono">{terr.code}</span>
        <h2>{terr.name}</h2>
        <p className="tagline">{planet.name} · {planet.system}</p>
      </div>

      <div className="owner-card" style={{ ['--f' as string]: owner.color }}>
        <Emblem faction={owner} size={54} />
        <div>
          <small>{terr.ownerId === null ? 'Status' : 'Controlled by'}</small>
          <b>{owner.name}</b>
          <span className="muted">{owner.subtitle}</span>
        </div>
      </div>

      <button className="btn btn-attack" onClick={() => onAssault(terr.id)}>⚔ Register a battle here</button>

      <h3 className="mp-sub">Chronicle of ownership</h3>
      {ready ? (
        <ol className="timeline">
          {ready.ownershipHistory.map((s, i) => {
            const f = factionById(s.factionId);
            const verb = s.fromFactionId == null ? 'Claimed' : 'Captured';
            const initial = s.factionId === null ? 'Contested at the start' : 'Starting holder';
            return (
              <li key={i} style={{ ['--f' as string]: f.color }}>
                <Emblem faction={f} size={20} />
                <span><b>{f.name}</b>
                  <small>{s.type === 'initial' ? initial : `${verb} ${s.date ? formatDate(s.date) : ''} · ${s.battleId}`}</small>
                </span>
              </li>
            );
          })}
        </ol>
      ) : <p className="muted">Loading records…</p>}

      <h3 className="mp-sub">Battles fought here {ready ? `(${ready.battles.length})` : ''}</h3>
      {ready && ready.battles.length === 0 && <p className="muted">No battles have been fought over this territory.</p>}
      {ready && <div className="stack">{ready.battles.map((b) => <BattleCard key={b.id} battle={b} variant="compact" onOpen={onOpenBattle} />)}</div>}
    </>
  );
}

export default function MapPanel({ selection, onSelect, onOpenBattle, onAssault }: Props) {
  const { planetById } = useCampaign();
  const planet = selection.planetId ? planetById(selection.planetId) : undefined;
  return (
    <aside className="map-panel panel" aria-live="polite">
      {!planet && <Overview onOpenBattle={onOpenBattle} />}
      {planet && !selection.territoryId && <PlanetInfo planet={planet} onSelect={onSelect} />}
      {planet && selection.territoryId && (
        <TerritoryInfo territoryId={selection.territoryId} planet={planet} onSelect={onSelect} onOpenBattle={onOpenBattle} onAssault={onAssault} />
      )}
    </aside>
  );
}
