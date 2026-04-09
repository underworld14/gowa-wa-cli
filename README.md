# 📱 wa-cli - Personal WhatsApp CLI Tool

A personal WhatsApp CLI tool for single-user use, built with Node.js and GOWA (Go WhatsApp Web MultiDevice) REST API.

## Features

- ✅ **Send & Read Messages** - Send messages and read chat history
- ✅ **Group Chat Summary** - Get summary of group conversations with sender stats
- ✅ **Unread Messages Summary** - View all unread messages across chats
- ✅ **Hourly Reminder** - Background daemon to check unread messages every hour
- ✅ **SQLite Storage** - Local database for message caching and offline access

## Prerequisites

1. **Node.js** 18+ and npm
2. **GOWA Server** running (Go WhatsApp Web MultiDevice)
   - See: https://github.com/aldinokemal/go-whatsapp-web-multidevice
   - Default: runs on http://localhost:3000

## Installation

```bash
# Clone or download the project
cd wa-cli

# Install dependencies
npm install

# Build the project
npm run build

# Optional: Link globally
npm link
```

## Configuration

### Environment Variables

```bash
export GOWA_URL="http://localhost:3000"           # GOWA server URL
export GOWA_USERNAME="admin"                       # Basic auth username (if enabled)
export GOWA_PASSWORD="secret"                      # Basic auth password (if enabled)
export WA_CLI_DATA_DIR="~/.wa-cli"                 # Data directory
export WA_CLI_CHECK_INTERVAL="60"                  # Reminder check interval (minutes)
export WA_CLI_NOTIFICATIONS="true"                 # Enable notifications
```

### Config File

Create `~/.wa-cli/config.json`:

```json
{
  "gowa": {
    "url": "http://localhost:3000",
    "basicAuth": {
      "username": "admin",
      "password": "secret"
    }
  },
  "app": {
    "dataDir": "~/.wa-cli",
    "checkIntervalMinutes": 60
  },
  "notifications": {
    "enabled": true,
    "unreadThreshold": 1
  }
}
```

## Usage

### Send Message

```bash
wa-cli send --to "628123456789" --message "Hello there!"
```

### Read Chat History

```bash
# Read last 50 messages (default)
wa-cli read --chat "628123456789"

# Read last 20 messages
wa-cli read --chat "628123456789" --limit 20
```

### Group Summary

```bash
# Get summary of a group chat
wa-cli summary --group "My Group Name"

# Get summary with custom limit
wa-cli summary --group "My Group Name" --limit 100
```

### Check Unread Messages

```bash
wa-cli unread
```

### Start Reminder Daemon

```bash
# Start background daemon to check unread messages every hour
wa-cli daemon

# The daemon will print notifications like:
# 🔔 You have 5 unread message(s) from 2 chat(s)
```

### View/Set Configuration

```bash
# View current config
wa-cli config

# Set a config value
wa-cli config --key gowa.url --value "http://localhost:3000"
```

### Help

```bash
wa-cli help
wa-cli --help
```

## Project Structure

```
wa-cli/
├── src/
│   ├── index.ts              # CLI entry point
│   ├── config.ts             # Configuration management
│   ├── database.ts           # SQLite operations
│   ├── gowa-client.ts        # GOWA API client
│   ├── utils.ts              # Utility functions
│   ├── daemon.ts             # Background reminder service
│   └── commands/
│       ├── send.ts           # Send message command
│       ├── read.ts           # Read chat command
│       ├── summary.ts        # Group summary command
│       ├── unread.ts         # Unread messages command
│       └── config.ts         # Config command
├── tests/                    # Test files
├── dist/                     # Compiled output
├── package.json
├── tsconfig.json
├── config.json.template
└── README.md
```

## Database Schema

The tool uses SQLite to store:

- **messages** - All received messages with metadata
- **chats** - Chat summaries with unread counts
- **config** - User preferences

Data is stored in `~/.wa-cli/wa-cli.db` by default.

## Development

```bash
# Run in development mode
npm run dev

# Run tests
npm test

# Type check
npm run typecheck
```

## GOWA API Integration

This CLI uses the following GOWA REST API endpoints:

- `GET /app/status` - Check connection status
- `POST /send/message` - Send text messages
- `GET /chat/history` - Get chat history
- `GET /group/list` - List all groups
- `GET /chat/list` - List all chats

## License

MIT
