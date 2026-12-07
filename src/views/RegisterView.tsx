import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { BattleError } from '../lib/rules';
import { Emblem } from '../components/Emblem';
import { formatDate, todayLocalISO, useCampaign } from '../data';
import type { RegisterResult } from '../types';

interface Props {
  prefillTerritoryId: string | null;
  onShowOnMap: (r: RegisterResult) => void;
  onOpenHistory: () => void;
}

type Side = 'attacker' | 'defender' | '';

export default function RegisterView({ prefillTerritoryId, onShowOnMap, onOpenHistory }: Props) {
  const { campaign, factions, factionById, territoryById, registerBattle } = useCampaign();
  const today = todayLocalISO();

  const [date, setDate] = useState(today);
  const [attackerId, setAttackerId] = useState('');
  const [territoryId, setTerritoryId] = useState(prefillTerritoryId ?? '');
  const [opponentId, setOpponentId] = useState('');
  const [winnerSide, setWinnerSide] = useState<Side>('');
  const [pointsChoice, setPointsChoice] = useState(String(campaign.pointsOptions[Math.min(2, campaign.pointsOptions.length - 1)] ?? 1000));
  const [customPoints, setCustomPoints] = useState('');
  const [attackerVp, setAttackerVp] = useState('');
  const [defenderVp, setDefenderVp] = useState('');
  const [narrative, setNarrative] = useState('');

  const [busy, setBusy] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [result, setResult] = useState<RegisterResult | null>(null);

  useEffect(() => { if (prefillTerritoryId) setTerritoryId(prefillTerritoryId); }, [prefillTerritoryId]);

  const territory = territoryId ? territoryById(territoryId) : undefined;
  // A contested territory has no holder: the player picks the opponent, and the winner claims it.
  const contested = !!territory && territory.ownerId === null;
  const defenderId = territory ? (territory.ownerId ?? (opponentId !== attackerId ? opponentId : '')) : '';
  const attacker = attackerId ? factionById(attackerId) : undefined;
  const defender = defenderId ? factionById(defenderId) : undefined;
  const points = pointsChoice === 'custom' ? customPoints : pointsChoice;
  const winnerId = winnerSide === 'attacker' ? attackerId : winnerSide === 'defender' ? defenderId : '';

  // an attacker cannot attack its own territory
  useEffect(() => {
    if (territory && attackerId && territory.ownerId === attackerId) setTerritoryId('');
  }, [attackerId, territory]);

  const territoryGroups = useMemo(
    () => campaign.planets
      .map((p) => ({ p, ts: p.territories.filter((t) => t.ownerId !== attackerId) }))
      .filter((g) => g.ts.length),
    [campaign.planets, attackerId],
  );

  const vpWarning = (() => {
    if (!winnerSide || attackerVp === '' || defenderVp === '') return null;
    const a = Number(attackerVp), d = Number(defenderVp);
    if (Number.isNaN(a) || Number.isNaN(d) || a === d) return null;
    if ((winnerSide === 'attacker') !== (a > d)) return 'The winner has fewer victory points than the loser. Check for a typo — or ignore this if the game ended by concession.';
    return null;
  })();

  const err = (k: string) => fieldErrors[k] && <p className="field-error">{fieldErrors[k]}</p>;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFormError(null);
    setFieldErrors({});
    try {
      const res = await registerBattle({
        date,
        attackerId,
        defenderId,
        territoryId,
        winnerId,
        points: points === '' ? NaN : Number(points),
        attackerVp: attackerVp === '' ? null : Number(attackerVp),
        defenderVp: defenderVp === '' ? null : Number(defenderVp),
        narrative,
      });
      setResult(res);
    } catch (ex) {
      if (ex instanceof BattleError) {
        setFieldErrors(ex.fields);
        setFormError(Object.keys(ex.fields).length ? 'Please correct the highlighted fields.' : ex.message);
      } else {
        const m = ex instanceof Error ? ex.message : '';
        setFormError(/permission|insufficient/i.test(m)
          ? 'The campaign refused this write (you may have been removed, or the security rules rejected the battle).'
          : `Could not save the battle. ${m}`.trim());
      }
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setResult(null);
    setAttackerId(''); setTerritoryId(''); setOpponentId(''); setWinnerSide('');
    setAttackerVp(''); setDefenderVp(''); setNarrative(''); setDate(todayLocalISO());
  }

  if (result) {
    const b = result.battle;
    const win = factionById(b.winnerId);
    const prev = factionById(b.previousOwnerId);
    return (
      <div className="page page-narrow">
        <div className="panel result-card" style={{ ['--c' as string]: win.color }}>
          <span className="eyebrow">Battle {b.displayId} recorded</span>
          <Emblem faction={win} size={92} />
          <h1>{win.name} victorious</h1>
          {prev.id === '__contested' ? (
            <p className="result-line is-conquest">
              <b>{b.territoryName}</b> ({b.planetName}) has been claimed by <b style={{ color: win.color }}>{win.name}</b>.
              The map has been updated.
            </p>
          ) : result.ownershipChanged ? (
            <p className="result-line is-conquest">
              <b>{b.territoryName}</b> ({b.planetName}) has been captured from <b style={{ color: prev.color }}>{prev.name}</b>.
              The map has been updated.
            </p>
          ) : (
            <p className="result-line">
              <b style={{ color: prev.color }}>{prev.name}</b> held <b>{b.territoryName}</b> ({b.planetName}). Territorial control is unchanged.
            </p>
          )}
          <p className="muted">{formatDate(b.date)} · {b.points} points · permanently recorded</p>
          <div className="result-actions">
            <button className="btn" onClick={() => onShowOnMap(result)}>View on the map</button>
            <button className="btn btn-ghost" onClick={onOpenHistory}>Open chronicle</button>
            <button className="btn btn-ghost" onClick={reset}>Register another</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <header className="page-head">
        <span className="eyebrow">War room</span>
        <h1>Register a Battle</h1>
        <p>Record a finished tabletop game. If the attacker wins, they take the territory. On contested ground, whoever wins claims it.</p>
      </header>

      <form className="register" onSubmit={submit} noValidate>
        <div className="reg-main panel">
          <section>
            <h3 className="step"><span>1</span> Attacker</h3>
            <div className="faction-pick">
              {factions.map((f) => (
                <button
                  type="button" key={f.id}
                  className={attackerId === f.id ? 'fp is-on' : 'fp'}
                  style={{ ['--f' as string]: f.color }}
                  onClick={() => setAttackerId(f.id)}
                  aria-pressed={attackerId === f.id}
                >
                  <Emblem faction={f} size={34} />
                  <span>{f.shortName}</span>
                </button>
              ))}
            </div>
            {err('attackerId')}
          </section>

          <section>
            <h3 className="step"><span>2</span> Contested territory</h3>
            <select value={territoryId} onChange={(e) => setTerritoryId(e.target.value)} aria-label="Contested territory" className={fieldErrors.territoryId ? 'invalid' : ''}>
              <option value="">{attackerId ? 'Select a territory to attack…' : 'Select a territory…'}</option>
              {territoryGroups.map(({ p, ts }) => (
                <optgroup key={p.id} label={`${p.name} — ${p.system}`}>
                  {ts.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.code}) — {t.ownerId === null ? 'contested' : `held by ${factionById(t.ownerId).shortName}`}</option>)}
                </optgroup>
              ))}
            </select>
            {err('territoryId')}
            {contested && (
              <div className="opponent-pick">
                <p className="contested-note">No faction holds this territory yet. Choose who is fighting for it; the winner claims it.</p>
                <h4 className="mini-label">Opponent</h4>
                <div className="faction-pick">
                  {factions.filter((f) => f.id !== attackerId).map((f) => (
                    <button
                      type="button" key={f.id}
                      className={opponentId === f.id ? 'fp is-on' : 'fp'}
                      style={{ ['--f' as string]: f.color }}
                      onClick={() => setOpponentId(f.id)}
                      aria-pressed={opponentId === f.id}
                    >
                      <Emblem faction={f} size={30} />
                      <span>{f.shortName}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {defender && !contested && (
              <div className="defender-card" style={{ ['--f' as string]: defender.color }}>
                <Emblem faction={defender} size={38} />
                <div><small>Defender (current holder)</small><b>{defender.name}</b></div>
              </div>
            )}
            {err('defenderId')}
          </section>

          <section>
            <h3 className="step"><span>3</span> Result</h3>
            <div className="winner-pick">
              <button
                type="button" disabled={!attacker || !defender}
                className={winnerSide === 'attacker' ? 'wp is-on' : 'wp'}
                style={{ ['--f' as string]: attacker?.color ?? '#667' }}
                onClick={() => setWinnerSide('attacker')} aria-pressed={winnerSide === 'attacker'}
              >
                <small>Attacker wins</small>
                <b>{attacker?.shortName ?? '—'}</b>
                <span>{contested ? 'Claims the territory' : 'Territory is captured'}</span>
              </button>
              <button
                type="button" disabled={!attacker || !defender}
                className={winnerSide === 'defender' ? 'wp is-on' : 'wp'}
                style={{ ['--f' as string]: defender?.color ?? '#667' }}
                onClick={() => setWinnerSide('defender')} aria-pressed={winnerSide === 'defender'}
              >
                <small>{contested ? 'Opponent wins' : 'Defender wins'}</small>
                <b>{defender?.shortName ?? '—'}</b>
                <span>{contested ? 'Claims the territory' : 'Territory is held'}</span>
              </button>
            </div>
            {err('winnerId')}
          </section>

          <section className="grid-3">
            <label>Date
              <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} className={fieldErrors.date ? 'invalid' : ''} />
              {err('date')}
            </label>
            <label>Battle size
              <select value={pointsChoice} onChange={(e) => setPointsChoice(e.target.value)}>
                {campaign.pointsOptions.map((p) => <option key={p} value={p}>{p} points</option>)}
                <option value="custom">Custom…</option>
              </select>
              {pointsChoice === 'custom' && (
                <input type="number" min={100} step={50} placeholder="Points" value={customPoints} onChange={(e) => setCustomPoints(e.target.value)} className={fieldErrors.points ? 'invalid' : ''} />
              )}
              {err('points')}
            </label>
            <div />
          </section>

          <section className="grid-3">
            <label>{attacker ? `${attacker.shortName} victory points` : 'Attacker victory points'} <em>optional</em>
              <input type="number" min={0} inputMode="numeric" value={attackerVp} onChange={(e) => setAttackerVp(e.target.value)} className={fieldErrors.attackerVp ? 'invalid' : ''} />
              {err('attackerVp')}
            </label>
            <label>{defender ? `${defender.shortName} victory points` : 'Defender victory points'} <em>optional</em>
              <input type="number" min={0} inputMode="numeric" value={defenderVp} onChange={(e) => setDefenderVp(e.target.value)} className={fieldErrors.defenderVp ? 'invalid' : ''} />
              {err('defenderVp')}
            </label>
            <div />
          </section>
          {vpWarning && <p className="warn">{vpWarning}</p>}

          <section>
            <label>Battle report <em>optional</em>
              <textarea rows={4} maxLength={4000} value={narrative} onChange={(e) => setNarrative(e.target.value)} placeholder="How did the battle unfold? Heroic last stands, tragic blunders, the dice that betrayed you…" />
              <span className="counter muted small">{narrative.length} / 4000</span>
              {err('narrative')}
            </label>
          </section>

          {formError && <p className="form-error" role="alert">{formError}</p>}
        </div>

        <aside className="reg-brief panel">
          <span className="eyebrow">Briefing</span>
          <div className="brief-match">
            <div className="bf" style={{ ['--f' as string]: attacker?.color ?? '#556' }}>
              {attacker ? <Emblem faction={attacker} size={64} /> : <div className="bf-empty">?</div>}
              <b>{attacker?.shortName ?? 'Attacker'}</b>
            </div>
            <span className="brief-vs">VS</span>
            <div className="bf" style={{ ['--f' as string]: defender?.color ?? '#556' }}>
              {defender ? <Emblem faction={defender} size={64} /> : <div className="bf-empty">?</div>}
              <b>{defender?.shortName ?? (contested ? 'Opponent' : 'Defender')}</b>
            </div>
          </div>
          {territory ? (
            <>
              <p className="brief-terr"><b>{territory.name}</b><span className="muted">{territory.planet.name} · {territory.code}</span></p>
              {attacker && defender && (
                <ul className="stakes">
                  {contested ? (
                    <>
                      <li><b style={{ color: attacker.color }}>{attacker.shortName} wins</b> — claims {territory.name}.</li>
                      <li><b style={{ color: defender.color }}>{defender.shortName} wins</b> — claims {territory.name}.</li>
                    </>
                  ) : (
                    <>
                      <li><b style={{ color: attacker.color }}>{attacker.shortName} wins</b> — {territory.name} passes from {defender.shortName} to {attacker.shortName}.</li>
                      <li><b style={{ color: defender.color }}>{defender.shortName} wins</b> — {defender.shortName} keeps control.</li>
                    </>
                  )}
                </ul>
              )}
            </>
          ) : (
            <p className="muted">Choose an attacker and a territory to see what is at stake.</p>
          )}
          <button className="btn btn-big" type="submit" disabled={busy || !attackerId || !territoryId || !defenderId || !winnerSide || !points}>
            {busy ? 'Recording…' : 'Record battle'}
          </button>
          <p className="muted small center">Battle records are permanent and cannot be edited.</p>
        </aside>
      </form>
    </div>
  );
}
