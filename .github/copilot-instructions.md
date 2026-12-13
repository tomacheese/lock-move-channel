# Copilot review instructions

Development rules, commands and architecture are in `AGENTS.md`; do not duplicate them here.

## Already enforced (do not flag)

- Formatting is enforced by Prettier (`.prettierrc.yml`) and linting by `@book000/eslint-config`; CI runs `pnpm lint` (prettier + eslint + tsc).

## Review focus

- Language: comments and docstrings in English; error messages in English (user-facing Discord text may be Japanese).
- Type safety: `skipLibCheck` must not be enabled to hide type errors; flag needless `any` or type assertions.
- Secrets: the Discord token must not appear in code, logs or commits.
- Discord API: rate limits, intents/permissions, and side effects of destructive operations (reordering, deleting channels).
- Config schema: `schema/Configuration.json` and `ConfigInterface` in `src/config.ts` stay consistent; update `README.md` when needed.
- Commands: a new slash command lives in `src/commands/` and is registered in `Discord.routes` in `src/discord.ts`.

## Known patterns (do not flag)

- There are no tests; absence of tests alone is not blocking.
- `pnpm dev` runs the TypeScript sources with `tsx`; `pnpm start` and the Docker image run the compiled `dist/main.js`, so a missing `dist` before `pnpm build` is not a defect.
- Do not use `../` or `@/` imports; use `#/...` for imports outside the current directory tree (`./` for the same directory or its subdirectories), resolved at runtime by `imports` in `package.json`; do not write `.js` extensions in import statements.
- `Logger` / `ConfigFramework` from `@book000/node-utils` are the intended logging/config approach.
