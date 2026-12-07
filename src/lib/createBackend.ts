import type { Backend } from './backend';
import { createFirebaseBackend, firebaseConfigFromEnv } from './firebaseBackend';
import { createLocalBackend } from './localBackend';

/** Firebase when VITE_FIREBASE_* are set, otherwise a single-browser demo. */
export function createBackend(): Backend {
  const cfg = firebaseConfigFromEnv();
  return cfg ? createFirebaseBackend(cfg) : createLocalBackend({ storageKey: 'galactic-conquest-demo-v1' });
}
