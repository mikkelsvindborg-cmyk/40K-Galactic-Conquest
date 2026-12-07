import { useEffect, useState, type ReactNode } from 'react';
import defaultWorld from './config/campaign.json';
import { CampaignProvider } from './data';
import type { AuthUser, Backend } from './lib/backend';
import type { CampaignMeta, WorldConfig } from './types';

const LAST_KEY = 'galactic-conquest-last-campaign';

function Card({ children }: { children: ReactNode }) {
  return <div className="boot"><div className="gate-card panel">{children}</div></div>;
}

function Spinner({ text }: { text: string }) {
  return <div className="boot"><div className="boot-card"><div className="boot-spinner" /><p>{text}</p></div></div>;
}

function friendly(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/permission|insufficient/i.test(m)) return 'The database refused this action. Only the e-mail addresses listed in firestore.rules (creators) may create campaigns.';
  if (/popup-closed|cancelled-popup/i.test(m)) return 'Sign-in was cancelled.';
  return m;
}

function SignIn({ backend }: { backend: Backend }) {
  const [err, setErr] = useState<string | null>(null);
  return (
    <Card>
      <span className="eyebrow">Galactic Conquest</span>
      <h1>Identify yourself, Commander</h1>
      <p className="muted">Sign in with the Google account your campaign master invited.</p>
      <button className="btn btn-big" onClick={() => backend.signIn().catch((e) => setErr(friendly(e)))}>Sign in with Google</button>
      {err && <p className="error-text">{err}</p>}
    </Card>
  );
}

function CampaignPicker({ backend, user, list, onOpen }: {
  backend: Backend; user: AuthUser; list: CampaignMeta[]; onOpen: (id: string) => void;
}) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function create() {
    setBusy(true); setErr(null);
    try {
      const id = await backend.createCampaign(name.trim(), defaultWorld as unknown as WorldConfig, user.email);
      onOpen(id);
    } catch (e) { setErr(friendly(e)); } finally { setBusy(false); }
  }

  return (
    <Card>
      <span className="eyebrow">{user.name ?? user.email}</span>
      <h1>{list.length ? 'Choose a campaign' : 'No campaign yet'}</h1>
      {list.length === 0 && (
        <p className="muted">
          <b className="mono">{user.email}</b> is not a member of any campaign. Ask your campaign master to add this
          address under <i>Players</i>, or start your own below.
        </p>
      )}
      {list.length > 0 && (
        <div className="stack">
          {list.map((c) => (
            <button key={c.id} className="btn btn-ghost btn-big" onClick={() => onOpen(c.id)}>
              {c.name}<small className="muted"> · {c.memberEmails.length} players</small>
            </button>
          ))}
        </div>
      )}
      <h3 className="mp-sub">Start a new campaign</h3>
      <div className="gate-row">
        <input value={name} maxLength={80} placeholder="Campaign name, e.g. The Ultramar Crusade" onChange={(e) => setName(e.target.value)} />
        <button className="btn" disabled={busy || !name.trim()} onClick={create}>{busy ? 'Creating…' : 'Create'}</button>
      </div>
      {err && <p className="error-text">{err}</p>}
      <button className="link-btn" onClick={() => void backend.signOut()}>Sign out</button>
    </Card>
  );
}

/** Auth → campaign selection → campaign. Renders `children` inside a CampaignProvider. */
export default function Gate({ backend, children }: { backend: Backend; children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null | undefined>(undefined);
  const [list, setList] = useState<CampaignMeta[] | null>(null);
  const [listErr, setListErr] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [autoPicked, setAutoPicked] = useState(false);

  useEffect(() => backend.onAuth((u) => { setUser(u); if (!u) { setList(null); setOpenId(null); setAutoPicked(false); } }), [backend]);

  useEffect(() => {
    if (!user) return;
    setListErr(null);
    return backend.watchCampaigns(user.email, setList, (m) => setListErr(friendly(m)));
  }, [backend, user]);

  // open the last used campaign, or the only one, once
  useEffect(() => {
    if (!list || autoPicked || openId) return;
    const last = localStorage.getItem(LAST_KEY);
    const pick = list.find((c) => c.id === last) ?? (list.length === 1 ? list[0] : null);
    setAutoPicked(true);
    if (pick) setOpenId(pick.id);
  }, [list, autoPicked, openId]);

  const open = (id: string) => { try { localStorage.setItem(LAST_KEY, id); } catch { /* ignore */ } setOpenId(id); };
  const leave = () => { try { localStorage.removeItem(LAST_KEY); } catch { /* ignore */ } setOpenId(null); };

  if (user === undefined) return <Spinner text="Contacting the sector command…" />;
  if (user === null) return <SignIn backend={backend} />;
  if (listErr) return <Card><h1>Vox-link severed</h1><p className="error-text">{listErr}</p><button className="btn" onClick={() => void backend.signOut()}>Sign out</button></Card>;
  if (!list) return <Spinner text="Looking up your campaigns…" />;
  if (!openId) return <CampaignPicker backend={backend} user={user} list={list} onOpen={open} />;
  return <CampaignProvider backend={backend} campaignId={openId} user={user} onLeave={leave}>{children}</CampaignProvider>;
}
