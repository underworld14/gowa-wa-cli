# Agent Usage Guide

This document is for agents that call `gowa-cli` directly.

## Defaults

- Prefer `--json` on every command.
- Use `server init` once before local Docker bootstrap, then manage the bundled GOWA service through `server up/down/status/logs`.
- Run `gowa-cli sync --scope all --json` before workflows that need fresh unread or contact state.
- Treat SQLite as cache and lookup state, not upstream truth.
- Preserve upstream error messages from the JSON `error.details` field.
- For login handoff flows, prefer saving a QR artifact to disk and forwarding that file path to Telegram/OpenClaw.
- Prefer config-backed basic auth over exporting credentials in the shell for every command.

## Command Recipes

### Fresh unread report

```bash
gowa-cli sync --scope all --json
gowa-cli unread --json
```

### Start the bundled local GOWA server

```bash
gowa-cli server init --json
gowa-cli server up --json
gowa-cli server status --json
```

### Persist basic auth into config

```bash
gowa-cli config --key gowa.basicAuth.username --value "admin" --json
gowa-cli config --key gowa.basicAuth.password --value "admin" --json
```

### Bootstrap and authenticate the primary device

```bash
gowa-cli auth init --device-id "my-device-id" --json
gowa-cli auth login --save "$HOME/.gowa-cli/auth/login.png" --json
```

### Pair login with code

```bash
gowa-cli auth pair --phone "628123456789" --json
```

### Find a contact

```bash
gowa-cli contacts list --query "alice" --json
```

### Save a local contact with enrichment

```bash
gowa-cli contacts save \
  --phone "628123456789" \
  --name "Alice" \
  --enrich \
  --json
```

### Resolve one contact and cache it

```bash
gowa-cli contacts get --phone "628123456789" --json
```

### Read a chat

```bash
gowa-cli read --chat "628123456789" --limit 20 --json
```

### Summarize a group

```bash
gowa-cli summary --group "Ops Team" --limit 50 --json
```

### Send a message

```bash
gowa-cli send --to "628123456789" --message "Hello" --json
```

## Freshness Model

- `contacts sync` pulls `user/my/contacts` into SQLite.
- `read`, `summary`, and message sync also upsert seen contacts into SQLite.
- manual names set by `contacts save` override synced names.
- `unread` reflects the last synced upstream-backed cache state.
- `auth login` saves a QR image locally by default and may also include `terminal_qr` text when decode/render succeeds.

## JSON Contract

Success:

```json
{
  "ok": true,
  "command": "sync",
  "data": {
    "chats_synced": 3,
    "messages_synced": 74,
    "contacts_synced": 12
  }
}
```

Failure:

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

## Multi-device Note

For GOWA v8-style setups, configure `gowa.deviceId` or `GOWA_DEVICE_ID` so requests send `X-Device-Id`.

For this CLI, one primary device is assumed for normal commands. Auth commands manage that primary device rather than exposing full multi-device selection.

The bundled Docker flow writes runtime files to `~/.gowa-cli/runtime/` and shells out to `docker compose`. Docker itself is not embedded into the CLI binary.
