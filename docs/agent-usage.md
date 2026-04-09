# Agent Usage Guide

This document is for agents that call `gowa-cli` directly.

## Defaults

- Prefer `--json` on every command.
- Run `gowa-cli sync --scope all --json` before workflows that need fresh unread or contact state.
- Treat SQLite as cache and lookup state, not upstream truth.
- Preserve upstream error messages from the JSON `error.details` field.

## Command Recipes

### Fresh unread report

```bash
gowa-cli sync --scope all --json
gowa-cli unread --json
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
