import type { GowaClient } from './gowa-client.js';
import type { Database } from './database.js';
import type { Config } from './config.js';

export class ReminderDaemon {
  private client: GowaClient;
  private db: Database;
  private config: Config;
  private intervalId?: ReturnType<typeof setInterval>;

  constructor(client: GowaClient, db: Database, config: Config) {
    this.client = client;
    this.db = db;
    this.config = config;
  }

  async start(): Promise<void> {
    console.log('🔔 Starting WhatsApp reminder daemon...');
    console.log(`   Check interval: ${this.config.app.checkIntervalMinutes} minutes`);
    console.log('   Press Ctrl+C to stop\n');

    // Do an initial check
    await this.checkUnread();

    // Set up interval
    const intervalMs = this.config.app.checkIntervalMinutes * 60 * 1000;
    this.intervalId = setInterval(() => this.checkUnread(), intervalMs);

    // Keep the process alive
    process.on('SIGINT', () => this.stop());
    process.on('SIGTERM', () => this.stop());
  }

  stop(): void {
    console.log('\n👋 Stopping daemon...');
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }
    this.db.close();
    process.exit(0);
  }

  private async checkUnread(): Promise<void> {
    const timestamp = new Date().toLocaleString();
    console.log(`[${timestamp}] Checking for unread messages...`);

    try {
      // Check connection
      const status = await this.client.checkStatus();
      if (!status.results?.is_connected) {
        console.log('  ⚠️  Not connected to WhatsApp');
        return;
      }

      // Get unread count from database
      const unreadCount = this.db.getUnreadCount();
      const chatsWithUnread = this.db.getChatsWithUnread();

      if (unreadCount > 0 && unreadCount >= this.config.notifications.unreadThreshold) {
        const notification = {
          type: 'unread_reminder',
          message: `You have ${unreadCount} unread message(s) from ${chatsWithUnread.length} chat(s)`,
          unread_count: unreadCount,
          chat_count: chatsWithUnread.length,
          chats: chatsWithUnread.map(c => ({
            name: c.name || c.jid.split('@')[0],
            unread: c.unread_count
          })),
          timestamp: Date.now()
        };

        // Print notification
        console.log('\n' + '═'.repeat(60));
        console.log('🔔 NOTIFICATION');
        console.log('═'.repeat(60));
        console.log(notification.message);
        console.log('\nChats with unread messages:');
        for (const chat of notification.chats) {
          console.log(`  • ${chat.name}: ${chat.unread} unread`);
        }
        console.log('═'.repeat(60) + '\n');

        // Also write to a notification file for external tools
        const fs = await import('fs');
        const path = await import('path');
        const notifPath = path.join(this.config.app.dataDir, 'last-notification.json');
        
        // Ensure directory exists
        if (!fs.existsSync(this.config.app.dataDir)) {
          fs.mkdirSync(this.config.app.dataDir, { recursive: true });
        }
        
        fs.writeFileSync(notifPath, JSON.stringify(notification, null, 2));
      } else {
        console.log(`  ✅ No new unread messages`);
      }

    } catch (error) {
      console.error('  ❌ Error checking messages:', error instanceof Error ? error.message : String(error));
    }
  }
}
