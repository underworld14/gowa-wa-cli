# gowa-cli Design

## Overview

`gowa-cli` is a Bun-native CLI that wraps GOWA and keeps a durable SQLite cache for agent and human workflows.

The implementation uses polling and explicit sync, not WebSocket ingestion. GOWA is the live source of truth; SQLite is the local cache and lookup layer.

## Architecture

Core modules:

1. `src/gowa-client.ts`
   Current GOWA HTTP client for chats, messages, groups, contacts, user lookup, and send message.
2. `src/database.ts`
   SQLite layer built on `bun:sqlite`.
3. `src/commands/*`
   Command handlers that return human or JSON-ready results.
4. `src/daemon.ts`
   Polling loop that runs sync first, then unread reporting.
5. `src/contact-store.ts`
   Shared contact upsert/enrichment helpers.

## Data Model

### `messages`

- stores fetched message history
- `is_read` is local cache state derived from sync, not a remote read receipt

### `chats`

- stores chat metadata and unread counts from upstream sync

### `contacts`

- stores any contact explicitly synced, saved, fetched, or seen in messages/chats/groups
- `custom_name` is manual local naming
- `push_name` / `verified_name` come from GOWA data
- effective display name is `custom_name ?? verified_name ?? push_name ?? phone ?? jid`

### `sync_state`

- stores lightweight sync checkpoints such as last contacts/messages sync timestamps

## CLI Surface

Primary commands:

- `send`
- `read`
- `summary`
- `unread`
- `sync`
- `daemon`
- `config`
- `contacts list`
- `contacts sync`
- `contacts save`
- `contacts get`

## Contact Persistence Rules

- `contacts sync` imports all contacts reachable from `GET /user/my/contacts`
- `contacts save` persists a local contact and can enrich via `user/check` and `user/info`
- `contacts get` resolves local first, then upstream if needed, then persists locally
- any sender or peer seen during `read`, `summary`, or message sync is auto-upserted into SQLite
- manual names always win over synced names

## Sync Model

- `sync --scope contacts` refreshes local contacts from GOWA
- `sync --scope messages` refreshes chats and recent messages
- `sync --scope all` performs both
- `daemon` calls sync before unread reporting
- `read` and `summary` do not mark chats as read

## Agent Contract

- human output remains default
- `--json` returns a stable envelope for automation
- agent workflows should run `sync` before relying on unread/contact freshness

## GOWA API Surface

- `GET /app/status`
- `POST /send/message`
- `GET /chats`
- `GET /chat/{chatId}/messages`
- `GET /user/my/groups`
- `GET /group/info`
- `GET /user/my/contacts`
- `GET /user/check`
- `GET /user/info`
