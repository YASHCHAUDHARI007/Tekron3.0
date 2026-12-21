# STRICT GIT & ATTRIBUTION RULES (NON-NEGOTIABLE)
- NEVER include `Co-Authored-By` trailers, "Generated with …" lines, or any mention of AI assistance or AI tool/vendor names in commit messages, trailers, code comments, docs, metadata or UI text.
- Use plain conventional commits (`feat: …`, `fix: …`, `perf: …`) authored only by the local git user.

# Tekron 3.0 — project notes
- Frontend: Vite + React 19 + TypeScript. 3D via three, @react-three/fiber and drei (lazy chunk); GSAP for the cinematic timeline, Framer Motion for UI, Zustand, Tailwind v4.
- Backend: Go stdlib `net/http` + SQLite (`modernc.org/sqlite`) in `server/`, kept for later. The current homepage has no sign-up or sign-in and does not call it. `src/lib/api.ts` / `demoApi.ts` are the unused client.
- `make dev` (Go :8080 + Vite :5173), `make test` (go test + tsc), `make build`.
- CI/CD: `.github/workflows/ci.yml` runs lint, build and go test on every push and PR, then deploys with the Vercel CLI (PR = preview, main = production at tekron.injoradev.in). Needs repo secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`.
- The previous 2D RPG prototype is archived on branch `archive/rpg-prototype`.

# Experience flow
- State machine in `src/store/useApp.ts`: `phase` = hub, era (era select), warp (the cutscene), arrival. Plus `era`, `drawer`, `chat` (Chitrangda panel open), `sound`, `loadError`.
- One R3F Canvas (`src/lab/Lab.tsx`, lazy): `Hangar.tsx` (loads `lab_chamber.glb`, assigns PBR by mesh-name prefix, dust motes), `Portal.tsx` (loads `black_portal.glb`, counter-rotates the three rings, GLSL event horizon), `Ship.tsx` (stealth starship, auto-normalised; HDR plasma plumes (Mach-diamond core + eroded mantle, scaled to each measured bell radius `BELL` and recessed inside it), bell glow discs, needle sparks and thin wingtip wisps on measured nozzles, driven by `rig.throttle`; banks with `rig.roll`, high-G `rig.jitter`; relativistic stretch anchored at the tail), `Tunnel.tsx` (ship-relative post-breach space: wide r=32 corridor with hard-thresholded hairline filament shader, 2,600 instanced needle streaks, r=180 star dome, smooth white exit portal at the vanishing point that rushes in with `rig.exit`, three grazing hull lights). `rig.speed` is the warp amount 0..1 after the breach. `CameraRig` in Lab.tsx blends hub / era / chase framings from `rig`.
- `src/lab/rig.ts` is the mutable animation state. `src/lab/cinematic.ts` builds the GSAP master timeline (`play(era)`): ignition and portal awakening (0-2.5 s), breach through the portal centre under a white wave (2.5-4.0), glide (4.0-5.5), continuous acceleration with the portal swelling ahead (5.5-7.9), 0.28 s snap at the threshold straight into the portal (7.9-8.18), solid white held 0.18 s, arrival at 8.36. Audio cues (`sfx.glide/surge/impact/chord`) fire from the timeline; `skip` and `reset` call `sfx.stopAll`. The whiteout is `#portal-whiteout` (z 9999, above all UI). One continuous chase camera, no cuts. Also `zoom`, `skip`, `reset`. No per-frame React state; useFrame reads `rig`. DOM overlays (`white`, `flash`, `arrival`, `content`) register in `cinematic.dom`.
- DOM overlays in `src/ui/`: `Hud` (animated `Lockup`: live-time clock hands in the emblem and the "o", Skip during warp, sound, ship credit), `Navigation` (six reticle links plus the EVENTS launch control), `Reticle` (chronometer dial), `EraSelect`, `Arrival` (flash, white-out, arrival screen), `Drawer` (native dialog, coming soon), plus `src/chitrangda/` (bottom-right assistant).
- Chitrangda: closed = bottom-right portrait launcher; open = full-body stage (`public/images/chitrangda/idle.webp`, right edge, height `clamp(440px, 74vh, 760px)`) with breathing, pointer parallax and a speaking nod, plus the console to her left (raised above EVENTS). Lip-sync swaps small mouth overlays (`mouth-a/b.webp`, cut from the talking frames of `assets/chitrangda/chitrangda-sheet.png`) over the idle body, so hair never flickers. Replies type out with punctuation pauses; a new question or a click finishes the current line. Opening hides the right nav rail (both rails on phones); Esc, × and EVENTS close it. `sfx.chime` plays on each reply when sound is on.
- Chitrangda answers through `src/chitrangda/service.ts` (`askChitrangda(query, history)`), backed by `src/chitrangda/knowledge.ts`. Swapping in a live model or RAG endpoint touches only the service.
- Esc or the Skip button jumps to the arrival screen. `prefers-reduced-motion` replaces the cutscene with a short white crossfade.
- Era years: Arabian Nights 0850, Retro 1900s 1920, Future 2199 (from 2027). `lib/eras.ts`. Arrival screens are placeholders; no era world exists yet.
- `src/lib/favicon.ts`: canvas favicon (rotating ticks, live hands) swapped into one `#dynamic-favicon` link at ~9 fps; static icons in `index.html` are the first-paint fallback.
- `lib/sound.ts`: synthesised Web Audio only, off by default (toggle top right).

