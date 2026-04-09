# gowa-cli

Personal WhatsApp CLI for Bun, backed by GOWA and a local SQLite cache.

## Features

- Send messages through GOWA
- Read chats and summarize groups using current GOWA endpoints
- Sync chats, messages, and contacts into local SQLite
- Persist every contact the CLI can access or see through GOWA
- List, save, sync, and lookup contacts from the local cache
- Return stable `--json` output for AI agents
- Run a polling daemon that syncs first, then reports unread state

## Runtime

- Bun `>=1.3`
- GOWA server reachable over HTTP
- Optional GOWA basic auth
- Recommended for GOWA v8+: configure `gowa.deviceId` / `GOWA_DEVICE_ID`

## Install

```bash
bun install
bun run build
```

Run directly:

```bash
bun src/index.ts help
```

## Config

Default config path:

```text
~/.gowa-cli/config.json
```

Precedence:

1. CLI flags
2. Environment variables
3. Config file

Example config:

```json
{
  "gowa": {
    "url": "http://localhost:3000",
    "deviceId": "my-device-id",
    "basicAuth": {
      "username": "admin",
      "password": "secret"
    }
  },
  "app": {
    "dataDir": "~/.gowa-cli",
    "checkIntervalMinutes": 60
  },
  "notifications": {
    "enabled": true,
    "unreadThreshold": 1
  },
  "sync": {
    "pollIntervalMinutes": 60,
    "defaultMessageLimit": 50,
    "contactAutoUpsert": true
  },
  "output": {
    "defaultJson": false
  }
}
```

Useful env vars:

```bash
export GOWA_URL="http://localhost:3000"
export GOWA_USERNAME="admin"
export GOWA_PASSWORD="secret"
export GOWA_DEVICE_ID="my-device-id"
export WA_CLI_DATA_DIR="$HOME/.gowa-cli"
export WA_CLI_OUTPUT_JSON="true"
```

## Commands

### Messages

```bash
gowa-cli send --to "628123456789" --message "Hello"
gowa-cli read --chat "628123456789" --limit 20
gowa-cli summary --group "Ops Team" --limit 50
gowa-cli unread
gowa-cli sync --scope messages --limit 50
gowa-cli daemon
```

### Contacts

```bash
gowa-cli contacts sync
gowa-cli contacts list
gowa-cli contacts list --query "alice"
gowa-cli contacts save --phone "628123456789" --name "Alice" --enrich
gowa-cli contacts get --phone "628123456789"
```

### Config

```bash
gowa-cli config
gowa-cli config --key gowa.url --value "http://localhost:3000"
gowa-cli config --key output.defaultJson
```

## Agent Usage

For automation, always prefer `--json`.

Examples:

```bash
gowa-cli sync --scope all --json
gowa-cli unread --json
gowa-cli contacts list --query "alice" --json
gowa-cli contacts save --phone "628123456789" --name "Alice" --enrich --json
```

JSON shape:

```json
{
  "ok": true,
  "command": "contacts list",
  "data": {},
  "meta": {}
}
```

Error shape:

```json
{
  "ok": false,
  "command": "contacts save",
  "error": {
    "code": "INVALID_PHONE",
    "message": "Invalid phone number format",
    "details": null
  }
}
```

Agent rules:

- Run `sync` before workflows that need fresh unread or contact data.
- Treat SQLite as cache plus lookup layer, not upstream truth.
- Contacts are auto-upserted when seen during read, summary, sync, or explicit contact operations.
- Manual contact names override synced GOWA names.

See [docs/agent-usage.md](/Users/izzadev/projects/gowa-wa-cli/docs/agent-usage.md) and [.codex/skills/gowa-cli/SKILL.md](/Users/izzadev/projects/gowa-wa-cli/.codex/skills/gowa-cli/SKILL.md).

## Local Data

SQLite lives in:

```text
~/.gowa-cli/gowa-cli.db
```

Main tables:

- `messages`
- `chats`
- `contacts`
- `sync_state`

## Development

```bash
bun test
bun run typecheck
bun run build
```

## GOWA Endpoints Used

- `GET /app/status`
- `POST /send/message`
- `GET /chats`
- `GET /chat/{chatId}/messages`
- `GET /user/my/groups`
- `GET /group/info`
- `GET /user/my/contacts`
- `GET /user/check`
- `GET /user/info`
