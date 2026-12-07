import { useEffect } from 'react';
import { formatDate, useCampaign } from '../data';
import type { Battle } from '../types';
import { Emblem } from './Emblem';

interface Props {
  battle: Battle;
  onClose: () => void;
  onShowOnMap: (b: Battle) => void;
}

export default function BattleModal({ battle, onClose, onShowOnMap }: Props) {
  const { factionById } = useCampaign();
  const att = factionById(battle.attackerId);
  const def = factionById(battle.defenderId);
  const win = factionById(battle.winnerId);
  const prev = factionById(battle.previousOwnerId);
  const next = factionById(battle.newOwnerId);
  const claim = battle.previousOwnerId === null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const side = (f: typeof att, role: string, vp: number | null) => (
    <div className={`bm-side ${f.id === win.id ? 'is-winner' : ''}`} style={{ ['--f' as string]: f.color }}>
      <small>{role}</small>
      <Emblem faction={f} size={64} />
      <b>{f.name}</b>
      {vp !== null && <span className="bm-vp mono">{vp} VP</span>}
      {f.id === win.id && <span className="bm-crown">Victor</span>}
    </div>
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal panel" role="dialog" aria-modal="true" aria-label={`Battle ${battle.displayId}`} onClick={(e) => e.stopPropagation()} style={{ ['--c' as string]: win.color }}>
        <button className="modal-x" onClick={onClose} aria-label="Close">×</button>
        <header className="modal-head">
          <span className="eyebrow">Battle record</span>
          <h2>{battle.displayId}</h2>
          <span className="muted">{formatDate(battle.date)}</span>
        </header>

        <div className="bm-matchup">
          {side(att, 'Attacker', battle.attackerVp)}
          <div className="bm-vs">VS</div>
          {side(def, claim ? 'Opponent' : 'Defender', battle.defenderVp)}
        </div>

        <dl className="facts">
          <div><dt>Territory</dt><dd>{battle.territoryName} <span className="muted mono">{battle.territoryCode}</span></dd></div>
          <div><dt>Planet</dt><dd>{battle.planetName}</dd></div>
          <div><dt>Battle size</dt><dd>{battle.points} points</dd></div>
          <div><dt>Victor</dt><dd style={{ color: win.color }}>{win.name}</dd></div>
        </dl>

        <div className={battle.ownershipChanged ? 'bm-outcome is-conquest' : 'bm-outcome'}>
          {battle.ownershipChanged ? (
            <>
              <span className="eyebrow">{claim ? 'Territory claimed' : 'Territory captured'}</span>
              <div className="bm-flow">
                <span style={{ color: prev.color }}><Emblem faction={prev} size={22} /> {prev.name}</span>
                <span className="arrow">➜</span>
                <span style={{ color: next.color }}><Emblem faction={next} size={22} /> {next.name}</span>
              </div>
            </>
          ) : (
            <>
              <span className="eyebrow">Defence successful</span>
              <div className="bm-flow"><span style={{ color: prev.color }}><Emblem faction={prev} size={22} /> {prev.name}</span><span className="muted">retained control</span></div>
            </>
          )}
        </div>

        {battle.narrative && (
          <blockquote className="narrative">{battle.narrative}</blockquote>
        )}

        <footer className="modal-foot">
          <span className="muted small">Logged {new Date(battle.createdAt).toLocaleString('en-GB')} · permanent record</span>
          <div>
            <button className="btn btn-ghost" onClick={onClose}>Close</button>
            <button className="btn" onClick={() => onShowOnMap(battle)}>Show on map</button>
          </div>
        </footer>
      </div>
    </div>
  );
}
