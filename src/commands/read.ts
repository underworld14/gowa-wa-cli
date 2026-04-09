import type { GowaClient } from '../gowa-client.js';
import type { Database } from '../database.js';
import { formatTimestamp, truncate, formatPhoneNumber } from '../utils.js';

export interface ReadCommandArgs {
  chat: string;
  limit?: number;
}

export async function readCommand(
  client: GowaClient, 
  db: Database, 
  args: ReadCommandArgs
): Promise<void> {
  if (!args.chat) {
    console.error('❌ Error: --chat is required');
    console.log('Usage: wa-cli read --chat "62812xxxx" [--limit 20]');
    process.exit(1);
  }

  const chatJid = formatPhoneNumber(args.chat);
  const limit = parseInt(String(args.limit || '50'), 10);

  try {
    console.log(`📖 Reading messages from ${args.chat}...\n`);

    // Fetch from GOWA API
    const response = await client.getChatHistory(chatJid, limit);

    if (!response.results?.data || response.results.data.length === 0) {
      console.log('No messages found.');
      return;
    }

    const messages = response.results.data;
    
    // Display messages (newest first, so reverse for display)
    const sortedMessages = [...messages].reverse();
    
    console.log(`Found ${messages.length} message(s):\n`);
    console.log('─'.repeat(60));

    for (const msg of sortedMessages) {
      const time = formatTimestamp(msg.timestamp);
      const sender = msg.pushname || msg.from.split('@')[0];
      const content = truncate(msg.message || '[Media/Other]', 50);
      
      console.log(`\n[${time}] ${sender}:`);
      console.log(`  ${content}`);
    }

    console.log('\n' + '─'.repeat(60));

    // Save messages to local database
    for (const msg of messages) {
      db.saveMessage({
        message_id: msg.message_id,
        chat_jid: chatJid,
        sender_jid: msg.from,
        sender_name: msg.pushname,
        message: msg.message,
        timestamp: msg.timestamp,
        is_group: false,
        is_read: true
      });
    }

    // Mark as read
    db.markChatAsRead(chatJid);

  } catch (error) {
    console.error('❌ Error reading messages:', error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
