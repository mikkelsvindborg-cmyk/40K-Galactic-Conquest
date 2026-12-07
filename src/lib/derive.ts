/**
 * Derives everything the UI shows (ownership, statistics, territory chronicles) from the
 * static world config plus the append-only battle log. Ownership is never stored as a
 * mutable value: it is always the result of replaying the log.
 */
import type {
  Battle, BattleRecord, Campaign, Faction, FactionStats, IntegrityIssue, Planet, Territory, TerritoryDetail,
  WorldConfig,
} from '../types';
import { formatBattleId, resolveOutcome } from './rules';

export function sortBattles<T extends { id: number }>(battles: T[]): T[] {
  return [...battles].sort((a, b) => a.id - b.id);
}

export interface Derived {
  campaign: Campaign;
  /** newest first (by date, then id) */
  battles: Battle[];
  owners: Map<string, string | null>;
  issues: IntegrityIssue[];
}

export function deriveCampaign(world: WorldConfig, records: BattleRecord[]): Derived {
  const log = sortBattles(records);
  const terrInfo = new Map<string, { code: string; name: string; planetId: string; planetName: string; initial: string | null }>();
  for (const p of world.planets) {
    for (const t of p.territories) terrInfo.set(t.id, { code: t.code, name: t.name, planetId: p.id, planetName: p.name, initial: t.owner });
  }

  const owners = new Map<string, string | null>([...terrInfo].map(([id, t]) => [id, t.initial]));
  const battleCount = new Map<string, number>();
  const issues: IntegrityIssue[] = [];
  const stats = new Map<string, Record<keyof FactionStats, number> & { wins: number }>();
  const blank = () => ({
    battles: 0, victories: 0, defeats: 0, winPercentage: 0, territoriesControlled: 0, territoriesConquered: 0,
    territoriesLost: 0, attacks: 0, attackVictories: 0, defences: 0, defenceVictories: 0, wins: 0,
  });
  for (const f of world.factions) stats.set(f.id, blank());
  let conquests = 0;

  for (const b of log) {
    const label = b.displayId || formatBattleId(b.id);
    const info = terrInfo.get(b.territoryId);
    if (!info) { issues.push({ battleId: label, message: `refers to unknown territory "${b.territoryId}"` }); continue; }
    const prev = owners.get(b.territoryId) ?? null;
    const expected = resolveOutcome(prev, b.attackerId, b.winnerId);
    if (b.previousOwnerId !== prev) {
      issues.push({ battleId: label, message: `records previous owner "${b.previousOwnerId ?? 'contested'}" but the replayed history says "${prev ?? 'contested'}"` });
    }
    if (b.newOwnerId !== expected.newOwnerId || b.ownershipChanged !== expected.ownershipChanged) {
      issues.push({ battleId: label, message: 'its recorded outcome does not follow the conquest rules' });
    }
    // The replayed result wins: the log is the source of truth, rules decide the outcome.
    owners.set(b.territoryId, expected.newOwnerId);
    battleCount.set(b.territoryId, (battleCount.get(b.territoryId) ?? 0) + 1);

    const a = stats.get(b.attackerId), d = stats.get(b.defenderId);
    if (a) { a.battles++; a.attacks++; if (b.winnerId === b.attackerId) { a.victories++; a.attackVictories++; } }
    if (d) { d.battles++; d.defences++; if (b.winnerId === b.defenderId) { d.victories++; d.defenceVictories++; } }
    if (expected.ownershipChanged) {
      conquests++;
      const to = stats.get(expected.newOwnerId);
      if (to) to.territoriesConquered++;
      if (prev) { const from = stats.get(prev); if (from) from.territoriesLost++; }
    }
  }
  for (const o of owners.values()) if (o) { const s = stats.get(o); if (s) s.territoriesControlled++; }

  const factions: Faction[] = world.factions.map((f) => {
    const s = stats.get(f.id)!;
    return {
      ...f, emblemUrl: null,
      stats: {
        battles: s.battles, victories: s.victories, defeats: s.battles - s.victories,
        winPercentage: s.battles ? Math.round((s.victories / s.battles) * 1000) / 10 : null,
        territoriesControlled: s.territoriesControlled, territoriesConquered: s.territoriesConquered,
        territoriesLost: s.territoriesLost, attacks: s.attacks, attackVictories: s.attackVictories,
        defences: s.defences, defenceVictories: s.defenceVictories,
      },
    };
  });

  const planets: Planet[] = world.planets.map((p) => ({
    id: p.id, name: p.name, system: p.system, description: p.description, x: p.x, y: p.y, radius: p.radius,
    territories: p.territories.map<Territory>((t) => ({
      id: t.id, code: t.code, name: t.name, planetId: p.id,
      ownerId: owners.get(t.id) ?? null, initialOwnerId: t.owner, battleCount: battleCount.get(t.id) ?? 0,
    })),
  }));

  const battles: Battle[] = log
    .filter((b) => terrInfo.has(b.territoryId))
    .map((b) => {
      const info = terrInfo.get(b.territoryId)!;
      return {
        ...b, displayId: b.displayId || formatBattleId(b.id),
        territoryName: info.name, territoryCode: info.code, planetId: info.planetId, planetName: info.planetName,
      };
    })
    .sort((x, y) => (x.date === y.date ? y.id - x.id : x.date < y.date ? 1 : -1));

  return {
    campaign: {
      sector: world.sector, pointsOptions: world.pointsOptions, factions, planets, lanes: world.lanes,
      totals: {
        battles: log.length,
        territories: planets.reduce((n, p) => n + p.territories.length, 0),
        conquests,
        contested: [...owners.values()].filter((o) => o === null).length,
      },
    },
    battles, owners, issues,
  };
}

export function deriveTerritoryDetail(derived: Derived, territoryId: string): TerritoryDetail | null {
  const planet = derived.campaign.planets.find((p) => p.territories.some((t) => t.id === territoryId));
  const t = planet?.territories.find((x) => x.id === territoryId);
  if (!planet || !t) return null;
  const mine = derived.battles.filter((b) => b.territoryId === territoryId); // already newest-first
  return {
    id: t.id, code: t.code, name: t.name, planetId: planet.id, planetName: planet.name,
    ownerId: t.ownerId, initialOwnerId: t.initialOwnerId, battles: mine,
    ownershipHistory: [
      { type: 'initial', factionId: t.initialOwnerId, date: null, battleId: null },
      ...[...mine].reverse().filter((b) => b.ownershipChanged).map((b) => ({
        type: 'conquest' as const, factionId: b.newOwnerId, fromFactionId: b.previousOwnerId,
        date: b.date, battleId: b.displayId,
      })),
    ],
  };
}
