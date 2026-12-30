<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project guidance

Start with [docs/README.md](docs/README.md) for current decisions, delivery status and the next integration. The root [README](README.md) covers setup. See [CONTRIBUTING.md](CONTRIBUTING.md) for Git hooks, CI and verification. The local design rounds and browser recordings in `docs/proposal/` are optional. See the [UI implementation and evidence](docs/ui-plan.md).

- **One report, one long page.** See [product decisions](docs/product.md). Keep report sections mounted. Use in-page focus and local controls for details. Reserve site navigation for distinct, available report types.
- **Shared renderer.** `src/app/` serves the static example. `src/main.tsx` starts the offline and local editions. Both use `src/App.tsx`, `src/reports/ai/` and `src/share/`. The [orbit renderer](src/reports/ai/flow/orbit.ts) serves both the page and PNGs. Keep the [motion layer](src/reports/ai/flow/FlowArt.tsx) aligned with the static chart and respect the [report motion setting](src/motion.ts). Use the [calendar spectrum](src/reports/ai/flow/spectrum.ts) for dated artwork and a fixed palette for hidden daily data. Use [the shared composition scale](src/reports/ai/composition.ts) for proportional layer thicknesses. Keep the [weekday summary](src/reports/ai/rhythm.ts) on the source calendar. Keep dates, numbers and export text derived from the report. See [module boundaries](docs/architecture.md).
- **Interaction.** Use [the shared focus and sheet helpers](src/ui.tsx) for in-page jumps, keyboard groups and dialogs. A date targets the readout, a month targets the daily section. Keep [short-screen actions](tests/sheets.ts) visible and preserve [cropped date and large-number tests](tests/periods.spec.ts).
- **Local data.** Check [the v1 contract](docs/local-report.md) before changing `src/session/`, `src/data/` or [the shared launcher](scripts/launcher.ts). Keep collection outside the page. Use synthetic fixtures for tests. Do not expose raw histories, local session URLs or personal data in logs, screenshots, published builds or Git.
- **Verification.** After a fresh clone use `pnpm install --frozen-lockfile` and `pnpm hooks:install`. Run `pnpm format` for intended format changes, `pnpm test` for unit tests, `pnpm check:fast` for lint, types and units, and `pnpm check` for full validation including both builds and Chromium. Install Chromium once with `pnpm exec playwright install chromium`. For mobile interaction and canvas changes, install WebKit with `pnpm exec playwright install webkit` and run `pnpm test:webkit` after the build. Rebuild with `pnpm build:offline` before testing the offline entry directly. `pnpm build:launcher` also embeds that result in the self-contained Node program. Run `pnpm build` to verify the matching site and launcher. It includes [artifact checks](scripts/verify-build.ts), which can be rerun with `pnpm test:build`.
- **Keep context current.** When modules, commands or nested guidance change, update the corresponding links and commands here and in the docs index. Put changing status in the index. Preserve both generated Next.js blocks above.
