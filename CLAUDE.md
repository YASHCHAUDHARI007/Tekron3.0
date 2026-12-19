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
