# Development conventions

- This is a standalone OpenCode **V2 TUI plugin**, not the OpenCode monorepo.
- Read `README.md` for scope and `docs/development.md` for setup and verification.
- Use the built-in `opencode` skill for the host API and the project-local official
  `opentui` skill for rendering, Solid, lifecycle and tests. Fetch the V2 docs when
  changing host-specific APIs; do not use V1 examples as implementation guidance.
- Target the versions pinned in `package.json` and `bun.lock`. OpenCode provides
  the runtime peers; do not bundle a second OpenTUI or Solid runtime.
- Node/npm is the bootstrap/command runner; native rendering and tests use the
  project-local Bun. Do not upgrade global Node, Bun or OpenCode for this project.
- Run `npm run check` after code changes. Keep tests offline, with explicit
  renderer sizes and cleanup in `finally`. Do not call paid models from tests.
- Keep generated `dist/` and `node_modules/` out of version control.
- Preserve the distinction between configured, available and loaded resources;
  reported metrics, estimates and missing data must remain distinguishable.
- Do not read or persist secrets to compute provenance or diagnostics.
- Do not install the plugin into global OpenCode configuration or restart the
  shared service without explicit user approval. Use the standalone preview for
  basic UI development; live-host verification is a separate step.
