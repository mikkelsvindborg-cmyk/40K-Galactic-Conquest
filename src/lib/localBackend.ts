import { StaleLogError, type AuthUser, type Backend, type CampaignHandlers } from './backend';
import type { BattleRecord, CampaignMeta, WorldConfig } from '../types';

interface Store { campaigns: Record<string, { meta: CampaignMeta; world: WorldConfig; battles: BattleRecord[] }> }

/**
 * In-memory backend with optional localStorage persistence. Used for demo mode (no Firebase
 * configured) and for tests. Single browser only: data never leaves the device.
 */
export function createLocalBackend(opts: { storageKey?: string; user?: AuthUser | null } = {}): Backend {
  const key = opts.storageKey;
  const load = (): Store => {
    if (key) { try { const raw = localStorage.getItem(key); if (raw) return JSON.parse(raw) as Store; } catch { /* ignore */ } }
    return { campaigns: {} };
  };
  let store = load();
  const listeners = new Set<() => void>();
  const persist = () => {
    if (key) { try { localStorage.setItem(key, JSON.stringify(store)); } catch { /* ignore */ } }
    listeners.forEach((l) => l());
  };
  let user: AuthUser | null = opts.user === undefined ? { email: 'commander@demo.local', name: 'Demo Commander' } : opts.user;
  const authCbs = new Set<(u: AuthUser | null) => void>();

  return {
    mode: 'demo',
    onAuth(cb) { authCbs.add(cb); cb(user); return () => authCbs.delete(cb); },
    async signIn() { user = { email: 'commander@demo.local', name: 'Demo Commander' }; authCbs.forEach((c) => c(user)); },
    async signOut() { user = null; authCbs.forEach((c) => c(user)); },
    watchCampaigns(email, cb) {
      const emit = () => cb(Object.values(store.campaigns).map((c) => c.meta).filter((m) => m.memberEmails.includes(email.toLowerCase())));
      listeners.add(emit); emit();
      return () => listeners.delete(emit);
    },
    async createCampaign(name, world, ownerEmail) {
      const id = `c${Object.keys(store.campaigns).length + 1}`;
      const email = ownerEmail.toLowerCase();
      store.campaigns[id] = { meta: { id, name, ownerEmail: email, memberEmails: [email] }, world, battles: [] };
      persist();
      return id;
    },
    watchCampaign(id, h: CampaignHandlers) {
      const emit = () => {
        const c = store.campaigns[id];
        h.onMeta(c ? c.meta : null); h.onWorld(c ? c.world : null); h.onBattles(c ? [...c.battles] : []);
      };
      listeners.add(emit); emit();
      return () => listeners.delete(emit);
    },
    async appendBattle(id, expectedCount, make) {
      const c = store.campaigns[id];
      if (!c) throw new Error('Campaign not found');
      if (c.battles.length !== expectedCount) throw new StaleLogError();
      const rec = make(c.battles.length + 1);
      c.battles = [...c.battles, rec];
      persist();
      return rec;
    },
    async setMembers(id, emails) {
      const c = store.campaigns[id];
      if (!c) throw new Error('Campaign not found');
      c.meta = { ...c.meta, memberEmails: [...new Set([c.meta.ownerEmail, ...emails.map((e) => e.toLowerCase())])] };
      persist();
    },
  };
}
