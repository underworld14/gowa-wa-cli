#!/usr/bin/env node

import { loadConfig } from './config.js';
import { GowaClient } from './gowa-client.js';
import { Database } from './database.js';
import { ReminderDaemon } from './daemon.js';
import { parseArgs } from './utils.js';

// Commands
import { sendCommand } from './commands/send.js';
import { readCommand } from './commands/read.js';
import { summaryCommand } from './commands/summary.js';
import { unreadCommand } from './commands/unread.js';
import { configCommand } from './commands/config.js';

import { mkdirSync, existsSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';

const VERSION = '1.0.0';

function getDataDir(configPath: string): string {
  const dataDir = configPath.replace(/^~/, homedir());
  if (!existsSync(dataDir)) {
    mkdirSync(dataDir, { recursive: true });
  }
  return dataDir;
}

function showHelp(): void {
  console.log(`
📱 wa-cli v${VERSION} - Personal WhatsApp CLI Tool

USAGE:
  wa-cli <command> [options]

COMMANDS:
  send      Send a message
            wa-cli send --to "62812xxxx" --message "Hello"

  read      Read messages from a chat
            wa-cli read --chat "62812xxxx" [--limit 20]

  summary   Get group chat summary
            wa-cli summary --group "Group Name" [--limit 50]

  unread    Show all unread messages
            wa-cli unread

  daemon    Start background reminder service
            wa-cli daemon

  config    View or set configuration
            wa-cli config [--list]
            wa-cli config --key <key> --value <value>

  help      Show this help message

OPTIONS:
  --config  Path to config file (default: ~/.wa-cli/config.json)

ENVIRONMENT VARIABLES:
  GOWA_URL              GOWA server URL
  GOWA_USERNAME         Basic auth username
  GOWA_PASSWORD         Basic auth password
  WA_CLI_DATA_DIR       Data directory path
  WA_CLI_CHECK_INTERVAL Reminder check interval (minutes)
`);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  
  // Get command - first non-flag argument
  const positionalArgs = args._ as string[];
  const command = positionalArgs[0];
  
  // Handle version (check before help)
  if (args.version || args.v) {
    console.log(`wa-cli v${VERSION}`);
    return;
  }

  // Handle help
  if (!command || command === 'help' || args.help || args.h) {
    showHelp();
    return;
  }

  // Load configuration
  const configPath = args.config as string || undefined;
  const config = loadConfig(configPath);
  const dataDir = getDataDir(config.app.dataDir);
  
  // Initialize database
  const db = new Database(join(dataDir, 'wa-cli.db'));
  db.init();

  // Initialize GOWA client
  const client = new GowaClient(
    config.gowa.url,
    config.gowa.basicAuth?.username,
    config.gowa.basicAuth?.password
  );

  try {
    switch (command) {
      case 'send':
        await sendCommand(client, {
          to: String(args.to || ''),
          message: String(args.message || ''),
          reply_to: args.reply_to as string
        });
        break;

      case 'read':
        await readCommand(client, db, {
          chat: String(args.chat || ''),
          limit: args.limit ? parseInt(String(args.limit), 10) : undefined
        });
        break;

      case 'summary':
        await summaryCommand(client, db, {
          group: String(args.group || ''),
          limit: args.limit ? parseInt(String(args.limit), 10) : undefined
        });
        break;

      case 'unread':
        await unreadCommand(db);
        break;

      case 'daemon':
        const daemon = new ReminderDaemon(client, db, config);
        await daemon.start();
        break;

      case 'config':
        await configCommand(db, config, {
          key: args.key as string,
          value: args.value as string,
          list: !!(args.list || args.l)
        });
        break;

      default:
        console.error(`❌ Unknown command: ${command}`);
        console.log('\nRun `wa-cli help` for usage information');
        process.exit(1);
    }
  } catch (error) {
    console.error('❌ Unexpected error:', error instanceof Error ? error.message : String(error));
    process.exit(1);
  } finally {
    // Close database unless daemon is running
    if (command !== 'daemon') {
      db.close();
    }
  }
}

// Run main
main();
