export interface FactionStats {
  battles: number;
  victories: number;
  defeats: number;
  winPercentage: number | null;
  territoriesControlled: number;
  territoriesConquered: number;
  territoriesLost: number;
  attacks: number;
  attackVictories: number;
  defences: number;
  defenceVictories: number;
}

export interface Faction {
  id: string;
  name: string;
  shortName: string;
  subtitle: string;
  color: string;
  emblem: string;
  emblemUrl: string | null;
  homePlanetId: string | null;
  stats: FactionStats;
}

export interface Territory {
  id: string;
  code: string;
  name: string;
  planetId: string;
  /** null = contested (nobody holds it yet) */
  ownerId: string | null;
  initialOwnerId: string | null;
  battleCount: number;
}

export interface Planet {
  id: string;
  name: string;
  system: string;
  description: string;
  x: number;
  y: number;
  radius: number;
  territories: Territory[];
}

export interface Battle {
  id: number;
  displayId: string;
  date: string;
  attackerId: string;
  defenderId: string;
  territoryId: string;
  territoryName: string;
  territoryCode: string;
  planetId: string;
  planetName: string;
  points: number;
  winnerId: string;
  attackerVp: number | null;
  defenderVp: number | null;
  narrative: string | null;
  /** null = the territory was contested when the battle was fought (the winner claimed it) */
  previousOwnerId: string | null;
  newOwnerId: string;
  ownershipChanged: boolean;
  createdAt: string;
  createdBy?: string;
}

/** Battle as stored in the database (names are derived from the world config when read). */
export interface BattleRecord {
  id: number;
  displayId: string;
  date: string;
  attackerId: string;
  defenderId: string;
  territoryId: string;
  points: number;
  winnerId: string;
  attackerVp: number | null;
  defenderVp: number | null;
  narrative: string | null;
  previousOwnerId: string | null;
  newOwnerId: string;
  ownershipChanged: boolean;
  createdAt: string;
  createdBy: string;
}

/** Static definition of a campaign's world: factions, map and starting ownership. */
export interface WorldConfig {
  sector: { name: string; tagline?: string; description?: string };
  pointsOptions: number[];
  factions: { id: string; name: string; shortName: string; subtitle: string; color: string; emblem: string; homePlanetId: string | null }[];
  planets: {
    id: string; name: string; system: string; description: string; x: number; y: number; radius: number;
    territories: { id: string; code: string; name: string; owner: string | null }[];
  }[];
  lanes: [string, string][];
}

export interface CampaignMeta {
  id: string;
  name: string;
  ownerEmail: string;
  memberEmails: string[];
}

export interface IntegrityIssue { battleId: string; message: string }

export interface Campaign {
  sector: { name: string; tagline?: string; description?: string };
  pointsOptions: number[];
  factions: Faction[];
  planets: Planet[];
  lanes: [string, string][];
  totals: { battles: number; territories: number; conquests: number; contested: number };
}

export interface OwnershipStep {
  type: 'initial' | 'conquest';
  factionId: string | null;
  fromFactionId?: string | null;
  date: string | null;
  battleId: string | null;
}

export interface TerritoryDetail {
  id: string;
  code: string;
  name: string;
  planetId: string;
  planetName: string;
  ownerId: string | null;
  initialOwnerId: string | null;
  battles: Battle[];
  ownershipHistory: OwnershipStep[];
}

export interface BattleInput {
  date: string;
  attackerId: string;
  defenderId: string;
  territoryId: string;
  points: number;
  winnerId: string;
  attackerVp?: number | null;
  defenderVp?: number | null;
  narrative?: string;
}

export interface RegisterResult {
  battle: Battle;
  ownershipChanged: boolean;
}

export type ViewName = 'map' | 'factions' | 'history' | 'register' | 'players';
