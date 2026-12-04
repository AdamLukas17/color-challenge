# CLAUDE.md — Color Snap (Web)

## Overview

Web version of the Color Snap daily color challenge game. Built as a single-page React app with client-side image analysis (canvas API) and localStorage persistence. No backend required.

**Stack:** React 19, Vite, vanilla CSS (inline JSX styles)

## Build & Run

```bash
cd color-challenge-app
npm install
npm run dev        # Vite dev server (http://localhost:5173)
npm run build      # Production build → dist/
npm run preview    # Preview production build
npm run lint       # ESLint
npm test           # Run unit tests (vitest)
npm run test:watch # Watch mode
```

## Architecture

Main source files:

- **`src/logic.js`** — All pure functions (palette, seeded RNG, color generation, hex/RGB/HSL conversion, streak calculation, import/export parsing, last-N-days helper). Extracted for testability — no DOM or React dependencies.
- **`src/Game.jsx`** — The game at `/play`: React UI, screens, Canvas-based image analysis, localStorage persistence, browser-specific import/export wrappers. Imports everything from `logic.js`.
- **`src/App.jsx`** — Router: landing page (`src/Landing.jsx`) at `/`, the game at `/play`.

### Screens (in `src/Game.jsx`, mirroring the iOS/Android apps since 2.0)
Tabs: **Challenge / Streak / Settings**. On wide browsers (>= 900px) two adjacent screens show side by side with Streak as the pivot (Challenge | Streak, then Streak | Settings), like the apps' unfolded foldable layout.
- **ChallengeScreen** — today's color card + side-by-side difficulty cards, then photo upload + analysis
- **ResultsScreen** — pass/fail breakdown with share
- **StreakScreen** — streak count, last 7 days strip (`getLastNDays` in logic.js), "View full calendar"
- **CalendarView** — monthly grid, opened from the Streak screen
- **SettingsScreen** — appearance (System/Light/Dark via CSS variables on `:root[data-cs-theme]`), data export/import, links to the apps for reminders, version from package.json
- No shields or reminders on web (apps only).

### Friend challenges (2.1)
Share links `https://colorsnap.app/c/<payload>`; no server. Spec, shared fixtures and the nickname word lists live in `../shared/friend-challenges/` (also used by the Android and iOS tests).
- **`src/challenge.js`** is the reference implementation: link encode/decode, nickname sanitize + LDNOOBW filter, `compareResults`, `challengeState`, `storeReceived`. Changing it means regenerating fixtures (`npm run fixtures:challenges`) and updating Android `FriendChallenge.kt` and iOS `FriendChallenge.swift`.
- `src/badwords-en.txt` and `src/substring-words.txt` are copies of the shared files (a test keeps them identical).
- UI in `Game.jsx`: Nickname card in Settings, "Challenge a friend" on Results, `FriendsCard` under the Challenge screen, `ChallengeModal` (play / head-to-head / expired, store buttons when opened from a link). `App.jsx` routes `/c/*` to the game, which decodes the link, stores it in `data.received`, and moves to `/play`.
- Link format (2.2): `encodeChallenge` writes the compact binary v2 payload (about 52 characters with nickname and ID); `decodeChallenge` still reads 2.1 JSON (v1) links (`encodeChallengeV1` exists for tests). Layout in the shared SPEC "Link format".
- Link preview: `vite.config.js` (`challengePage` plugin) writes `dist/challenge.html`, a copy of index.html with the block between `og:start`/`og:end` replaced by challenge tags; `vercel.json` serves `/c/*` from it. Images: `public/og-image.png` (site) and `public/og-challenge.png` (1200x630).
- App links: `public/.well-known/apple-app-site-association` and `assetlinks.json`; `vercel.json` serves them as JSON and keeps them out of the SPA rewrite.

### Friend leaderboard (2.2)
Spec and shared fixtures: `../shared/friend-leaderboard/` (`npm run fixtures:leaderboard`). `src/leaderboard.js` is the reference (`buildLeaderboard`, `groupFriends`, `removeFriend`, `newFriendId`); Android `FriendLeaderboard.kt` and iOS `FriendLeaderboard.swift` must match.
- Links carry an optional friend ID `i` (7 bytes in the compact format). The browser's ID is `data.friendId`, created the first time it shares; exported as `colorSnap.friendId`.
- Received links are stored newest-received first via `storeReceived()` (keeps every game, drops unplayed links older than 30 days, cap 10,000). Lists sort by date themselves.
- UI in `Game.jsx`: `FriendsLeaderboardCard` on the Streak screen, `LeaderboardView` and `FriendHistoryView` (Remove) as overlays (`friendView` state), "Reset friend ID" in the Nickname card.

