import { initializeApp } from 'firebase/app';
import { GoogleAuthProvider, getAuth, onAuthStateChanged, signInWithPopup, signOut as fbSignOut } from 'firebase/auth';
import {
  collection, doc, getFirestore, onSnapshot, query, runTransaction, serverTimestamp, updateDoc, where,
  writeBatch, orderBy, Timestamp, type DocumentData,
} from 'firebase/firestore';
import { StaleLogError, type Backend } from './backend';
import type { BattleRecord, CampaignMeta, WorldConfig } from '../types';

export interface FirebaseWebConfig {
  apiKey: string; authDomain: string; projectId: string; appId: string; storageBucket?: string; messagingSenderId?: string;
}

/** Reads VITE_FIREBASE_* variables. Returns null when they are not set (-> demo mode). */
export function firebaseConfigFromEnv(env: Record<string, string | undefined> = import.meta.env): FirebaseWebConfig | null {
  const { VITE_FIREBASE_API_KEY: apiKey, VITE_FIREBASE_AUTH_DOMAIN: authDomain, VITE_FIREBASE_PROJECT_ID: projectId, VITE_FIREBASE_APP_ID: appId } = env;
  if (!apiKey || !authDomain || !projectId || !appId) return null;
  return {
    apiKey, authDomain, projectId, appId,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET, messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  };
}
// Firestore cannot store arrays inside arrays, so lanes are saved as {a, b} objects.
const packWorld = (w: WorldConfig) => ({ ...w, lanes: w.lanes.map(([a, b]) => ({ a, b })) });
const unpackWorld = (d: DocumentData): WorldConfig => ({
  ...(d as WorldConfig),
  lanes: ((d.lanes ?? []) as ({ a: string; b: string } | [string, string])[]).map((l) => (Array.isArray(l) ? l : [l.a, l.b] as [string, string])),
});

const iso = (v: unknown): string => (v instanceof Timestamp ? v.toDate().toISOString() : typeof v === 'string' ? v : new Date().toISOString());
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

function toRecord(d: DocumentData): BattleRecord {
  return {
    id: d.id, displayId: d.displayId, date: d.date, attackerId: d.attackerId, defenderId: d.defenderId,
    territoryId: d.territoryId, points: d.points, winnerId: d.winnerId, attackerVp: d.attackerVp ?? null,
    defenderVp: d.defenderVp ?? null, narrative: d.narrative ?? null, previousOwnerId: d.previousOwnerId ?? null,
    newOwnerId: d.newOwnerId, ownershipChanged: d.ownershipChanged === true, createdAt: iso(d.createdAt),
    createdBy: d.createdBy ?? '',
  };
}

export function createFirebaseBackend(config: FirebaseWebConfig): Backend {
  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = getFirestore(app);
  const campaigns = collection(db, 'campaigns');

  const toMeta = (id: string, d: DocumentData): CampaignMeta => ({
    id, name: d.name, ownerEmail: d.ownerEmail, memberEmails: d.memberEmails ?? [],
  });

  return {
    mode: 'firebase',

    onAuth(cb) {
      return onAuthStateChanged(auth, (u) => {
        if (!u) return cb(null);
        const email = u.email?.toLowerCase();
        if (!email) { cb(null); return; }
        cb({ email, name: u.displayName });
      });
    },
    async signIn() {
      await signInWithPopup(auth, new GoogleAuthProvider());
    },
    async signOut() {
      await fbSignOut(auth);
    },

    watchCampaigns(email, cb, onError) {
      const q = query(campaigns, where('memberEmails', 'array-contains', email.toLowerCase()));
      return onSnapshot(q, (snap) => cb(snap.docs.map((d) => toMeta(d.id, d.data()))), (e) => onError(msg(e)));
    },

    async createCampaign(name, world, ownerEmail) {
      const email = ownerEmail.toLowerCase();
      const ref = doc(campaigns);
      const batch = writeBatch(db);
      batch.set(ref, { name, ownerEmail: email, memberEmails: [email], createdAt: serverTimestamp() });
      batch.set(doc(ref, 'world', 'config'), { world: packWorld(world), factionIds: world.factions.map((f) => f.id) });
      batch.set(doc(ref, 'meta', 'counters'), { battles: 0 });
      await batch.commit();
      return ref.id;
    },

    watchCampaign(id, h) {
      const ref = doc(campaigns, id);
      const stops = [
        onSnapshot(ref, (s) => h.onMeta(s.exists() ? toMeta(s.id, s.data()) : null), (e) => h.onError(msg(e))),
        onSnapshot(doc(ref, 'world', 'config'), (s) => h.onWorld(s.exists() ? unpackWorld(s.data().world) : null), (e) => h.onError(msg(e))),
        onSnapshot(
          query(collection(ref, 'battles'), orderBy('id')),
          (snap) => h.onBattles(snap.docs.map((d) => toRecord(d.data({ serverTimestamps: 'estimate' })))),
          (e) => h.onError(msg(e)),
        ),
      ];
      return () => stops.forEach((s) => s());
    },

    async appendBattle(campaignId, expectedCount, make) {
      const ref = doc(campaigns, campaignId);
      const counterRef = doc(ref, 'meta', 'counters');
      return runTransaction(db, async (tx) => {
        const counter = await tx.get(counterRef);
        const count = (counter.data()?.battles as number | undefined) ?? 0;
        if (count !== expectedCount) throw new StaleLogError();
        const rec = make(count + 1);
        // createdAt must be the server's time (enforced by the security rules)
        tx.set(doc(ref, 'battles', rec.displayId), { ...rec, createdAt: serverTimestamp() });
        tx.update(counterRef, { battles: count + 1 });
        return rec;
      });
    },

    async setMembers(campaignId, memberEmails) {
      await updateDoc(doc(campaigns, campaignId), { memberEmails });
    },
  };
}
