#!/usr/bin/env bun

import { existsSync, mkdirSync } from "fs";
import { join } from "path";
import { loadConfig, getDefaultConfigPath } from "./config.js";
import { GowaClient } from "./gowa-client.js";
import { Database } from "./database.js";
import { ReminderDaemon } from "./daemon.js";
import { parseArgs } from "./utils.js";
import { renderError, renderResult } from "./output.js";
import { sendCommand } from "./commands/send.js";
import { readCommand } from "./commands/read.js";
import { summaryCommand } from "./commands/summary.js";
import { unreadCommand } from "./commands/unread.js";
import { configCommand } from "./commands/config.js";
import {
  authInitCommand,
  authLoginCommand,
  authLogoutCommand,
  authPairCommand,
  authStatusCommand,
} from "./commands/auth.js";
import {
  contactsGetCommand,
  contactsListCommand,
  contactsSaveCommand,
  contactsSyncCommand,
} from "./commands/contacts.js";
import {
  serverDownCommand,
  serverInitCommand,
  serverLogsCommand,
  serverPsCommand,
  serverStatusCommand,
  serverUpCommand,
} from "./commands/server.js";
import { syncCommand } from "./commands/sync.js";

const VERSION = "1.0.0";

function getDataDir(dataDir: string): string {
  if (!existsSync(dataDir)) {
    mkdirSync(dataDir, { recursive: true });
  }
  return dataDir;
}

function showHelp(): void {
  console.log(`
📱 gowa-cli v${VERSION}

USAGE:
  gowa-cli <command> [options]

COMMANDS:
  send
  read
  summary
  unread
  sync
  server init
  server up
  server down
  server status
  server logs
  server ps
  auth init
  auth login
  auth pair
  auth status
  auth logout
  daemon
  config
  contacts list
  contacts sync
  contacts save
  contacts get

OPTIONS:
  --config <path>   Config path (default: ${getDefaultConfigPath()})
  --json            Emit machine-readable JSON output
  --limit <n>       Limit fetched records

ENV:
  GOWA_URL
  GOWA_USERNAME
  GOWA_PASSWORD
  GOWA_DEVICE_ID
  WA_CLI_DATA_DIR
  WA_CLI_CHECK_INTERVAL
  WA_CLI_SYNC_INTERVAL
  WA_CLI_OUTPUT_JSON
`);
}

export async function main(argv = process.argv.slice(2)): Promise<void> {
  const args = parseArgs(argv);
  const positionalArgs = (args._ as string[]) || [];
  const [command = "", subcommand = ""] = positionalArgs;
  const commandKey = [command, subcommand].filter(Boolean).join(" ");

  if (args.version || args.v) {
    console.log(`gowa-cli v${VERSION}`);
    return;
  }

  if (!command || command === "help" || args.help || args.h) {
    showHelp();
    return;
  }

  const configPath = String(args.config || getDefaultConfigPath());
  const config = loadConfig({ configPath });
  const jsonOutput = Boolean(args.json) || config.output.defaultJson;
  const dataDir = getDataDir(config.app.dataDir);
  const db = new Database(join(dataDir, "gowa-cli.db"));
  db.init();

  const client = new GowaClient(
    config.gowa.url,
    config.gowa.basicAuth?.username,
    config.gowa.basicAuth?.password,
    config.gowa.deviceId,
  );

  try {
    let result;

    switch (commandKey) {
      case "send":
        result = await sendCommand(client, {
          to: String(args.to || ""),
          message: String(args.message || ""),
          reply_to: args.reply_to as string | undefined,
        });
        break;

      case "read":
        result = await readCommand(client, db, {
          chat: String(args.chat || ""),
          limit: args.limit ? parseInt(String(args.limit), 10) : undefined,
        });
        break;

      case "summary":
        result = await summaryCommand(client, db, {
          group: String(args.group || ""),
          limit: args.limit ? parseInt(String(args.limit), 10) : undefined,
        });
        break;

      case "unread":
        result = await unreadCommand(db);
        break;

      case "sync":
        result = await syncCommand(client, db, {
          scope:
            (args.scope as "messages" | "contacts" | "all" | undefined) ||
            "all",
          chat: args.chat as string | undefined,
          limit: args.limit
            ? parseInt(String(args.limit), 10)
            : config.sync.defaultMessageLimit,
        });
        break;

      case "server init":
        result = await serverInitCommand(config, {
          force: Boolean(args.force),
        });
        break;

      case "server up":
        result = await serverUpCommand(config, {
          json: jsonOutput,
        });
        break;

      case "server down":
        result = await serverDownCommand(config, {
          json: jsonOutput,
        });
        break;

      case "server status":
        result = await serverStatusCommand(config, {
          json: jsonOutput,
        });
        break;

      case "server logs":
        result = await serverLogsCommand(config, {
          follow: Boolean(args.follow),
          tail: args.tail ? parseInt(String(args.tail), 10) : undefined,
          json: jsonOutput,
        });
        break;

      case "server ps":
        result = await serverPsCommand(config, {
          json: jsonOutput,
        });
        break;

      case "auth init":
        result = await authInitCommand(client, config, {
          configPath,
          deviceId: args.device_id as string | undefined,
        });
        break;

      case "auth login":
        result = await authLoginCommand(client, config, {
          deviceId: args.device_id as string | undefined,
          save: args.save as string | undefined,
          format: (args.format as "png" | "jpg" | undefined),
          terminal: args.terminal === undefined ? undefined : Boolean(args.terminal),
        });
        break;

      case "auth pair":
        result = await authPairCommand(client, config, {
          deviceId: args.device_id as string | undefined,
          phone: String(args.phone || ""),
        });
        break;

      case "auth status":
        result = await authStatusCommand(client, config, {
          deviceId: args.device_id as string | undefined,
        });
        break;

      case "auth logout":
        result = await authLogoutCommand(client, config, {
          deviceId: args.device_id as string | undefined,
        });
        break;

      case "daemon": {
        const daemon = new ReminderDaemon(client, db, config);
        await daemon.start();
        return;
      }

      case "config":
        result = await configCommand(config, {
          key: args.key as string | undefined,
          value: args.value as string | undefined,
          list: Boolean(args.list || args.l),
          configPath,
        });
        break;

      case "contacts list":
        result = await contactsListCommand(db, {
          query: args.query as string | undefined,
          limit: args.limit ? parseInt(String(args.limit), 10) : undefined,
          json: jsonOutput,
        });
        break;

      case "contacts sync":
        result = await contactsSyncCommand(client, db);
        break;

      case "contacts save":
        result = await contactsSaveCommand(client, db, {
          phone: String(args.phone || ""),
          name: String(args.name || ""),
          enrich: Boolean(args.enrich),
          json: jsonOutput,
        });
        break;

      case "contacts get":
        result = await contactsGetCommand(client, db, {
          phone: String(args.phone || ""),
          json: jsonOutput,
        });
        break;

      default:
        throw new Error(`Unknown command: ${commandKey}`);
    }

    renderResult(result, jsonOutput);
  } catch (error) {
    renderError(commandKey || command, error, jsonOutput);
    process.exit(1);
  } finally {
    if (commandKey !== "daemon") {
      db.close();
    }
  }
}

void main();
