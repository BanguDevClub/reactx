# ReactX

[![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Three.js](https://img.shields.io/badge/Three.js-WebGL2-000000?style=flat-square&logo=three.js&logoColor=white)](https://threejs.org/)
[![Web Audio API](https://img.shields.io/badge/Web%20Audio%20API-8--Bit%20Synth-00f0ff?style=flat-square)](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?style=flat-square&logo=cloudflare&logoColor=white)](https://developers.cloudflare.com/workers/)
[![License: MIT](https://img.shields.io/badge/License-MIT-00ff9d?style=flat-square)](./LICENSE)

> **High-velocity 3D minimalist reaction game with infinite lanes, progressive speed boosts, and procedural 8-bit electro audio-reactive visuals.**

Repository: **[https://github.com/BanguDevClub/reactx](https://github.com/BanguDevClub/reactx)**

---

## Features

- **Minimalist 3D Dynamic Graphics** — Built with Three.js, custom GLSL infinite-lane shaders, instanced glowing monolith barriers, dynamic FOV shifts, crash shard physics, and post-processing bloom.
- **Audio-Reactive Velocity & Visuals** — Real-time FFT spectrum analysis via Web Audio `AnalyserNode` drives horizon monolith equalizers, concentric geometric portal rings, lane lines, barriers, and screen aura, while ship velocity dynamically breathes from **`0.5×`** (silence / sparse passages) up to **`1.5×`** (dense loud drops & choruses).
- **Infinite Lanes (Anti-Cheese Architecture)** — Lanes extend infinitely left and right (`-∞` to `+∞`), while procedural barrier waves always populate at least **110 lanes on both sides** of the player (`>= 100` lanes) with guaranteed navigable corridors.
- **6 Wordmark Levels (`R` · `e` · `a` · `c` · `t` · `X`)** — Select unlocked levels directly from the interactive **`ReactX`** wordmark on the Start Screen. Locked levels appear grayed out until you clear the preceding stage.
- **3 Difficulties & 30s Speed Boosts**:
  - **Easy** — Slow initial velocity (`0.78×`), **40s** to beat.
  - **Normal** — Standard initial velocity (`1.00×`), **1 minute (60s)** to beat.
  - **Hard** — Faster initial velocity (`1.25×`), **2 minutes (120s)** to beat.
  - **Overdrive Speed Boosts** trigger every **30 seconds** (`30s`, `60s`, `90s`), raising ship velocity, spawn pacing, and music tempo.
- **100% Procedural Web Audio 8-Bit Electro Engine** — Zero external audio assets required:
  - **6 full-length (`> 75s`) 8-bit electro tracks** (`138 BPM` → `178 BPM`) arranged with `intro`, `verse`, `buildup`, dramatic `silence` breaks, `drop`, `chorus`, `bridge`, and `outro` sections across three distinct musical themes: **Happy** (`R`, `e`), **Industrial** (`a`, `c`), and **Dark Boss Battle** (`t`, `X`).
  - **Synthesized bass effects** (`punch` sub-layer, resonant `acid` overdrive, BPM-synced `wobble` LFO, portamento `glide`, `subDrop`, and dual-detuned `reese`) plus slapback stereo echo and filter sweeps.
  - **Synthesized 8-bit SFX** for lane shifts, 30s speed boosts, crashes, UI feedback, and level victories.
- **Live Volume Controls & Pause Menu** — Adjust **Track Volume** and **SFX Volume** on the Start Screen or mid-run in the `ESC` Pause Menu (with muffled pause audio filtering and persistent `localStorage` settings).

---

## Controls

| Action                           | Keys / Input                          |
| :------------------------------- | :------------------------------------ |
| Move Left                        | `←` or `A` (or tap left screen zone)  |
| Move Right                       | `→` or `D` (or tap right screen zone) |
| Pause / Resume                   | `ESC`                                 |
| Launch / Retry / Next Level      | `Enter` or `Space`                    |
| Quick Restart (Paused / Crashed) | `R`                                   |

---

## Levels (`ReactX`)

| Letter | Level            | Mood             | Track Tempo | Base Velocity | Spawn Interval | Accent Theme      |
| :----: | :--------------- | :--------------- | :---------: | :-----------: | :------------: | :---------------- |
| **R**  | Vector Ignition  | Happy            |  `138 BPM`  |   `48 u/s`    |    `0.78s`     | Electric Cyan     |
| **e**  | Neon Drift       | Happy            |  `146 BPM`  |   `57 u/s`    |    `0.68s`     | Hyper Emerald     |
| **a**  | Hyper Grid       | Industrial       |  `154 BPM`  |   `67 u/s`    |    `0.59s`     | Solar Amber       |
| **c**  | Prism Overdrive  | Industrial       |  `162 BPM`  |   `78 u/s`    |    `0.51s`     | Neon Magenta      |
| **t**  | Crimson Velocity | Dark Boss Battle |  `170 BPM`  |   `90 u/s`    |    `0.44s`     | Crimson Pulse     |
| **X**  | Singularity X    | Dark Boss Battle |  `178 BPM`  |   `104 u/s`   |    `0.38s`     | Ultraviolet Prism |

---

## Getting Started

### Prerequisites

- **Node.js** `>= 22.13` (or `>= 24`)
- **npm** `>= 10`

### Installation & Development

```bash
git clone https://github.com/BanguDevClub/reactx.git
cd reactx
npm install
npm run dev
```

Open the local Vite URL printed in your terminal (default `http://localhost:5173`).

---

## QoL Commands (`npm` Scripts)

| Command                  | Description                                                                  |
| :----------------------- | :--------------------------------------------------------------------------- |
| `npm run dev`            | Start local Vite development server with HMR                                 |
| `npm run build`          | Run TypeScript typecheck and create production bundle in `dist/`             |
| `npm run preview`        | Preview the production build locally on port `4173`                          |
| `npm run cf:dev`         | Build and preview locally on the Cloudflare Workers runtime (`wrangler dev`) |
| `npm run deploy`         | Build production bundle and deploy to Cloudflare Workers (`reactx`)          |
| `npm run deploy:dry-run` | Build and validate the Cloudflare Workers bundle without uploading           |
| `npm run typecheck`      | Run strict TypeScript type checking (`tsc --noEmit`)                         |
| `npm run lint`           | Lint all TypeScript files with ESLint (`strictTypeChecked`)                  |
| `npm run lint:fix`       | Auto-fix ESLint issues where possible                                        |
| `npm run format`         | Format project files with Prettier                                           |
| `npm run format:check`   | Verify formatting with Prettier without modifying files                      |
| `npm run test`           | Run all Vitest unit tests                                                    |
| `npm run test:watch`     | Run Vitest in interactive watch mode                                         |
| `npm run test:coverage`  | Run Vitest with V8 code coverage report                                      |
| `npm run validate`       | Full quality gate: `typecheck` + `lint` + `format:check` + `test` + `build`  |
| `npm run check`          | Alias for `npm run validate`                                                 |
| `npm run clean`          | Remove build, Vite cache, and coverage artifacts                             |
| `npm run clean:all`      | Remove build artifacts, caches, and `node_modules`                           |
| `npm run reinstall`      | Clean everything and perform a fresh `npm install`                           |

---

## Project Architecture

```text
src/
├── audio/           # 6 procedural 8-bit electro songs, SFX synths, Web Audio lookahead sequencer & FFT analyser
├── config/          # Constants, 6 levels (R-e-a-c-t-X), and 3 difficulty configs
├── game/            # Infinite-lane wave generator, AABB collision, and deterministic simulation loop
├── render/          # Three.js scene, custom GLSL shaders, delta ship + shards, bloom, audio-reactive horizon
├── state/           # Screen state types and localStorage persistence
├── styles/          # Minimalist responsive UI styling and audio-reactive CSS variables
├── ui/              # Start Screen, HUD, Pause Menu, and End/Victory overlays
├── app.ts           # Main orchestrator
└── main.ts          # Entry point
tests/               # Unit tests covering levels, difficulties, infinite wave guarantees, simulation, storage, songs
```

---

## License

Licensed under the [MIT License](./LICENSE).
Made with high velocity by [BanguDevClub](https://github.com/BanguDevClub/reactx).
