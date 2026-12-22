# Tekron 3.0 — A Journey Through Time

The website for **Tekron 3.0**, the annual tech fest of Newton School of Technology (ADYPU, Pune).

Live: **https://tekron.injoradev.in**

Visitors land in a dark, photoreal time lab. A stealth starship hovers on its launch pad in front of a black metallic portal. Choose **EVENTS**, pick an era, and the ship ignites, punches through the portal and races down a warp tunnel into a white flash. Behind the first of them is a world: an open desert at dusk with a lamp, a genie, a flying carpet and three palaces.

---

## Contents

- [The experience](#the-experience)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Scripts and commands](#scripts-and-commands)
- [Project structure](#project-structure)
- [How it works](#how-it-works)
- [3D assets](#3d-assets)
- [Chitrangda assistant](#chitrangda-assistant)
- [Design system](#design-system)
- [Performance](#performance)
- [Accessibility](#accessibility)
- [Backend](#backend)
- [CI/CD and deployment](#cicd-and-deployment)
- [Contributing](#contributing)
- [Credits](#credits)

---

## The experience

| Screen | What happens |
|---|---|
| **Hub** | The time lab: a starship idling on the pad with glowing engine bells, the black portal slowly turning, dust in the light. Six navigation plates (Competitions, Gallery, About, Sponsors, Contact, Hospitality) and the **EVENTS** launch control. |
| **Era select** | The camera moves in and three destinations appear on a chronometer dial: **Arabian Nights (0850)**, **Retro 1900s (1920)** and **Dystopian (2199)**. |
| **Warp** | An 8.4-second cinematic in one continuous chase shot: ignition, lift-off, breach through the portal, a glide down the warp tunnel, full acceleration, then a snap into the white exit portal. |
| **Arabian Nights** (`/era/arabian-nights`) | The white clears over an open desert as your ship drops out of a portal in the sky and lands. Find the lamp, rub it, meet the genie, then fly his carpet to three palaces and register at their gates. Coming back later puts you straight on the carpet. |
| **Return** | **← Time Lab** plays the trip home: the ship takes off into a sky portal, comes out of the black portal and lands on its pad. |
| **Retro**, **Dystopian** (`/era/retro`, `/era/dystopian`) | Placeholders with a way back to the lab. |

Also on screen:

- **Live-clock logo**, centred at the top. The hands in the emblem and in the "O" of TEKRON show the visitor's local time. Hovering the logo spins the dial.
- **Animated favicon.** The browser tab icon is a small ticking clock that also shows the current time.
- **Chitrangda**, the lab's assistant, sits bottom-right and answers questions about the fest.
- **Sound** is synthesised live in the browser and is off by default. Toggle it at the top right.
- **Skip.** Press **Esc** or the Skip button during the warp to jump straight to the era, or during the trip home to jump to the lab.
- **Replay the lamp ritual.** Use the chip in the Genie's drawer, or open `/era/arabian-nights?replay=1`.
- **Footer:** "Made by humans of NST-SDC" and the starship model credit.

---

## Tech stack

| Area | Tools |
|---|---|
| App | Vite, React 19, TypeScript |
| 3D | three.js, @react-three/fiber, @react-three/drei, @react-three/postprocessing (lazy-loaded chunk) |
| Animation | GSAP (cinematic master timeline), Framer Motion (UI) |
| State | Zustand |
| Styling | Tailwind CSS v4 with design tokens in `src/index.css` |
| Audio | Web Audio API, synthesised, except the desert's theme (`public/audio/arabian-theme.mp3`) |
| Backend (not in use yet) | Go `net/http` and SQLite (`modernc.org/sqlite`) |
| Hosting | Vercel, deployed by GitHub Actions |
| Asset pipeline | Blender (Python scripts), gltf-transform (meshopt and WebP compression) |

---

## Getting started

Requirements:

- Node **22+**
- Go **1.26+**, only for the backend or `make test`

```sh
git clone https://github.com/nst-sdc/Tekron3.0.git
cd Tekron3.0
npm install
npm run dev        # site on http://localhost:5173
```

To also run the Go API on :8080 (Vite proxies `/api` to it):

```sh
make dev
```

No environment variables are needed for the site. `VITE_DEMO_MODE=true` swaps the API client for an in-browser demo; the Vercel build sets it.

---

## Scripts and commands

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server on :5173 |
| `npm run build` | Type-check (`tsc -b`) and build into `dist/` |
| `npm run preview` | Serve the built `dist/` locally |
| `npm run lint` | oxlint |
| `make dev` | Go API on :8080 and Vite on :5173 together |
| `make test` | Go tests and the TypeScript check |
| `make build` | Frontend build plus the `./tekron` Go binary that serves it |
| `make start` | Build, then serve everything from the Go binary on :8080 |

---

## Project structure

```
.
├── index.html                 # entry, static favicon fallbacks, page title
├── public/                    # served as-is
│   ├── models/                # stealth_starship.glb, lab_chamber.glb, black_portal.glb, arabian/
│   ├── textures/arabian/      # tiling PBR sets shared by the desert models
│   ├── images/                # logo emblem, Chitrangda avatar and full-body frames
│   └── favicon*, apple-touch-icon.png
├── src/
│   ├── main.tsx               # React root, starts the animated favicon
│   ├── App.tsx                # lazy 3D canvas + DOM overlays
│   ├── index.css              # Tailwind theme tokens and component styles
│   ├── store/useApp.ts        # app state machine (phase, era, chat, sound)
│   ├── lab/                   # everything 3D
│   │   ├── Lab.tsx            # the single Canvas, camera rig, lights, post-processing
│   │   ├── Hangar.tsx         # time lab: PBR materials by mesh name, dust motes
│   │   ├── Portal.tsx         # black portal: counter-rotating rings, event-horizon shader
│   │   ├── Vtol.tsx           # belly jets and their light on the pad
│   │   ├── portalClip.ts      # cuts the ship at a portal's face
│   │   ├── Ship.tsx           # starship, plasma thrusters, needle sparks, lights
│   │   ├── livery.ts          # hull paint shader (all liveries) and TEKRON markings
│   │   ├── Tunnel.tsx         # warp corridor, streaks, star dome, white exit portal
│   │   ├── rig.ts             # mutable animation state read every frame
│   │   └── cinematic.ts       # GSAP master timeline for the warp
│   ├── audio/travelAudio.ts   # the deep-space sound of the warp, synthesised
│   ├── ui/                    # DOM overlays
│   │   ├── Hud.tsx            # logo, skip, sound, footer
│   │   ├── Lockup.tsx         # animated live-clock logo
│   │   ├── Navigation.tsx     # navigation plates and the EVENTS control
│   │   ├── Reticle.tsx        # chronometer dial
│   │   ├── EraSelect.tsx      # era picker
│   │   └── Arrival.tsx        # flash and the white-out that covers the change of page
│   ├── scenes/                # the eras
│   │   ├── ArabianNightsScene.tsx  # the desert: canvas, loading, sound, HUD
│   │   ├── EraPlaceholder.tsx # retro and dystopian
│   │   └── arabian/           # terrain, sky, sand, palaces, relics, flight, HUD, genie
│   ├── pages/                 # module pages: /competitions /gallery /about /sponsors /contact /hospitality
│   │   ├── SubPageLayout.tsx  # shared bar, hero and footer
│   │   └── modules.ts         # the six modules (rail plates and nav strip)
│   ├── data/                  # festData.ts (fest content), arabianEvents.ts (palaces), genieKnowledge.ts
│   ├── chitrangda/            # the assistant
│   │   ├── Chitrangda.tsx     # launcher, full-body stage and console
│   │   ├── service.ts         # answers (swap in a live model here)
│   │   └── knowledge.ts       # knowledge base
│   └── lib/
│       ├── eras.ts            # era names, years, blurbs
│       ├── sound.ts           # interface sounds
│       ├── arabianAudio.ts    # the desert's theme, wind and effects
│       ├── favicon.ts         # animated clock favicon
│       └── api.ts, demoApi.ts # API client for the backend (not in use yet)
├── assets/                    # source art, not served
│   ├── brand/                 # full Tekron 3.0 logo
│   ├── chitrangda/            # sprite sheet and its cleaned version
│   └── models/                # original model downloads (gitignored)
├── server/                    # Go API + SQLite (not in use yet)
├── scripts/
│   ├── blender/               # generators for the lab and portal (helpers in hardsurface.py) and arabian/
│   └── chitrangda-sprite.mjs  # cleans the Chitrangda sprite sheet
├── .github/workflows/ci.yml   # CI/CD pipeline
├── vercel.json                # build command, output, SPA rewrite
└── Makefile
```

---

## How it works

### State

`src/store/useApp.ts` is a small Zustand store. `phase` moves through `hub` → `era` → `warp`; the era itself is a page (`/era/…`). `return` covers the trip home. Beside it are `era`, `chat`, `sound` and `loadError`.

### One canvas, no per-frame React

The lab lives in a single React Three Fiber `<Canvas>` in `src/lab/Lab.tsx`, loaded lazily so the first paint is just the UI. Animation never goes through React state:

- `src/lab/rig.ts` is a plain mutable object: throttle, lift, yaw, warp, speed, camera framing and so on.
- GSAP tweens write to `rig`, and every component's `useFrame` reads from it.
- `CameraRig` blends the hub, era and chase framings from those values.

### The warp timeline

`src/lab/cinematic.ts` builds one GSAP master timeline per launch (`play(era)`):

| Time (s) | Beat |
|---|---|
| 0 – 2.5 | Ignition, lift-off, portal awakens |
| 2.5 – 4.0 | Breach through the portal centre under a white wave |
| 4.0 – 5.5 | Glide down the warp tunnel |
| 5.5 – 7.9 | Continuous acceleration; the exit portal swells ahead |
| 7.9 – 8.18 | 0.28 s snap into the exit portal |
| 8.18 – 8.36 | Solid white held |
| 8.24 | The page changes to `/era/…` under the white, which lifts once that page has drawn a clean frame |

Sound cues fire from the timeline. `skip()` jumps to the end and `reset()` returns to the lab; both silence audio. The white-out is a DOM layer (`#portal-whiteout`) above all UI. With `prefers-reduced-motion`, the whole cutscene becomes a short white crossfade.

### The trip home

`leave(from)` in `cinematic.ts` raises the white and navigates to `/` with `{ returnFromEra }` in the history state. `App.tsx` clears that state at once, so a refresh never replays it, and calls `land()`, which stages the ship in the portal, waits for drawn frames and plays the 4.5-second landing. In the desert the `Director` flies the take-off first. The other eras go straight to the white.

### The Arabian Nights desert

A finished lamp ritual is remembered in localStorage (`tekron_era_intros_v1`) and on the signed-in account (`completedEraIntros`); logging in or registering merges the two.


`src/scenes/ArabianNightsScene.tsx` is a lazy page with its own canvas. The lab's canvas stays mounted but stops drawing.

- **Story:** `arrival` → `buried` → `raise` → `rub` → `genie` → `mount` → `flight`. `Director.tsx` runs it, and writes to the plain objects in `tale.ts` that every other component reads.
- **Controls in flight:** W/S or arrows to fly, A/D or the mouse to turn, Space up, C down, Shift to boost, E to register at a gate. Touch screens get hold buttons.
- **Ground:** `terrain.ts` holds one height function for the drawn sand, the props and the carpet's lowest height. A worker bakes it to a map with slope, shade and sun visibility.
- **Collision:** palaces and rocks are stamped into a one-metre height grid (`obstacles.ts`).
- **Shadows:** a tight live map for the story, then one still map of the whole valley drawn at take-off. The carpet's own shadow is worked out in the sand shader.
- **Genie:** a pixel-art sprite that takes Chitrangda's corner on this page only and runs on her stage component. His answers come from `askGenie` in `src/services/genieService.ts`. Rebuild the sprite with `node scripts/genie-sprite.mjs`.
- **Registration** at a gate is a marker for now. It lasts until the visitor leaves the page.

### Shaders

The thrusters, portal, tunnel and exit portal are custom GLSL:

- **Thrusters:** HDR plasma plumes, each sized to its own nozzle and starting inside the bell.
  - A tight white core with pulsing shock diamonds.
  - An outer flame broken up by fast noise, fading from white to ice blue.
  - An incandescent glow disc in each bell and thin needle sparks.
  - Everything scales with throttle: a pilot glow at idle, long lances at full burn.
- **Portal:** a swirling event horizon inside three counter-rotating rings.
- **Tunnel:** a hairline filament corridor, 2,600 instanced light streaks, a star dome and a white exit portal that rushes in.

---

## 3D assets

| File | Source |
|---|---|
| `public/models/stealth_starship.glb` | "Stealth Starship" by normo, CC BY 4.0 (see [Credits](#credits)) |
| `public/models/lab_chamber.glb` | Generated by `scripts/blender/lab_chamber.py` |
| `public/models/black_portal.glb` | Generated by `scripts/blender/black_portal.py` |

| `public/models/arabian/*.glb`, `public/textures/arabian/` | Generated by the scripts in `scripts/blender/arabian/` |

The lab scripts share helpers in `scripts/blender/hardsurface.py`, the desert ones in `scripts/blender/arabian/kit.py`. Desert models carry no textures: their material names pick a shared set in `src/scenes/arabian/materials.ts`. Add `--prune false` when compressing them, or the empties that mark fires and gates are lost.

**Regenerate a model:**

```sh
Blender -b --python scripts/blender/lab_chamber.py -- --out lab_chamber.glb [--render DIR]
```

**Compress it.** The flags matter: the defaults merge the named meshes and strip the UVs the materials rely on.

```sh
npx @gltf-transform/cli optimize in.glb out.glb \
  --join false --flatten false --instance false --palette false \
  --simplify false --prune-attributes false --compress meshopt
```

Mesh-name prefixes (`wall_`, `rib_`, `trim_`, `deck_`, `pad_`, `light_`, `portal_*`) decide each mesh's material and animation.

**Starship model notes.**
- It flies along its local −X. `NOSE_YAW` in `Ship.tsx` turns it onto −Z.
- The engine positions (`NOZZLES`) and inner radii (`BELL`) were measured on this exact model. Re-measure them if you swap the model. The same goes for the leading-edge curve `LE` and the marking positions in `livery.ts`.

**Chitrangda sprite.** `node scripts/chitrangda-sprite.mjs` rebuilds `assets/chitrangda/chitrangda-clean.png` from the sprite sheet (needs ImageMagick). The avatar is a crop of its first frame.

---

## Chitrangda assistant

The chat widget is in `src/chitrangda/Chitrangda.tsx`. Answers come from `askChitrangda(query, history)` in `src/chitrangda/service.ts`, matched against `src/chitrangda/knowledge.ts`.

Closed, she is a portrait button at the bottom-right. Opened, she steps up full-body at the right edge, with the conversation console beside her. She breathes, follows the pointer slightly and nods while she talks. Her mouth moves in step with the typed reply, using two open-mouth overlays cut from the sprite sheet and laid over the idle pose. Press Esc or ×, or launch EVENTS, to close her.

To plug in a live model or a RAG endpoint, change only the service. The widget doesn't need to know.

---

## Design system

The UI is the time lab's chronometer HUD, taken from the Tekron 3.0 logo: obsidian, gunmetal, machined silver and white. There is no purple, gold or neon.

| | |
|---|---|
| Colour tokens | `ink`, `ink-2`, `steel`, `silver`, `paper`, `mute`, `signal` (Tailwind `@theme` in `src/index.css`); hairlines `--line` and `--line-on` |
| Wordmark | Michroma (`TEKRON 3.0`) and Space Grotesk (subtitle) |
| Display type | Big Shoulders Display, for labels and signage |
| Body type | Instrument Sans |
| Copy | Plain verbs. Destination labels may be uppercase; everything else is sentence case. Error messages say what went wrong and how to fix it. |

---

## Performance

- One canvas drawing at a time. Device pixel ratio is capped at 1.5 and lowered automatically by `PerformanceMonitor`.
- Instancing for repeated geometry, and no allocations inside the frame loop.
- Post-processing is one composer:
  - 2× MSAA.
  - Bloom (threshold 0.92, so only hot whites glow).
  - Vignette.
  - ACES tone mapping, applied last.
- No reflector pass: it re-renders the whole scene, measured at 25 ms against 8 ms without it.
- Glow and fire shaders output well above 1.0 (HDR). Values near 1.0 come out milky grey after tone mapping.
- Shaders clamp before `pow` so they never output NaN; bloom would spread NaN pixels into black blotches.
- Lights are dimmed to intensity 0 instead of toggling `visible`, which would recompile every lit material.
- The tunnel draws invisibly for its first frames so its shaders compile before the breach, never during it.
- Target: p95 frame time at or under 16.7 ms in the tunnel.
- Dev-only globals for debugging: `window.__r3f` (R3F state) and `window.__tl` (the active timeline).

---

## Accessibility

- Every control has a real label, a visible white focus ring and a 44 px target, and can be reached by keyboard.
- Text contrast meets 4.5:1.
- `prefers-reduced-motion` replaces the cutscene with a crossfade and stops decorative animation, including the logo glow.
- **Esc** skips the cutscene at any time.
- Sound is off until the visitor turns it on.

---

## Backend

`server/` is a Go API with SQLite, kept for the next phase (sign-up and event registration). **The current site does not call it.**

- **Endpoints:**
  - `POST /api/signup`, `/api/signin`, `/api/signout`
  - `GET /api/me`, `PUT /api/me/avatar`
  - `GET /api/events` (from the embedded `events.json`)
  - `GET/POST /api/registrations`
- **Flags:** `-addr` (default `:8080`), `-db` (default `tekron.db`), `-static` (serve the built frontend), `-trust-proxy` (read client IPs from `X-Forwarded-For`; use only behind your own proxy).
- **Tests:** `cd server && go test ./...` covers validation, duplicate accounts, sessions and the per-account sign-in rate limiter.
- **Client:** `src/lib/api.ts`. The site switches to `demoApi.ts` when `VITE_DEMO_MODE=true`.

---

## CI/CD and deployment

`.github/workflows/ci.yml` runs on every push and pull request.

1. **Check:** `npm ci`, `npm run lint`, `npm run build` (includes the type-check) and `go test ./...`.
2. **Deploy:** runs only if the checks pass. It uses the Vercel CLI (`vercel pull` → `vercel build` → `vercel deploy --prebuilt`).
   - A **pull request** gets a preview deployment; its address appears in the run summary. Pull requests from forks are checked but not deployed.
   - A **push to `main`** deploys to production at **https://tekron.injoradev.in**.

A newer push to the same branch cancels the run in progress.

**Repository secrets** (Settings → Secrets and variables → Actions):

| Secret | Value |
|---|---|
| `VERCEL_TOKEN` | A Vercel access token scoped to the team |
| `VERCEL_ORG_ID` | `orgId` from `.vercel/project.json` |
| `VERCEL_PROJECT_ID` | `projectId` from `.vercel/project.json` |

When the token expires, create a new one at vercel.com/account/settings/tokens and run `gh secret set VERCEL_TOKEN --repo nst-sdc/Tekron3.0`.

Don't also connect the repo through Vercel's Git integration, or every push will deploy twice.

**Manual deploy** (needs the Vercel CLI and a linked project):

```sh
vercel deploy          # preview
vercel deploy --prod   # production
```

`vercel.json` sets the build command, the `dist` output and a catch-all rewrite to `index.html`. `.vercelignore` keeps the server, scripts and stray local files out of uploads.

**Domain.** `tekron.injoradev.in` is a CNAME at the DNS provider pointing to the Vercel project; Vercel issues the HTTPS certificate.

---

## Contributing

1. Branch off `main` and open a pull request. CI checks it and posts a preview link.
2. Before pushing, run `npm run lint`, `npm run build` and `make test`.
3. Use conventional commit messages: `feat: …`, `fix: …`, `perf: …`, `docs: …`, `ci: …`, `chore: …`.
4. If you touch the 3D scene, follow the [performance](#performance) rules and check the full warp on a real device.

The earlier 2D RPG prototype is archived on the `archive/rpg-prototype` branch.

---

## Credits

- **"Stealth Starship"** by **normo**, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Source: https://sketchfab.com/3d-models/stealth-starship-fb7156783f3e4b6bb9f5272a981f47ee. The model was compressed for the web (meshopt geometry, WebP textures). The licence requires the credit link shown in the site footer, so it must stay.
- Fonts: [Michroma](https://fonts.google.com/specimen/Michroma), [Space Grotesk](https://fonts.google.com/specimen/Space+Grotesk), [Big Shoulders Display](https://fonts.google.com/specimen/Big+Shoulders+Display) and [Instrument Sans](https://fonts.google.com/specimen/Instrument+Sans), via Fontsource.
- Tekron 3.0 logo and the Chitrangda character belong to the Tekron 3.0 team.

Made by humans of **NST-SDC**.