### Key Functions (in `logic.js`)
- `seededRandom(seed)` — Deterministic RNG (32-bit hash)
- `getColorForDate(dateStr)` — Returns today's assigned color from the palette
- `hexToRgb(hex)` / `rgbToHsl(r, g, b)` — Color space conversion
- `rgbDistance(hex1, hex2)` — Euclidean RGB distance for consecutive-day diversity
- `calculateStreak(submissions)` — Walks backward from today counting consecutive completions
- `parseImportJson(jsonString, existingSubmissions)` — Validates and merges imported data
- `buildExportObject(submissions)` — Builds universal export JSON object

### Key Functions (in `App.jsx`, browser-only)
- `analyzeImage(file, targetHex, options)` — Canvas-based HSL pixel matching
- `exportData(submissions)` — Triggers browser download of export JSON
- `importData(file, existingSubmissions)` — FileReader wrapper around `parseImportJson`

### Data Persistence
```javascript
localStorage key: "color-challenge-data"
// Structure: { submissions: { "YYYY-MM-DD": { completed, difficulty, results, passCount } }, shields?, nickname?, received?: [payload] }
```

## Critical: Cross-Platform Color Algorithm

The daily color assignment **must stay in sync** with the Android app at `../color-challenge-android/`. Both use:

- **Seed format:** `"YYYY-MM-colorchallenge-monthly-v1"`
- **RNG:** `h = Math.imul(31, h) + charCode | 0`, then MurmurHash-like mixing with `0x45d9f3b`
- **Deduplication:** No repeated colors within same calendar month
- **Palette:** Must match Android's 101 colors exactly (in `ColorPalette.kt`)

If you change the algorithm here, you **must** also update `../color-challenge-android/app/src/main/java/com/colorsnap/data/DailyColorGenerator.kt`.

## Critical: Cross-Platform Color Analysis

The photo analysis algorithm **must stay in sync** with the Android app. Both use identical HSL-based pixel matching with the same tolerances:

- **Easy:** 3 photos, ±25° hue, ±0.55 saturation, ±0.45 lightness, ≥2% pixel match threshold
- **Hard:** 5 photos, ±15° hue, ±0.35 saturation, ±0.30 lightness, ≥4% pixel match threshold
- **MIN_SATURATION:** 0.15 — pixels below this are filtered as noise
- **Downsampling:** Max 400px dimension
- **Denominator:** comparable pixels (those above MIN_SATURATION), falling back to total pixels

If you change the `DIFFICULTY` constant in `logic.js`, you **must** also update `../color-challenge-android/app/src/main/java/com/colorsnap/data/ChallengeRepository.kt` (the `DIFFICULTIES` map).

## Data Export/Import

Universal JSON format shared with Android (and future iOS). Photos are excluded (device-specific URIs are not portable).

- **Export:** `buildExportObject()` in `logic.js` builds the JSON; `exportData()` in `App.jsx` triggers browser download
- **Import:** `parseImportJson()` in `logic.js` validates, filters invalid date keys, and merges; `importData()` in `App.jsx` wraps it with FileReader
- **Merge strategy:** Higher `passCount` wins; ties favor local data
- **Format:** `{ colorSnap: { version: 1, exportedFrom: "web", submissions: {...}, shields: {...}, challenges?: [payload] } }`

## Unit Tests

Vitest tests covering all pure logic in `logic.js`. Run with `npm test`.

```
src/__tests__/
├── colorConversion.test.js  # 13 tests — hexToRgb, rgbToHsl, rgbDistance
├── seededRandom.test.js     #  6 tests — determinism, range, seed formats
├── colorGeneration.test.js  # 12 tests — getColorForDate, palette integrity, deduplication, consecutive distance
├── streak.test.js           # 13 tests — calculateStreak (empty, consecutive, gaps, cross-month)
├── dateUtils.test.js        #  9 tests — getLocalDateStr, getTimeRemaining
├── dataTransfer.test.js     # 23 tests — parseImportJson, buildExportObject, merge logic, round-trip
└── difficulty.test.js       #  6 tests — DIFFICULTY constants match Android source of truth
```

**120 tests total.** All are pure Node.js tests with no browser or DOM required. Uses `vi.useFakeTimers()` to pin dates for streak/time tests.

### Key test areas

- **Color conversion:** RGB/HSL round-trip accuracy, known color values, distance symmetry
- **Color generation:** Determinism, no duplicates within a month, consecutive-day RGB distance ≥ 100, leap year handling
- **Streak calculation:** Empty cases, consecutive days, gap breaks, cross-month boundaries, non-completed entries
- **Data transfer:** Version validation, date key filtering, merge strategy (higher passCount wins, ties favor local), overlap detection, round-trip export→import, error cases
- **Difficulty constants:** Exact match with Android tolerances (Android is source of truth)

## Deployment

Static site — deploy `dist/` to any CDN (Vercel, Netlify, GitHub Pages, etc.).
