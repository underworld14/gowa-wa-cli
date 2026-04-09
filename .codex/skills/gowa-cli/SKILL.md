---
name: gowa-cli
description: Use this repo's gowa-cli safely from Codex/OMX agents for auth, message, unread, sync, and contact workflows.
---

# gowa-cli Agent Skill

Use this skill when an agent needs to operate WhatsApp data through this repository's CLI.

## Rules

- Prefer `--json` for all automated calls.
- If the local bundled GOWA server is needed, run `gowa-cli server init` once, then `gowa-cli server up`.
- Run `gowa-cli sync --scope all --json` before tasks that depend on fresh unread or contact state.
- Do not parse the human-readable output if a JSON mode exists.
- Treat SQLite as cache and lookup state, not upstream truth.
- Manual contact names saved with `contacts save` override synced names.
- For multi-device GOWA setups, require `gowa.deviceId` or `GOWA_DEVICE_ID`.
- For QR login handoff, save a QR image and forward the saved file path rather than relying on terminal output alone.
- Prefer saving GOWA basic auth into config rather than injecting env vars on every invocation.

## Command Patterns

### Sync first

```bash
gowa-cli sync --scope all --json
```

### Local server bootstrap

```bash
gowa-cli server init --json
gowa-cli server up --json
gowa-cli server status --json
```

### Persist basic auth in config

```bash
gowa-cli config --key gowa.basicAuth.username --value "admin" --json
gowa-cli config --key gowa.basicAuth.password --value "admin" --json
```

### Primary-device auth bootstrap

```bash
gowa-cli auth init --device-id "my-device-id" --json
```

### QR login for agent forwarding

```bash
gowa-cli auth login --save "$HOME/.gowa-cli/auth/login.png" --json
```

### Pairing-code login

```bash
gowa-cli auth pair --phone "628123456789" --json
```

### Unread report

```bash
gowa-cli unread --json
```

### Contact search

```bash
gowa-cli contacts list --query "alice" --json
```

### Contact save with enrichment

```bash
gowa-cli contacts save --phone "628123456789" --name "Alice" --enrich --json
```

### Contact lookup and cache

```bash
gowa-cli contacts get --phone "628123456789" --json
```

### Chat read

```bash
gowa-cli read --chat "628123456789" --limit 20 --json
```

### Group summary

```bash
gowa-cli summary --group "Ops Team" --limit 50 --json
```

### Message send

```bash
gowa-cli send --to "628123456789" --message "Hello" --json
```

## Operational Notes

- `read` and `summary` do not mark chats as read.
- contacts are auto-upserted whenever they are synced or seen during reads, summaries, or message sync.
- `sync --scope contacts` only refreshes contacts.
- `sync --scope messages` refreshes chats/messages and may discover more contacts.
- `daemon` performs sync before unread reporting.
- `auth login` saves a QR file by default and may include `terminal_qr` when QR decode/render succeeds from the fetched image.
- `server init` writes real runtime files under `~/.gowa-cli/runtime/`.
- `server init` pins the bundled GOWA image tag for more stable local bootstraps.
- `server up/down/status/logs/ps` shell out to `docker compose`; Docker must exist on the host.

## Error Handling

- Keep the `error.code`, `error.message`, and `error.details` from JSON failures.
- If freshness matters and a command uses cached data, rerun `sync` before retrying.
