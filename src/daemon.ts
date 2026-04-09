import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import type { Config } from './config.js';
import type { Database } from './database.js';
import type { GowaClient } from './gowa-client.js';
import { syncCommand } from './commands/sync.js';
import { unreadCommand } from './commands/unread.js';

export class ReminderDaemon {
  private intervalId?: ReturnType<typeof setInterval>;

  constructor(
    private client: GowaClient,
    private db: Database,
    private config: Config
  ) {}

  async start(): Promise<void> {
    await this.tick();

    const intervalMs = this.config.sync.pollIntervalMinutes * 60 * 1000;
    this.intervalId = setInterval(() => {
      void this.tick();
    }, intervalMs);

    process.on('SIGINT', () => this.stop());
    process.on('SIGTERM', () => this.stop());
  }

  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }
    this.db.close();
    process.exit(0);
  }

  private async tick(): Promise<void> {
    await syncCommand(this.client, this.db, {
      scope: 'all',
      limit: this.config.sync.defaultMessageLimit
    });

    const unread = await unreadCommand(this.db);
    if (!this.config.notifications.enabled || unread.data.unread_count < this.config.notifications.unreadThreshold) {
      return;
    }

    mkdirSync(this.config.app.dataDir, { recursive: true });
    const notificationPath = join(this.config.app.dataDir, 'last-notification.json');
    writeFileSync(notificationPath, JSON.stringify(unread.data, null, 2) + '\n', 'utf-8');

    for (const line of unread.human || []) {
      console.log(line);
    }
  }
}
