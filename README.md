# Warhammer 40K – Galactic Conquest

A campaign tracker for a private group: five factions fight over the worlds of Ultramar, with
Macragge contested at the centre. Battles are registered with a form, territory changes hands
under the conquest rules, and every battle is kept permanently in a chronological archive.

**Stack:** React + TypeScript + Vite (static site on **Netlify**) · **Firebase** Firestore (shared, live
data) and Google sign-in. No server of your own to run.

## Try it locally first (no Firebase needed)

```bash
npm install
npm run dev          # http://localhost:5173
```

With no Firebase settings the app runs in **demo mode**: data lives in your own browser only
(marked "demo" in the top bar). Good for trying the rules and the map.

```bash
npm test             # 12 tests of the conquest rules and statistics
```

## Put it online for your group (≈ 20 minutes, one time)

### 1. Create the Firebase project
1. <https://console.firebase.google.com> → **Add project** (Analytics not needed).
2. **Build → Authentication → Get started → Sign-in method → Google → Enable.**
3. **Build → Firestore Database → Create database** (production mode, any region).
4. **Project settings (gear) → Your apps → Web (`</>`)** → register an app → copy the `firebaseConfig`
   values (`apiKey`, `authDomain`, `projectId`, `appId`).

### 2. Say who may create campaigns
Open `firestore.rules`, find `creators()` and replace `REPLACE-ME@example.com` with **your
Google e-mail** (lower-case; several allowed). Anyone can sign in, but only these addresses can create
campaigns, so strangers cannot use your Firebase project.

### 3. Publish the security rules
Either paste the contents of `firestore.rules` into **Firestore → Rules → Publish**, or:
```bash
npx firebase-tools login
npx firebase-tools use --add          # pick your project
npm run deploy:rules
```

### 4. Deploy the site on Netlify
1. Push this folder to a GitHub repo, then Netlify → **Add new site → Import from Git**.
   (`netlify.toml` already sets the build command and publish folder.)
2. **Site configuration → Environment variables**: add
   `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`,
   `VITE_FIREBASE_APP_ID` (see `client/.env.example`). Redeploy.
3. Firebase → **Authentication → Settings → Authorized domains → Add domain**: your
   `something.netlify.app` (and custom domain, if any). Without this, sign-in fails.

### 5. Start the campaign
Open the site, sign in with Google, type a campaign name → **Create**. Then **Players → Add player** with
each friend's Google e-mail. They open the link, sign in and are in. Changes appear live for everyone.

To test locally against your real Firebase: copy `client/.env.example` to `client/.env.local`, fill it in,
add `localhost` to the authorized domains (usually there by default) and run `npm run dev`.

## How it works

* **Rules** (`client/src/lib/rules.ts`): attacker wins → territory transfers; defender wins → unchanged.
  Contested territories (all of Macragge at the start) have no holder: any two factions may fight and the
  **winner claims it**, on either side; after that the normal rules apply.
* **Ownership is never stored as an editable value.** It is derived by replaying the append-only battle log
  from the starting owners in the world config (`client/src/config/campaign.json`). Statistics, territory
  chronicles and the map all come from that replay (`client/src/lib/derive.ts`).
* **Battles are immutable:** the Firestore rules allow create only – no edits, no deletes, by anyone.
* **Concurrent players:** each battle is written in a transaction that also bumps a counter; if somebody
  else recorded a battle while you were filling in the form, your save is refused with a "refresh and
  check again" message instead of corrupting ownership.
* **Integrity check:** on load the whole log is replayed; if any record disagrees with the rules, a ⚠
  appears in the top bar and **Players → Archive integrity** lists it.
* **Multiple campaigns:** all data lives under `campaigns/{id}`, a user sees every campaign they were
  invited to and can switch between them. Each campaign gets its own copy of the world at creation.

### Data layout
```
campaigns/{id}               name, ownerEmail, memberEmails[]
campaigns/{id}/world/config  map, factions, starting owners (copied from campaign.json)
campaigns/{id}/meta/counters battles: <count>
campaigns/{id}/battles/B-0001 … immutable battle records
```

### Security – what is and is not enforced
Enforced by the rules: verified Google e-mail; only members read/write a campaign; only the owner edits
players; battles are create-only with validated fields, sequential ids, server timestamps, the author's
e-mail, valid factions, and an outcome consistent with the conquest rules.

Not enforceable by Firestore rules: that a battle's *previous owner* matches the real current owner (rules
cannot replay the log). The app checks this before saving, and the integrity check exposes any
discrepancy afterwards. For a private group of friends this is the practical trade-off; a Cloud Function
(needs Firebase's paid Blaze plan) could enforce it too if ever needed.

> **Tested vs. untested.** The game logic, statistics, integrity check and the app flow are tested (vitest
> plus a browser run in demo mode). The Firestore rules and the live Firebase connection could **not** be
> exercised in the build environment (the Firebase emulator download was blocked). Do a quick
> check after deploying: create a campaign, register a battle, add a second account. If a write is refused,
> the error text in the app and the Firebase console's *Firestore → Rules → Monitor* will say which rule failed.

## Customising the world
Edit `client/src/config/campaign.json` (planets, regions, positions, starting owners, factions, colours,
battle sizes). A campaign **copies the world when it is created**, so changes apply to *new* campaigns only.
(`owner: null` = contested.)

## Project layout
```
client/src/lib/rules.ts            conquest rules + validation (pure)
client/src/lib/derive.ts           ownership replay, stats, territory history, integrity check (pure)
client/src/lib/register.ts         validate + append a battle
client/src/lib/backend.ts          storage interface
client/src/lib/firebaseBackend.ts  Firestore + Google auth
client/src/lib/localBackend.ts     demo/test backend
client/src/Gate.tsx                sign-in, campaign picker/creator
client/src/views/PlayersView.tsx   players, integrity, sign-out
client/test/                       vitest suite
firestore.rules                    security rules
netlify.toml                       build + SPA routing
```

## Assumptions
* Phase 1 scope only; no player-to-faction binding, so any member can record any battle (it is a group of friends and
  battles are an agreed record, not an adversarial one).
* Dates are the day the game was played (not in the future); battle size 100–10,000 points.
* Starting layout: 8 territories per faction, Macragge's four regions contested.
