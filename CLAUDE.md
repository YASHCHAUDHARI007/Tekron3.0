# STRICT GIT & ATTRIBUTION RULES (NON-NEGOTIABLE)
- NEVER include `Co-Authored-By` trailers, "Generated with …" lines, or any mention of AI assistance or AI tool/vendor names in commit messages, trailers, code comments, docs, metadata or UI text.
- Use plain conventional commits (`feat: …`, `fix: …`, `perf: …`) authored only by the local git user.

# Tekron 3.0 — project notes
- Frontend: Vite + React 19 + TypeScript, **2D only**: SVG art + Canvas 2D VFX, GSAP (cinematics/camera), Framer Motion (UI), Zustand, Tailwind v4. No three.js.
- Backend: Go stdlib `net/http` + SQLite (`modernc.org/sqlite`) in `server/`. Event content lives in `server/events.json` (served at `/api/events`).
- View state machine in `src/store/useGame.ts`: boot → auth → avatar → hub → cockpit → world. Scenes are `React.lazy` chunks.
- `make dev` (Go :8080 + Vite :5173), `make test` (go test + tsc), `make build`.

# 2D engine (src/engine) — every scene uses it
- Game feel: a classic **top-down RPG overworld** (the feel of Pokémon Black & White 2 — 3/4 overhead view, chibi characters, 4-direction walking, NPC dialogue boxes), rendered as crisp vector art, never pixelated. Genre/feel only: all characters, places and UI are original.
- `loop.ts`: one shared rAF loop. `useTick((dt, t) => …)` per component; `damp()` for easing; dt is clamped.
- `input.ts`: `input.axis()` (WASD/arrows + `input.stick` joystick), `input.target` (click-to-walk), `input.consume('e')` for one-shot presses.
- `camera.ts`: view is `DESIGN_H` (900) world units tall (at least `MIN_VIEW_W` wide on portrait). `follow()` / `snap()` keep the player centred, clamped to the map; GSAP `swoop()` (Automatic mode), `shake()`.
- `player.ts`: `stepBody()` moves a body (feet position) in 2D with 4-direction `facing`, colliding with `Area.solids` rects (axis-separated so it slides along walls); `near()` for proximity prompts.
- `particles.ts`: pooled emitter with presets (sandstorm, dustCloud, steam, sepiaMotes, sparkle, genieSmoke, neonTrail, shockwave). Colours must be 6-digit hex.
- `Diorama.tsx`: the overworld renderer. `layers` = ground art (worldW × worldH SVG), `children` = y-sorted objects (each sets `zIndex = Math.round(feetY)`), VFX canvas, `foreground` = overhead art (roof eaves, canopies, string lights; depth >1 drifts like cloud shadows).
- `WarpCanvas.tsx`: star-streak tunnel (`speed`, `tint`, `glow`), used behind auth and through the cockpit glass.
- `src/art/avatars/Avatar.tsx`: `<Avatar id accent outfit motion />` where `motion = { moving, facing, cheer }` is a mutable object the scene writes each frame (no re-render). Position by the feet with `AVATAR_ANCHOR`/`AVATAR_SIZE` (viewBox 200×320). `<AvatarPortrait />` is the dialogue/fest-pass bust. Hub uses scale 0.6.
- Shared UI/art: `src/ui/Dialogue.tsx` (RPG dialogue box: portrait, name, typewriter, choices, `theme`), `src/ui/Prompt.tsx` (world-anchored key-cap prompt), `src/ui/Joystick.tsx` (touch stick + A button → `input.press('e')`), `src/art/TimeMachine.tsx` (`timeMachineAt()` gives door/solids; `hovering` for landings), `src/art/npc/Guide.tsx` (Ira; pattern for the era guides), `src/worlds/eras.ts` (era identity).

# 2D performance rules
- Per-frame work happens only in `useTick`/`onTick`, writing `el.style.transform`/`opacity` through refs. Never set React state per frame. Never animate layout properties or inherited CSS variables.
- Animate only `transform` and `opacity` (CSS, Framer Motion, GSAP). No `transition: all`.
- Static SVG art: gradients and shapes only, no `filter` (blur/drop-shadow) on anything that moves; fake glow with radial gradients, fake shadows with ellipses. Keep each layer's SVG lean (reuse `<symbol>`/`<use>` for repeats).
- Ambient motion (lantern flicker, window twinkle, drifting clouds) is CSS keyframes on transform/opacity, which runs off the main thread.
- Canvas: dpr capped at 2 (1 on Balanced); particles pooled (cap 1600); no allocations in the loop.
- Respect `prefers-reduced-motion`: no camera shake, gentler parallax, instant cuts instead of long cinematics.
- Check frame time with a rAF sampler while walking: target p95 ≤ 16.7 ms (and ≤ 8.3 ms on 120 Hz desktop).

# 2D art direction
- Polished modern vector RPG look: clean outlines (slightly darker stroke of each fill), soft cel shading (one shade + one highlight tone per material), warm light from the upper-left, contact-shadow ellipses under everything that stands on the ground, gentle ambient motion. Never flat unstyled boxes, never pixel art.
- Overworld perspective: 3/4 overhead. Buildings show their roof and front face; draw order by the feet/base y. Map edges are bounded by natural walls (trees, dunes, railings, water) so the camera never shows void.
- Characters: chibi (~2.5 heads tall), 4 facing views (down = front, up = back, left/right = profile), named part groups animated by transform for idle breathing, blink, 2-step walk bob and ride lean. Dialogue uses a front-facing bust portrait.
- Era fonts: Arabian `font-arabian` (Reem Kufi), Retro `font-retro` (Limelight) + `font-retro-body` (Libre Caslon), Future `font-future` (Chakra Petch). Era palettes: `an-*`, `rt-*`, `ft-*` tokens in `src/index.css`.
- All characters, mounts and landmarks are original designs; no recreations of existing game characters, maps or art.

# Design system (UI overlays)
- Concept: the UI is the time machine's **boarding & departure system** — boarding pass, split-flap departure board, brass controls. Every overlay should feel like an instrument of the machine, not a SaaS card.
- Tokens live in `src/index.css` `@theme`: `ink` #10133a (base), `ink-2` #1a1f55, `paper` #f3efff (text), `mute` #a7a6d6, `brass` #f2c14e (primary actions), `signal` #5ce1ff (focus/live), era accents `arabian` #e8a23a, `retro` #c08a4f, `future` #ff3d9a.
- Type: `font-display` Big Shoulders Display (condensed, departure-board signage) for headings, numbers, years, ticket IDs; `font-sans` Instrument Sans for body/UI. Sentence case everywhere; no all-caps eyebrow labels, no `A · B · C` meta strings, no `→` in button text.
- One memorable element per screen; everything else quiet. Vary radius by hierarchy (pass/ticket shapes can have notched corners; controls are pill or square, not one radius everywhere). No grey drop shadows; use ink-on-ink contrast and thin brass/signal hairlines.
- Motion: one orchestrated moment per screen + motion that answers user actions (Framer Motion). Respect `prefers-reduced-motion`.
- Copy: plain verbs, says what happens ("Create account", "Confirm avatar", "Board the time machine"). Errors say what's wrong and how to fix it.
- Accessibility: real labels on inputs, visible focus (signal ring), 4.5:1 contrast, every world interaction also reachable by keyboard/button.
