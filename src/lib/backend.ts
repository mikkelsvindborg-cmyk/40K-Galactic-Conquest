import type { BattleRecord, CampaignMeta, WorldConfig } from '../types';

export interface AuthUser { email: string; name: string | null }

/** Thrown by appendBattle when someone else recorded a battle since the caller last looked. */
export class StaleLogError extends Error {
  constructor() { super('New battles were recorded while you were filling in the form. The map has been refreshed - please check and submit again.'); this.name = 'StaleLogError'; }
}

export interface CampaignHandlers {
  onMeta: (meta: CampaignMeta | null) => void;
  onWorld: (world: WorldConfig | null) => void;
  onBattles: (battles: BattleRecord[]) => void;
  onError: (message: string) => void;
}

/**
 * Everything the app needs from persistence. Two implementations:
 *  - firebaseBackend: Firestore + Google sign-in (production)
 *  - localBackend: in-memory / localStorage (demo mode and tests)
 */
export interface Backend {
  mode: 'firebase' | 'demo';
  /** Called with the user, or null when signed out. Returns an unsubscribe function. */
  onAuth(cb: (user: AuthUser | null) => void): () => void;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  /** Campaigns the signed-in e-mail is a member of (live). */
  watchCampaigns(email: string, cb: (list: CampaignMeta[]) => void, onError: (m: string) => void): () => void;
  createCampaign(name: string, world: WorldConfig, ownerEmail: string): Promise<string>;
  watchCampaign(id: string, h: CampaignHandlers): () => void;
  /**
   * Atomically append one battle to the log. `expectedCount` is the number of battles the
   * caller validated against; if the stored count differs, throws StaleLogError.
   * `make` receives the new sequential id.
   */
  appendBattle(campaignId: string, expectedCount: number, make: (id: number) => BattleRecord): Promise<BattleRecord>;
  setMembers(campaignId: string, memberEmails: string[]): Promise<void>;
}
