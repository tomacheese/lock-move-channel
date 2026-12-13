# AGENTS.md

## Language

- Write commit descriptions, PR/Issue text, code comments/docstrings and documents in English.
- Exceptions: end-user-facing notification/UI text (Discord embeds, slash command descriptions), Japanese data patterns/fixtures, quotations, technical identifiers, the Japanese fork-PR approval comment text in workflows and its `body-includes` match key (they must match each other), and `package.json` (always English).
- Error messages are written in English.

## Overview

A Discord bot that detects channel moves and automatically restores the saved order. It supports locking channel positions per server, auto-restore, and slash commands (`/lock-move-channel register|unregister|save|load|lock|unlock`).

- Stack: TypeScript, Node.js (version in `.node-version`), discord.js, `@book000/node-utils` (`Logger`, `ConfigFramework`), pnpm.

## Commands

```bash
pnpm install       # install dependencies
pnpm dev           # run with tsx watch (the only place TypeScript runs directly)
pnpm build         # tsc -p tsconfig.build.json (emits dist/; excludes tests, src/test-helpers.ts and src/vitest.config.ts)
pnpm start         # node dist/main.js (requires pnpm build first)
pnpm clean         # rimraf dist
pnpm lint          # prettier + eslint + tsc --noEmit
pnpm fix           # prettier + eslint auto-fix
pnpm test          # vitest run with coverage (fails below the line-coverage floor)
```

## Architecture

- `src/main.ts`: entry point. Loads `data/config.json` and starts `Discord`.
- `src/config.ts`: `ConfigInterface` and validation. Keep it in sync with `schema/Configuration.json` (and `README.md` when settings change).
- `src/discord.ts`: Discord client. Slash commands are listed in `Discord.routes`; a new command goes in `src/commands/` and must be imported and added there.
- `src/commands/`: slash subcommand implementations (`BaseCommand`).
- `src/events/`: Discord event handlers (`BaseDiscordEvent`).
- `src/manager/`: singletons for moved channels, restore-in-progress state and the 5-minute auto re-lock.
- `src/server.ts`: `LockMoveChannelServer`, per-guild state persisted as JSON.
- `tsconfig.build.json`: production build config used by `pnpm build`; it extends the base tsconfig and excludes tests and test-only files.

## Testing

- Tests are `src/**/*.test.ts`, run by vitest through `src/vitest.config.ts` (the config lives in `src/` so tsconfig and ESLint cover it; the `#/` alias is set there).
- Shared fakes (fake Discord wrapper, guild, channel, interaction, fake `node:timers/promises` timers, temp `BASE_SERVER_DIR`) are in `src/test-helpers.ts`.
- Tests use no real token, guild or network.
- A test that starts an `AutoLockManager` timer must mock `node:timers/promises` with `fakeTimers` and cancel the timer in cleanup.
- The line-coverage floor is `coverage.thresholds.lines` in `src/vitest.config.ts`.
- A bug fix should come with a regression test.

## Conventions and invariants

- Never enable `skipLibCheck` to work around type errors.
- Sources under `src/` (production and test) do not use `../` or `@/` imports: imports that leave the current directory upward or sideways use the `#/...` form, while `./` imports of the same directory or its subdirectories stay as they are (for example `./commands/register` in `src/discord.ts`). `tsc` does not rewrite specifiers, so Node resolves `#/` at runtime through `imports` in `package.json` (`#/*` -> `./dist/*.js`; the `.js` is required because Node does not probe extensions for `imports` targets); tsconfig `paths` (`#/*` -> `./src/*`) serves `tsc`, and the alias in `src/vitest.config.ts` serves tests. Do not write `.js` extensions in import statements and do not add a runtime resolver package (such as `tsconfig-paths`).
- Runtime packages (`discord.js`, `@book000/node-utils`) belong in `dependencies`; everything else belongs in `devDependencies`.
- The Docker image is multi-stage: it builds with `pnpm run build`, installs production dependencies only and runs `node dist/main.js` directly (no pnpm, `tsx`, `typescript` or TypeScript sources in the runner).
- The pnpm tag of `ghcr.io/pnpm/pnpm` in the `Dockerfile` must equal `packageManager` in `package.json` (Renovate groups them).
- If an existing message has a leading emoji, give new messages a single leading emoji too.
- Document functions and interfaces with English docstrings.
- Do not commit credentials. The Discord token lives in `data/config.json`; do not log it or other sensitive data.
- Config path: `data/config.json`, overridable with `CONFIG_PATH` / `CONFIG_FILE` (handled by `ConfigFramework`). The Docker image sets `CONFIG_PATH=/data/config.json`.
- Per-server data lives in `data/servers/<guildId>.json`, overridable with `BASE_SERVER_DIR` (`/data/servers/` in Docker). Keep persistence under `data/` in mind for Docker.
- Channel reordering and restoring hit the Discord API; be mindful of rate limits.
- Do not add commits to Renovate-created PRs.
- Branches follow Conventional Branch; commits follow Conventional Commits.
