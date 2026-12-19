# STRICT GIT & ATTRIBUTION RULES (NON-NEGOTIABLE)
- NEVER include `Co-Authored-By` trailers, "Generated with …" lines, or any mention of AI assistance or AI tool/vendor names in commit messages, trailers, code comments, docs, metadata or UI text.
- Use plain conventional commits (`feat: …`, `fix: …`, `perf: …`) authored only by the local git user.

# Tekron 3.0 — project notes
- Frontend: Vite + React 19 + TypeScript, React Three Fiber/drei, GSAP (camera), Framer Motion (HUD), Zustand, Tailwind v4. Source in `src/`.
- Backend: Go stdlib `net/http` + SQLite (`modernc.org/sqlite`) in `server/`. Event content lives in `server/events.json` (served at `/api/events`).
- One persistent `<Canvas>` (`src/three/Stage.tsx`); each view/world is a lazy chunk so unmounting disposes its GPU resources.
- View state machine lives in `src/store/useGame.ts`: boot → auth → avatar → hub → cockpit → world.
- No external 3D assets: procedural geometry, instancing, custom GLSL, Points particles only.
- `make dev` (Go :8080 + Vite :5173), `make test` (go test + tsc), `make build`.

# 3D rules (from the threejs-* skills; every scene must follow these)
**Frame loop**
- Animate only in `useFrame((state, delta) => …)` by mutating refs. Never `setState` inside it; never use a separate rAF loop.
- Use `delta` for motion, `state.clock.elapsedTime` (the property) for oscillations, never `getElapsedTime()`. Ease with `THREE.MathUtils.damp(cur, target, lambda, delta)`.
- No allocations per frame: hoist `Vector3`/`Matrix4`/`Color` scratch objects to module scope or `useMemo`.
- Store-driven values the loop needs: read with `useGame.getState()` inside `useFrame`, not via a hook subscription.

**Draw calls & memory**
- Repeating props (dunes, lamps, lanterns, buildings, windows) use one `InstancedMesh` per shape, with matrices set once in `useLayoutEffect`. Static clusters can be merged with `BufferGeometryUtils.mergeGeometries` per cluster.
- Static scenery: `matrixAutoUpdate={false}` after placement.
- Prefer opaque materials; keep transparent/additive layers few and small (fill rate). Double-sided transparent costs 2 draws (use `forceSinglePass`).
- Shadows: no real-time shadow maps by default. Use drei `ContactShadows frames={1}` (baked) or a blob texture under characters. If a shadow light is ever used, set `shadows="percentage"` (not `true`) and tight shadow-camera bounds.
- Lights: one hemisphere + one directional per scene; emissive materials + selective bloom for glow, not extra point lights.
- Geometry/materials declared as JSX are disposed on unmount. Anything created with `new` in `useMemo` that is passed via props must be disposed in a `useEffect` cleanup.

**Shaders**
- `ShaderMaterial` (not Raw) for custom GLSL; leave `glslVersion` unset. End fragment shaders with `#include <tonemapping_fragment>` and `#include <colorspace_fragment>` unless the output is meant to be emissive/raw.
- Never name uniforms `position`, `normal`, `uv`, `modelViewMatrix`, `cameraPosition`; uniform `opacity` must be declared and written by hand.
- Create uniform objects once (`useMemo`) and update `.value` in `useFrame`. Don't toggle compile-time material flags (`transparent`, `side`, `flatShading`, …) at runtime.
- On InstancedMesh with ShaderMaterial, apply `instanceMatrix` in the vertex shader.
- Points/particles animated in the vertex shader (sand, steam, sparks) need `frustumCulled={false}` on that one object only. Size points with `gl_PointSize = size * (scale / -mvPosition.z)`.
- Sky domes: `side={THREE.BackSide}`, `depthWrite={false}`, follow the camera.

**Animation**
- Avatars and props are procedural rigs (groups of primitives) animated in `useFrame`: idle bob/breath on absolute time, walk cycle phase driven by speed, blend weights damped. No glTF/AnimationMixer unless a real model is introduced.
- Camera choreography uses GSAP timelines on refs/proxy objects, killed in effect cleanup.

**Performance**
- `Stage` caps dpr at 1.5 (1 on Balanced or when `PerformanceMonitor` declines). Don't override dpr inside scenes.
- Check `gl.info.render.calls` while building a scene (target: < 150 draw calls per world).

# Design system (UI overlays)
- Concept: the UI is the time machine's **boarding & departure system** — boarding pass, split-flap departure board, brass controls. Every overlay should feel like an instrument of the machine, not a SaaS card.
- Tokens live in `src/index.css` `@theme`: `ink` #10133a (base), `ink-2` #1a1f55, `paper` #f3efff (text), `mute` #a7a6d6, `brass` #f2c14e (primary actions), `signal` #5ce1ff (focus/live), era accents `arabian` #e8a23a, `retro` #c08a4f, `future` #ff3d9a.
- Type: `font-display` Big Shoulders Display (condensed, departure-board signage) for headings, numbers, years, ticket IDs; `font-sans` Instrument Sans for body/UI. Sentence case everywhere; no all-caps eyebrow labels, no `A · B · C` meta strings, no `→` in button text.
- One memorable element per screen; everything else quiet. Vary radius by hierarchy (pass/ticket shapes can have notched corners; controls are pill or square, not one radius everywhere). No grey drop shadows; use ink-on-ink contrast and thin brass/signal hairlines.
- Motion: one orchestrated moment per screen + motion that answers user actions (Framer Motion). Respect `prefers-reduced-motion`.
- Copy: plain verbs, says what happens ("Create account", "Confirm avatar", "Board the time machine"). Errors say what's wrong and how to fix it.
- Accessibility: real labels on inputs, visible focus (signal ring), 4.5:1 contrast, every 3D interaction also reachable by keyboard/button.
