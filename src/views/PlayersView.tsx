import { useState, type FormEvent } from 'react';
import { useCampaign } from '../data';

export default function PlayersView() {
  const { meta, isOwner, setMembers, issues, user, backend, leaveCampaign } = useCampaign();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function run(next: string[]) {
    setBusy(true); setErr(null);
    try { await setMembers(next); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  }
  function add(e: FormEvent) {
    e.preventDefault();
    const v = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { setErr('Enter a valid e-mail address.'); return; }
    if (meta.memberEmails.includes(v)) { setErr('That address is already a player.'); return; }
    setEmail('');
    void run([...meta.memberEmails, v]);
  }

  return (
    <div className="page page-narrow">
      <header className="page-head">
        <span className="eyebrow">Command</span>
        <h1>{meta.name}</h1>
        <p>Players sign in with the Google account for the e-mail address listed here.</p>
      </header>

      <section className="panel pad">
        <h3 className="mp-sub">Players ({meta.memberEmails.length})</h3>
        <ul className="member-list">
          {meta.memberEmails.map((m) => (
            <li key={m}>
              <span className="mono">{m}</span>
              {m === meta.ownerEmail && <span className="badge">campaign master</span>}
              {m === user.email && <span className="badge">you</span>}
              {isOwner && m !== meta.ownerEmail && (
                <button className="link-btn" disabled={busy} onClick={() => void run(meta.memberEmails.filter((x) => x !== m))}>Remove</button>
              )}
            </li>
          ))}
        </ul>
        {isOwner ? (
          <form className="gate-row" onSubmit={add}>
            <input type="email" value={email} placeholder="friend@gmail.com" onChange={(e) => setEmail(e.target.value)} />
            <button className="btn" disabled={busy || !email.trim()}>Add player</button>
          </form>
        ) : <p className="muted">Only the campaign master can add or remove players.</p>}
        {err && <p className="error-text">{err}</p>}
      </section>

      <section className="panel pad">
        <h3 className="mp-sub">Archive integrity</h3>
        {issues.length === 0
          ? <p className="muted">The battle log replays cleanly: every recorded outcome follows the conquest rules.</p>
          : (
            <>
              <p className="error-text">{issues.length} record(s) disagree with the replayed history:</p>
              <ul className="member-list">{issues.map((i, n) => <li key={n}><b className="mono">{i.battleId}</b> {i.message}</li>)}</ul>
            </>
          )}
      </section>

      <section className="panel pad">
        <p className="muted small">
          Storage: {backend.mode === 'firebase' ? 'Firebase (shared, live)' : 'demo mode - this browser only. Configure Firebase to share the campaign (see README).'}
        </p>
        <div className="gate-row">
          <button className="btn btn-ghost" onClick={leaveCampaign}>Switch campaign</button>
          <button className="btn btn-ghost" onClick={() => void backend.signOut()}>Sign out</button>
        </div>
      </section>
    </div>
  );
}
