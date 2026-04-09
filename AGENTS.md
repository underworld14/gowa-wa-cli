# Repository Guidelines

## Project Structure & Module Organization

This repository is a Bun-based CLI for GOWA with a local SQLite cache.

- `src/` contains all runtime code.
- `src/commands/` holds CLI command handlers such as `send`, `read`, `sync`, and `contacts`.
- `src/gowa-client.ts` wraps the GOWA HTTP API.
- `src/database.ts` manages SQLite tables for chats, messages, contacts, and sync state.
- `src/commands/server.ts` owns the optional Docker Compose bootstrap flow for the local GOWA runtime.
- `src/*.test.ts` contains Bun tests colocated with the related modules.
- `docs/` contains design notes, agent usage guidance, and review artifacts.
- `.codex/skills/gowa-cli/SKILL.md` documents the preferred agent workflow for this CLI.

## Build, Test, and Development Commands

Use Bun for all local development:

- `bun install` installs dependencies and refreshes `bun.lock`.
- `bun test` runs the full test suite.
- `bun run typecheck` runs TypeScript without emitting files.
- `bun run build` compiles a native Bun executable to `dist/gowa-cli`.
- `bun run server:init` writes the local Docker runtime files to `~/.gowa-cli/runtime/`.
- `bun run server:up` starts the bundled local GOWA container via Docker Compose.
- `bun src/index.ts help` runs the CLI directly in development.

## Coding Style & Naming Conventions

- Language: TypeScript with ES modules.
- Indentation: 2 spaces, keep files ASCII unless the file already uses Unicode.
- Prefer small focused modules over large abstractions.
- Use `camelCase` for variables/functions, `PascalCase` for classes, and descriptive command names in `src/commands/`.
- Keep command outputs structured through the shared JSON envelope in `src/output.ts`.
- Follow existing patterns before introducing new helpers.

## Testing Guidelines

- Test framework: Bun test runner.
- Add or update tests before changing behavior.
- Name tests as `*.test.ts` and keep them near the code they verify.
- Cover API normalization, SQLite persistence, and command behavior, especially `--json` output and sync/contact flows.
- Run `bun test && bun run typecheck && bun run build` before finishing work.

## Commit & Pull Request Guidelines

- Current history uses short, intent-first commit subjects, for example: `Initial commit: Personal WhatsApp CLI with GOWA`.
- Prefer concise subjects that explain why the change exists, not just what changed.
- PRs should include: a brief summary, affected commands/modules, verification results, and any GOWA/config assumptions.
- If CLI output or docs change, update `README.md`, `docs/design.md`, and agent docs in the same PR.

## Security & Configuration Tips

- Do not hardcode GOWA credentials or device IDs.
- Prefer `~/.gowa-cli/config.json` or environment variables for secrets.
- For multi-device GOWA setups, set `gowa.deviceId` or `GOWA_DEVICE_ID`.
- For automation, prefer `--json` and run `sync` before relying on unread/contact freshness.
