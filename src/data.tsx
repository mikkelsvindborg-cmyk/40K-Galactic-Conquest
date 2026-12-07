import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { CONTESTED } from './contested';
import type { Backend, AuthUser } from './lib/backend';
import { StaleLogError } from './lib/backend';
import { deriveCampaign, deriveTerritoryDetail } from './lib/derive';
import { registerBattle as registerBattleFlow } from './lib/register';
import { BattleError } from './lib/rules';
import type {
  Battle, BattleInput, BattleRecord, Campaign, CampaignMeta, Faction, IntegrityIssue, Planet, RegisterResult,
  Territory, TerritoryDetail, WorldConfig,
} from './types';

interface CampaignContextValue {
  campaign: Campaign;
  battles: Battle[];
  factions: Faction[];
  meta: CampaignMeta;
  user: AuthUser;
  backend: Backend;
  isOwner: boolean;
  issues: IntegrityIssue[];
  /** Looks up a faction. `null` (no owner) returns the "Contested" pseudo-faction. */
  factionById: (id: string | null | undefined) => Faction;
  planetById: (id: string) => Planet | undefined;
  territoryById: (id: string) => (Territory & { planet: Planet }) | undefined;
  territoryDetail: (id: string) => TerritoryDetail | null;
  registerBattle: (input: BattleInput) => Promise<RegisterResult>;
  setMembers: (emails: string[]) => Promise<void>;
  leaveCampaign: () => void;
}

const Ctx = createContext<CampaignContextValue | null>(null);

export function useCampaign(): CampaignContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useCampaign outside provider');
  return v;
}

interface ProviderProps {
  backend: Backend;
  campaignId: string;
  user: AuthUser;
  onLeave: () => void;
  children: ReactNode;
}

export function CampaignProvider({ backend, campaignId, user, onLeave, children }: ProviderProps) {
  const [meta, setMeta] = useState<CampaignMeta | null | undefined>(undefined);
  const [world, setWorld] = useState<WorldConfig | null | undefined>(undefined);
  const [records, setRecords] = useState<BattleRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMeta(undefined); setWorld(undefined); setRecords(null); setError(null);
    return backend.watchCampaign(campaignId, { onMeta: setMeta, onWorld: setWorld, onBattles: setRecords, onError: setError });
  }, [backend, campaignId]);

  const derived = useMemo(() => (world && records ? deriveCampaign(world, records) : null), [world, records]);

  // always read the latest log inside callbacks without re-creating them
  const latest = useMemo(() => ({ world, records }), [world, records]);

  const registerBattle = useCallback(async (input: BattleInput): Promise<RegisterResult> => {
    if (!latest.world || !latest.records) throw new BattleError({}, 'The campaign has not finished loading.');
    try {
      return await registerBattleFlow(backend, campaignId, latest.world, latest.records, input, user.email);
    } catch (e) {
      if (e instanceof StaleLogError) throw new BattleError({}, e.message, true);
      throw e;
    }
  }, [backend, campaignId, latest, user.email]);

  const setMembers = useCallback((emails: string[]) => backend.setMembers(campaignId, emails), [backend, campaignId]);

  const value = useMemo<CampaignContextValue | null>(() => {
    if (!derived || !meta) return null;
    const { campaign, battles, issues } = derived;
    const factionMap = new Map(campaign.factions.map((f) => [f.id, f]));
    const planetMap = new Map(campaign.planets.map((p) => [p.id, p]));
    const territoryMap = new Map<string, Territory & { planet: Planet }>();
    for (const p of campaign.planets) for (const t of p.territories) territoryMap.set(t.id, { ...t, planet: p });
    return {
      campaign, battles, issues, meta, user, backend,
      isOwner: meta.ownerEmail === user.email,
      factions: campaign.factions,
      factionById: (id) => (id == null ? CONTESTED : factionMap.get(id) ?? campaign.factions[0]),
      planetById: (id) => planetMap.get(id),
      territoryById: (id) => territoryMap.get(id),
      territoryDetail: (id) => deriveTerritoryDetail(derived, id),
      registerBattle, setMembers, leaveCampaign: onLeave,
    };
  }, [derived, meta, user, backend, registerBattle, setMembers, onLeave]);

  if (error || meta === null || world === null) {
    return (
      <div className="boot">
        <div className="boot-card">
          <h1>Vox-link severed</h1>
          <p>{error ?? 'This campaign could not be found, or you are not a member of it.'}</p>
          <button className="btn" onClick={onLeave}>Back to campaigns</button>
        </div>
      </div>
    );
  }
  if (!value) {
    return (
      <div className="boot">
        <div className="boot-card"><div className="boot-spinner" /><p>Establishing link to the sector…</p></div>
      </div>
    );
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function formatDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function todayLocalISO(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}