# Assets
- `public/models/stealth_starship.glb`: "Stealth Starship" by normo, CC BY 4.0 (https://sketchfab.com/3d-models/stealth-starship-fb7156783f3e4b6bb9f5272a981f47ee). The credit link bottom-left in hub and era select must stay. Compressed with gltf-transform (meshopt, webp, 2048 px). The model flies along its local -X; `NOSE_YAW` turns it to -Z. `NOZZLES` in Ship.tsx are measured on this model.
- `public/models/lab_chamber.glb` and `black_portal.glb` are generated by `scripts/blender/lab_chamber.py` and `black_portal.py` (shared helpers in `hardsurface.py`): `Blender -b --python <script> -- [--render DIR] [--out FILE]`. Optimise with `npx @gltf-transform/cli optimize in out --join false --flatten false --instance false --palette false --simplify false --prune-attributes false --compress meshopt`: the defaults merge the named meshes and strip UVs. Mesh-name prefixes (`wall_`, `rib_`, `trim_`, `deck_`, `pad_`, `light_`, `portal_*`) drive materials and animation.
- `public/images/tekron-emblem-core.png` and `tekron-wordmark.png` are cut from the Tekron 3.0 logo (`assets/brand/`). `public/images/chitrangda-avatar.png` is a crop of `assets/chitrangda/chitrangda-clean.png` frame 0 (made by `node scripts/chitrangda-sprite.mjs` from the sheet, needs ImageMagick). `assets/` holds source art that is not served: the full logo, the Chitrangda sheet, and (gitignored) the original 21 MB starship download in `assets/models/`.

# 3D performance rules
- One Canvas, dpr capped at 1.5 and lowered by PerformanceMonitor. Instancing for repeated geometry, no per-frame allocations.
- Post: one EffectComposer (2x MSAA) with Bloom (threshold 0.92, so only emissive whites bloom), Vignette, ACES ToneMapping last. No chromatic aberration: the look is monochrome. No reflector pass: it re-renders the whole scene (measured 25 ms vs 8 ms).
- Lights never toggle `visible` (it changes the light count and recompiles every lit material); set intensity 0 instead.
- Glow and fire shaders output well above 1 (HDR): ACES flattens values near 1 into milky grey.
- Shaders must never output NaN (clamp before `pow`): bloom spreads NaN pixels into large black blotches.
- The tunnel pre-warms by drawing invisibly (`colorWrite = false`) for its first frames, so the breach never stalls on shader compiles. `gl.compile` alone is not enough: the composer's render target changes the program key.
- Respect `prefers-reduced-motion`. Target p95 frame time at or under 16.7 ms during the tunnel.
- Dev only: `window.__r3f` (R3F state), `window.__tl` (active cinematic timeline), `window.__app` (store).

# Design system (UI overlays)
- Concept: the UI is the time lab's chronometer HUD, taken from the Tekron 3.0 logo: obsidian, gunmetal, machined silver, white. No purple, gold or neon. Tokens in `src/index.css` `@theme`: `ink`, `ink-2`, `steel`, `silver`, `paper`, `mute`, `signal`; hairlines `--line` / `--line-on`.
- Type: `font-display` Big Shoulders Display for labels and signage, `font-sans` Instrument Sans for body. Destination labels may be uppercase; other copy is sentence case.
- Copy: plain verbs. Errors say what is wrong and how to fix it.
- Accessibility: real labels, visible focus (white ring), 4.5:1 contrast, 44 px targets, everything reachable by keyboard.
