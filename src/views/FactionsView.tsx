import { Emblem } from '../components/Emblem';
import { useCampaign } from '../data';
import type { Faction } from '../types';

function Donut({ value, color }: { value: number | null; color: string }) {
  const pct = value ?? 0;
  return (
    <div className="donut" style={{ ['--p' as string]: pct, ['--f' as string]: color }} aria-label={`Win rate ${value ?? 0}%`}>
      <div className="donut-in">
        <b className="mono">{value === null ? '—' : `${Math.round(value)}%`}</b>
        <small>win rate</small>
      </div>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string | number; accent?: boolean }) {
  return (
    <div className={accent ? 'stat is-accent' : 'stat'}>
      <b className="mono">{value}</b>
      <small>{label}</small>
    </div>
  );
}

function FactionCard({ f, rank }: { f: Faction; rank: number }) {
  const { campaign, planetById } = useCampaign();
  const s = f.stats;
  const total = campaign.totals.territories;
  const home = f.homePlanetId ? planetById(f.homePlanetId) : undefined;
  const holdings = campaign.planets
    .map((p) => ({ p, n: p.territories.filter((t) => t.ownerId === f.id).length }))
    .filter((h) => h.n > 0)
    .sort((a, b) => b.n - a.n);

  return (
    <article className="faction-card panel" style={{ ['--f' as string]: f.color }}>
      <header className="fc-banner">
        <span className="fc-rank mono">#{rank}</span>
        <Emblem faction={f} size={84} />
        <div className="fc-title">
          <h2>{f.name}</h2>
          <span>{f.subtitle}</span>
          {home && <small>Capital: {home.name}</small>}
        </div>
        <Donut value={s.winPercentage} color={f.color} />
      </header>

      <div className="fc-control">
        <div className="fc-control-top">
          <span>Territories held</span>
          <b className="mono">{s.territoriesControlled}<i> / {total}</i></b>
        </div>
        <div className="meter"><i style={{ width: `${(s.territoriesControlled / total) * 100}%` }} /></div>
      </div>

      <div className="stat-grid">
        <Stat label="Battles" value={s.battles} />
        <Stat label="Victories" value={s.victories} accent />
        <Stat label="Defeats" value={s.defeats} />
        <Stat label="Win %" value={s.winPercentage === null ? '—' : `${s.winPercentage}%`} />
        <Stat label="Conquered" value={s.territoriesConquered} accent />
        <Stat label="Lost" value={s.territoriesLost} />
      </div>

      <div className="fc-split">
        <div><small>As attacker</small><b className="mono">{s.attackVictories}<i> / {s.attacks}</i></b></div>
        <div><small>As defender</small><b className="mono">{s.defenceVictories}<i> / {s.defences}</i></b></div>
      </div>

      <div className="fc-holdings">
        <small>Holdings</small>
        <ul>
          {holdings.map(({ p, n }) => (
            <li key={p.id}><span>{p.name}</span><b className="mono">{n}/{p.territories.length}</b></li>
          ))}
        </ul>
      </div>
    </article>
  );
}

export default function FactionsView() {
  const { factions, campaign } = useCampaign();
  const ranked = [...factions].sort(
    (a, b) => b.stats.territoriesControlled - a.stats.territoriesControlled
      || b.stats.victories - a.stats.victories || a.name.localeCompare(b.name),
  );
  const total = campaign.totals.territories;
  return (
    <div className="page">
      <header className="page-head">
        <span className="eyebrow">Order of battle</span>
        <h1>The Five Powers</h1>
        <p>Standings of every faction in the {campaign.sector.name}, ranked by territory held.</p>
      </header>

      <section className="panel sector-control">
        <div className="sc-label"><span>Sector control</span><span className="muted mono">{total} territories{campaign.totals.contested > 0 ? ` · ${campaign.totals.contested} contested` : ''}</span></div>
        <div className="sc-bar">
          {ranked.map((f) => (
            <div key={f.id} style={{ flexGrow: f.stats.territoriesControlled, background: f.color }} title={`${f.name}: ${f.stats.territoriesControlled}`}>
              {f.stats.territoriesControlled > 0 && <span className="mono">{f.stats.territoriesControlled}</span>}
            </div>
          ))}
          {campaign.totals.contested > 0 && (
            <div className="sc-contested" style={{ flexGrow: campaign.totals.contested }} title={`Contested: ${campaign.totals.contested}`}>
              <span className="mono">{campaign.totals.contested}</span>
            </div>
          )}
        </div>
      </section>

      <div className="faction-grid">
        {ranked.map((f, i) => <FactionCard key={f.id} f={f} rank={i + 1} />)}
      </div>
    </div>
  );
}
