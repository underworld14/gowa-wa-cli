# WhatsApp CLI Tool - Design Document

## Overview
Personal WhatsApp CLI tool using GOWA REST API, built with Bun/Node.js and SQLite.

## Architecture

### Core Components
1. **GowaClient** (`src/gowa-client.ts`) - REST API wrapper for GOWA
2. **Database** (`src/database.ts`) - SQLite layer for local storage
3. **CLI Commands** (`src/commands/`) - Individual command handlers
4. **Daemon** (`src/daemon.ts`) - Background hourly reminder service

### Database Schema

```sql
-- Messages table
CREATE TABLE messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  message_id TEXT UNIQUE NOT NULL,
  chat_jid TEXT NOT NULL,
  sender_jid TEXT NOT NULL,
  sender_name TEXT,
  message TEXT,
  timestamp INTEGER NOT NULL,
  is_group BOOLEAN DEFAULT FALSE,
  group_name TEXT,
  is_read BOOLEAN DEFAULT FALSE,
  media_type TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Chats table (for quick summary)
CREATE TABLE chats (
  jid TEXT PRIMARY KEY,
  name TEXT,
  is_group BOOLEAN DEFAULT FALSE,
  unread_count INTEGER DEFAULT 0,
  last_message TEXT,
  last_message_time INTEGER,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Config table
CREATE TABLE config (
  key TEXT PRIMARY KEY,
  value TEXT
);
```

### CLI Commands

| Command | Description | Example |
|---------|-------------|---------|
| `send` | Send message to number | `wa-cli send --to "62812xxx" --message "Hello"` |
| `read` | Read messages from chat | `wa-cli read --chat "62812xxx" --limit 20` |
| `summary` | Group chat summary | `wa-cli summary --group "Group Name" --limit 50` |
| `unread` | Show all unread messages | `wa-cli unread` |
| `daemon` | Start background reminder | `wa-cli daemon` |
| `config` | Set configuration | `wa-cli config --key gowa.url --value http://localhost:3000` |

### GOWA API Endpoints Used

- `GET /app/status` - Check connection
- `POST /send/message` - Send text message
- `GET /chat/history` - Get chat history
- `GET /group/list` - List groups
- `GET /group/participants` - Get group participants
- `GET /user/info` - Get user info
- `GET /chat/list` - List all chats

### WebSocket Events (for real-time updates)
- `message` - New message received
- `message.ack` - Message delivered/read receipts

## Project Structure

```
wa-cli/
├── package.json
├── tsconfig.json
├── config.json.template
├── README.md
├── src/
│   ├── index.ts              # CLI entry point
│   ├── config.ts             # Configuration management
│   ├── gowa-client.ts        # GOWA API client
│   ├── database.ts           # SQLite operations
│   ├── daemon.ts             # Background reminder service
│   └── commands/
│       ├── send.ts
│       ├── read.ts
│       ├── summary.ts
│       ├── unread.ts
│       └── config.ts
└── tests/
    ├── gowa-client.test.ts
    ├── database.test.ts
    └── commands.test.ts
```

## Implementation Tasks

1. **Setup** - package.json, tsconfig.json, dependencies
2. **Config Module** - Configuration management
3. **Database Module** - SQLite schema and operations
4. **GowaClient Module** - REST API wrapper with fetch
5. **Send Command** - Send messages
6. **Read Command** - Read chat history
7. **Summary Command** - Group chat summary
8. **Unread Command** - Unread messages list
9. **Daemon** - Background hourly reminder
10. **Integration** - Wire everything together
