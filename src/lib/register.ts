import type { Backend } from './backend';
import { deriveCampaign } from './derive';
import { formatBattleId, resolveOutcome, validateBattle } from './rules';
import type { BattleInput, BattleRecord, RegisterResult, WorldConfig } from '../types';

/**
 * Validate a battle against the current log and append it. Shared by the UI and the tests.
 * Ownership is derived from `records`; the backend guards against concurrent writers.
 */
export async function registerBattle(
  backend: Backend, campaignId: string, world: WorldConfig, records: BattleRecord[],
  input: BattleInput, userEmail: string,
): Promise<RegisterResult> {
  const derived = deriveCampaign(world, records);
  const clean = validateBattle(input, {
    factionIds: new Set(world.factions.map((f) => f.id)),
    ownerOf: (id) => derived.owners.get(id),
  });
  const outcome = resolveOutcome(clean.previousOwnerId, clean.attackerId, clean.winnerId);
  const saved = await backend.appendBattle(campaignId, records.length, (id) => ({
    id, displayId: formatBattleId(id),
    date: clean.date, attackerId: clean.attackerId, defenderId: clean.defenderId, territoryId: clean.territoryId,
    points: clean.points, winnerId: clean.winnerId, attackerVp: clean.attackerVp, defenderVp: clean.defenderVp,
    narrative: clean.narrative, previousOwnerId: clean.previousOwnerId, newOwnerId: outcome.newOwnerId,
    ownershipChanged: outcome.ownershipChanged, createdAt: new Date().toISOString(), createdBy: userEmail,
  }));
  const after = deriveCampaign(world, [...records, saved]);
  const battle = after.battles.find((b) => b.id === saved.id)!;
  return { battle, ownershipChanged: outcome.ownershipChanged };
}
