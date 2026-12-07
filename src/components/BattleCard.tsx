import { formatDate, useCampaign } from '../data';
import type { Battle } from '../types';
import { Emblem } from './Emblem';

interface Props {
  battle: Battle;
  variant?: 'compact' | 'full';
  onOpen: (b: Battle) => void;
}

export function VpText({ battle }: { battle: Battle }) {
  if (battle.attackerVp === null && battle.defenderVp === null) return null;
  return <>{battle.attackerVp ?? '–'} : {battle.defenderVp ?? '–'}</>;
}

export default function BattleCard({ battle, variant = 'full', onOpen }: Props) {
  const { factionById } = useCampaign();
  const att = factionById(battle.attackerId);
  const def = factionById(battle.defenderId);
  const win = factionById(battle.winnerId);
  const hasVp = battle.attackerVp !== null || battle.defenderVp !== null;
  const claim = battle.previousOwnerId === null;

  if (variant === 'compact') {
    return (
      <button className="battle-compact" onClick={() => onOpen(battle)} style={{ ['--c' as string]: win.color }}>
        <div className="bc-top">
          <span className="mono">{battle.displayId}</span>
          <span className="muted">{formatDate(battle.date)}</span>
          <span className={battle.ownershipChanged ? 'tag tag-conquest' : 'tag tag-held'}>
            {claim ? 'Claimed' : battle.ownershipChanged ? 'Captured' : 'Held'}
          </span>
        </div>
        <div className="bc-match">
          <Emblem faction={att} size={18} />
          <span style={{ color: att.color }}>{att.shortName}</span>
          <span className="vs">vs</span>
          <span style={{ color: def.color }}>{def.shortName}</span>
          <Emblem faction={def} size={18} />
        </div>
        <div className="bc-foot muted">
          {battle.territoryName} · {battle.points} pts · Won by <b style={{ color: win.color }}>{win.shortName}</b>
        </div>
      </button>
    );
  }

  return (
    <button className="battle-row" onClick={() => onOpen(battle)} style={{ ['--c' as string]: win.color }}>
      <div className="br-date">
        <span className="mono br-id">{battle.displayId}</span>
        <span>{formatDate(battle.date)}</span>
      </div>
      <div className="br-match">
        <div className={battle.winnerId === att.id ? 'br-side is-winner' : 'br-side'} style={{ ['--f' as string]: att.color }}>
          <Emblem faction={att} size={34} />
          <div><small>Attacker</small><b>{att.name}</b></div>
        </div>
        <div className="br-vs">
          <span>VS</span>
          {hasVp && <em className="mono"><VpText battle={battle} /></em>}
        </div>
        <div className={battle.winnerId === def.id ? 'br-side br-side-r is-winner' : 'br-side br-side-r'} style={{ ['--f' as string]: def.color }}>
          <div><small>{claim ? 'Opponent' : 'Defender'}</small><b>{def.name}</b></div>
          <Emblem faction={def} size={34} />
        </div>
      </div>
      <div className="br-where">
        <b>{battle.territoryName}</b>
        <span className="muted">{battle.planetName} · {battle.territoryCode}</span>
      </div>
      <div className="br-meta">
        <span className="chip">{battle.points} pts</span>
        <span className={battle.ownershipChanged ? 'tag tag-conquest' : 'tag tag-held'}>
          {claim ? 'Territory claimed' : battle.ownershipChanged ? 'Territory captured' : 'Territory held'}
        </span>
      </div>
      <div className="br-winner" style={{ color: win.color }}>
        <span className="muted">Victor</span>
        <span className="br-winner-name"><Emblem faction={win} size={20} /> {win.shortName}</span>
      </div>
    </button>
  );
}
