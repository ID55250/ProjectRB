# RB10 · Ball Knowledge Test

A real-time multiplayer football quiz for friends. No accounts: create a room, share a 6-digit code, play.

| Mode | Players | What you do |
| --- | :-: | --- |
| **Club Guesser** | 1–8 | You see a player and his latest club. Pick up to 3 clubs he played for before. 1 point per correct club. |
| **Who is he?** | 2–6 | Everybody gets a secret player from the same category (e.g. *Champions League winners*, *Played under Pep Guardiola*). You can see every card except your own. Ask yes/no questions in chat, then make your one guess: 3 / 2 / 1 points for the first correct answers. Personal hints unlock over time. |
| **He is Him** | 1–6 | A famous moment hides under 16 clue tiles (year, scoreline, shirt number, opponent, minute…). Take turns flipping tiles; guess at any time — the fewer tiles open, the more points (5 → 1). |

Thai 🇹🇭 and English UI · synthesised sound effects · works on phones, tablets and desktops.

> Full Thai build & maintenance guide: [`docs/GAME_GUIDE_TH.md`](docs/GAME_GUIDE_TH.md)

## Quick start

Requirements: **Node.js 22.13+**.

```bash
npm ci
npm run dev
```

Open <http://localhost:5173>. To test multiplayer on one computer, open a second **tab** (each tab is its own player) or another browser.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Game server (auto-reload) + Vite client with hot reload |
| `npm run build` | Production build → `dist/client` (static) and `dist/server/node.mjs` |
| `npm start` | Run the production Node server (serves client + API + WebSockets) on `PORT` (default 8787) |
| `npm test` | Unit tests (rules engine, data, protocol, search) |
| `npm run test:e2e` | Builds must exist; plays full matches of every mode with real browsers |
| `npm run typecheck` | TypeScript check (plus `npm run typecheck:worker` for Cloudflare) |
| `npm run validate:data` | Consistency check of players, clubs, managers and moments |
| `npm run check` | Everything above in one go |
| `npm run cf:dev` / `npm run cf:deploy` | Run / deploy on Cloudflare Workers + Durable Objects |

## Architecture

```mermaid
flowchart LR
  B[Browser · React] -- WebSocket /ws/:code --> H[RoomHub]
  B -- GET /api/catalog · POST /api/rooms --> S[Server]
  S --> H
  H --> E[Room engine<br/>src/engine]
  E --> D[(Static data<br/>src/data)]
  subgraph Runtime
    S
    H
  end
```

* **Server-authoritative engine** (`src/engine/room.ts`): pure, deterministic TypeScript (seeded RNG, injected clock). It owns every timer and rule and produces a *personalised view* for each player, so answers never reach a browser before the reveal.
* **Realtime transport**: WebSockets push state the moment anything changes (no polling). Clients sync their clock with the server for accurate countdowns, and reconnect automatically after a refresh or network blip without losing their seat.
* **Two interchangeable runtimes** share the same `RoomHub` glue (`src/server/hub.ts`):
  * `src/server/node.ts` — Node + `ws` (local dev, Docker, any Node host).
  * `src/server/worker.ts` — Cloudflare Worker with one **Durable Object per room** (state persisted, global edge network, free plan friendly).
* **Client** (`src/client`): React 19 + Vite, no UI framework. Timers animate via `requestAnimationFrame` refs (no re-render per frame), flags are lazily loaded SVGs, sounds are synthesised with Web Audio, everything respects `prefers-reduced-motion`.
* **Generated artwork**: club badges, jerseys, the stadium board and clue tiles are drawn in SVG — no third-party photos or trademarked crests are shipped.

### Project layout

```
src/
  shared/    protocol (validated messages), view types, mode config, search
  engine/    Room state machine, round builders, RNG
  data/      players, clubs, managers, competitions, He is Him moments
  server/    hub.ts (runtime-agnostic), node.ts, worker.ts
  client/    App, screens/, components/, lib/ (i18n, sound, catalog, prefs), net/
tests/
  unit/      Vitest
  e2e/       Playwright multiplayer scenarios
scripts/     dev runner, server bundler, data validator
docs/        Thai guide
```

## Deploying

### Cloudflare Workers (recommended)

Durable Objects run on the Workers free plan.

```bash
npx wrangler login
npm run cf:deploy
```

`wrangler.toml` already declares the static assets, the `ROOMS` Durable Object binding and its migration. A GitHub Actions workflow (`.github/workflows/deploy.yml`) deploys automatically when the repository has the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.

### Docker / any Node host

```bash
docker build -t rb10 .
docker run -p 8080:8080 rb10
```

Or without Docker: `npm ci && npm run build && PORT=8080 npm start`. Put it behind HTTPS (the client switches to `wss://` automatically). One Node process keeps rooms in memory; run a single instance (or use the Cloudflare runtime to scale).

## Editing the data

All football data lives in `src/data` as compact, line-based tables:

* `players-legends.ts`, `players-active.ts` — `id | Name | nation | position | born | clubs in order | honours | flags | aliases`
* `clubs.ts` — `id | Name | badge code | country | primary | secondary | aliases`
* `meta.ts` — manager pools, competitions, nations
* `moments.ts` — He is Him moments (optional fields become "atmosphere" tiles)

Run `npm run validate:data` after any change; it reports unknown clubs, duplicate ids, bad colours, moments that reference unknown players and more. The active-player snapshot is from the **start of the 2025/26 season**.

## Fair play & privacy

* No accounts, no cookies. A random per-tab token (sessionStorage) identifies your seat.
* All inputs are validated server-side; names and chat are sanitised and rate-limited.
* In *Who is he?* the chat masks the names of the cards in play so nobody can spoil a card by accident.

Badges and flags are generated artwork. This project is not affiliated with any club, league or federation.
