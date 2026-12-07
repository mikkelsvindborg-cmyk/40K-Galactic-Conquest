import { useMemo, useState } from 'react';
import BattleCard from '../components/BattleCard';
import { useCampaign } from '../data';
import type { Battle } from '../types';

export default function HistoryView({ onOpenBattle, onRegister }: { onOpenBattle: (b: Battle) => void; onRegister: () => void }) {
  const { battles, factions } = useCampaign();
  const [faction, setFaction] = useState('');
  const [outcome, setOutcome] = useState<'all' | 'conquest' | 'held'>('all');
  const [newestFirst, setNewestFirst] = useState(true);

  const list = useMemo(() => {
    const dir = newestFirst ? -1 : 1;
    return battles
      .filter((b) => !faction || b.attackerId === faction || b.defenderId === faction)
      .filter((b) => outcome === 'all' || (outcome === 'conquest') === b.ownershipChanged)
      .sort((a, b) => dir * (a.date.localeCompare(b.date) || a.id - b.id));
  }, [battles, faction, outcome, newestFirst]);

  const filtered = faction !== '' || outcome !== 'all';

  return (
    <div className="page">
      <header className="page-head">
        <span className="eyebrow">Archive</span>
        <h1>Battle Chronicle</h1>
        <p>Every engagement of the campaign, preserved exactly as it was recorded. Select a battle for its full account.</p>
      </header>

      <div className="filters panel">
        <label>Faction
          <select value={faction} onChange={(e) => setFaction(e.target.value)}>
            <option value="">All factions</option>
            {factions.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </label>
        <label>Outcome
          <select value={outcome} onChange={(e) => setOutcome(e.target.value as typeof outcome)}>
            <option value="all">All battles</option>
            <option value="conquest">Territory captured</option>
            <option value="held">Territory held</option>
          </select>
        </label>
        <label>Order
          <select value={newestFirst ? 'new' : 'old'} onChange={(e) => setNewestFirst(e.target.value === 'new')}>
            <option value="new">Newest first</option>
            <option value="old">Oldest first</option>
          </select>
        </label>
        <div className="filters-count mono">{list.length}<small> / {battles.length}</small></div>
      </div>

      {battles.length === 0 ? (
        <div className="empty panel">
          <h3>The chronicle is empty</h3>
          <p>No battles have been fought. The first victory will be written here.</p>
          <button className="btn" onClick={onRegister}>Register the first battle</button>
        </div>
      ) : list.length === 0 ? (
        <div className="empty panel"><h3>No battles match these filters</h3>{filtered && <p>Try widening the faction or outcome filter.</p>}</div>
      ) : (
        <div className="battle-list">
          {list.map((b) => <BattleCard key={b.id} battle={b} onOpen={onOpenBattle} />)}
        </div>
      )}
    </div>
  );
}
