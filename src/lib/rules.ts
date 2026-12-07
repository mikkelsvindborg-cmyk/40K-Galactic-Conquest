/**
 * Conquest rules. Pure functions, no I/O: used by the UI, the data layer and the tests.
 * (Ported from the original server implementation.)
 */
import type { BattleInput } from '../types';

export class BattleError extends Error {
  fields: Record<string, string>;
  /** true when the data the player saw is out of date (someone else recorded a battle) */
  stale: boolean;
  constructor(fields: Record<string, string>, message = 'Validation failed', stale = false) {
    super(message);
    this.name = 'BattleError';
    this.fields = fields;
    this.stale = stale;
  }
}

export const MIN_POINTS = 100;
export const MAX_POINTS = 10000;
export const MAX_VP = 9999;
export const MAX_NARRATIVE = 4000;

export const formatBattleId = (id: number) => `B-${String(id).padStart(4, '0')}`;

export function isRealDate(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** What happens to a territory when a battle ends. */
export function resolveOutcome(
  previousOwnerId: string | null, attackerId: string, winnerId: string,
): { newOwnerId: string; ownershipChanged: boolean } {
  // Contested (no owner): the winner claims it, whichever side they fought on.
  // Owned: only an attacking victory transfers it.
  const contested = previousOwnerId === null;
  const conquered = contested || winnerId === attackerId;
  const newOwnerId = contested ? winnerId : conquered ? attackerId : previousOwnerId;
  return { newOwnerId, ownershipChanged: conquered };
}

export interface BattleContext {
  factionIds: Set<string>;
  /** current owner: a faction id, null when contested, undefined when the territory does not exist */
  ownerOf: (territoryId: string) => string | null | undefined;
  now?: number;
}

export interface CleanBattle {
  date: string; attackerId: string; defenderId: string; territoryId: string; winnerId: string;
  points: number; attackerVp: number | null; defenderVp: number | null; narrative: string | null;
  previousOwnerId: string | null;
}

function optionalVp(value: unknown, field: string, errors: Record<string, string>): number | null {
  if (value === undefined || value === null || value === '') return null;
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > MAX_VP) {
    errors[field] = `Victory points must be a whole number between 0 and ${MAX_VP}.`;
    return null;
  }
  return n;
}

/** Validate input against the CURRENT state. Throws BattleError listing every problem. */
export function validateBattle(input: Partial<BattleInput> | null | undefined, ctx: BattleContext): CleanBattle {
  const errors: Record<string, string> = {};
  const body = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;

  const date = typeof body.date === 'string' ? body.date.trim() : '';
  if (!isRealDate(date)) errors.date = 'Enter a valid date (YYYY-MM-DD).';
  else {
    const tomorrow = new Date((ctx.now ?? Date.now()) + 24 * 3600 * 1000).toISOString().slice(0, 10);
    if (date > tomorrow) errors.date = 'A battle cannot be dated in the future.';
  }

  const factionField = (key: string, label: string): string => {
    const v = body[key];
    if (typeof v !== 'string' || !v) { errors[key] = `Select the ${label}.`; return ''; }
    if (!ctx.factionIds.has(v)) errors[key] = `Unknown faction "${v}".`;
    return v;
  };
  const attackerId = factionField('attackerId', 'attacking faction');
  const defenderId = factionField('defenderId', 'defending faction');
  if (!errors.attackerId && !errors.defenderId && attackerId === defenderId) {
    errors.defenderId = 'A faction cannot fight itself.';
  }

  const territoryId = body.territoryId;
  let owner: string | null | undefined;
  if (typeof territoryId !== 'string' || !territoryId) errors.territoryId = 'Select the contested territory.';
  else {
    owner = ctx.ownerOf(territoryId);
    if (owner === undefined) errors.territoryId = `Unknown territory "${territoryId}".`;
  }
  if (owner !== undefined && !errors.attackerId && !errors.defenderId && !errors.territoryId) {
    if (owner === null) {
      // Contested territory: any two different factions may fight; the winner claims it.
    } else if (owner === attackerId) {
      errors.territoryId = 'The attacker already controls this territory.';
    } else if (owner !== defenderId) {
      errors.defenderId = 'The defender must be the faction that currently controls the territory.';
    }
  }

  const winnerId = body.winnerId;
  if (typeof winnerId !== 'string' || !winnerId) errors.winnerId = 'Select the winning faction.';
  else if (!errors.attackerId && !errors.defenderId && winnerId !== attackerId && winnerId !== defenderId) {
    errors.winnerId = 'The winner must be the attacker or the defender.';
  }

  const pointsRaw = typeof body.points === 'string' && body.points.trim() !== '' ? Number(body.points) : body.points;
  if (typeof pointsRaw !== 'number' || !Number.isInteger(pointsRaw) || pointsRaw < MIN_POINTS || pointsRaw > MAX_POINTS) {
    errors.points = `Battle size must be a whole number between ${MIN_POINTS} and ${MAX_POINTS}.`;
  }

  const attackerVp = optionalVp(body.attackerVp, 'attackerVp', errors);
  const defenderVp = optionalVp(body.defenderVp, 'defenderVp', errors);

  let narrative: string | null = null;
  if (body.narrative !== undefined && body.narrative !== null) {
    if (typeof body.narrative !== 'string') errors.narrative = 'Narrative must be text.';
    else {
      narrative = body.narrative.trim() || null;
      if (narrative && narrative.length > MAX_NARRATIVE) errors.narrative = `Narrative is limited to ${MAX_NARRATIVE} characters.`;
    }
  }

  if (Object.keys(errors).length) throw new BattleError(errors);
  return {
    date, attackerId, defenderId, territoryId: territoryId as string, winnerId: winnerId as string,
    points: pointsRaw as number, attackerVp, defenderVp, narrative,
    previousOwnerId: owner as string | null,
  };
}
