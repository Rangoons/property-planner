# Property Planner

A Sims-style 3D planner for a home and property. See [SPEC.md](SPEC.md) for the design.

Live at https://rangoons.github.io/property-planner/ (Chrome only).

## Running locally

Needs Node 24.

```sh
npm install
npm run dev          # http://localhost:5173/property-planner/
```

## Tests

```sh
npm run typecheck    # TypeScript, strict mode
npm test             # editor-core unit tests (Vitest, Node, no DOM)
npm run test:smoke   # Playwright smoke test against the production build
```

Before the first smoke test run, install the browser once:

```sh
npx playwright install chromium
```

The smoke test builds the app, serves it under `/property-planner/` (the GitHub Pages path) and checks in headless Chrome that the page loads, a 3D canvas appears and the console has no errors.

## Layout

- `src/core/` — the editor core: framework-free TypeScript holding the project. No React, Three.js, DOM or IndexedDB (its tsconfig has no DOM types). The project changes only through `dispatch(command)`; the shell reads it only through `query`.
- `src/core/testing/session.ts` — `playSession(steps)` plays a scripted user session (tool events, typed values and commands) against a fresh core and returns its queries. Editor-core tests use it.
- `src/store.ts` — the Zustand bridge from the core to React.
- `src/scene/` — the Three.js scene, via @react-three/fiber and drei. One unit is one foot.
- `e2e/` — the Playwright smoke test.

## Deploying

Every push and pull request runs the typecheck, unit tests and smoke test in GitHub Actions. Pushes to `main` deploy to GitHub Pages only when all three pass.
