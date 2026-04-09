import type { Database } from '../database.js';
import { formatTimestamp, truncate } from '../utils.js';

export async function unreadCommand(db: Database): Promise<void> {
  try {
    const unreadMessages = db.getUnreadMessages();
    const chatsWithUnread = db.getChatsWithUnread();

    if (unreadMessages.length === 0) {
      console.log('✅ No unread messages!');
      return;
    }

    // Group by chat
    const byChat = new Map<string, typeof unreadMessages>();
    
    for (const msg of unreadMessages) {
      if (!byChat.has(msg.chat_jid)) {
        byChat.set(msg.chat_jid, []);
      }
      byChat.get(msg.chat_jid)!.push(msg);
    }

    console.log(`📬 You have ${unreadMessages.length} unread message(s) from ${byChat.size} chat(s)\n`);
    console.log('═'.repeat(70));

    for (const [chatJid, messages] of byChat) {
      const chatInfo = chatsWithUnread.find(c => c.jid === chatJid);
      const chatName = chatInfo?.name || chatJid.split('@')[0];
      const isGroup = messages[0]?.is_group;
      
      console.log(`\n${isGroup ? '👥' : '👤'} ${chatName} (${messages.length} unread)`);
      console.log('─'.repeat(50));
      
      // Show latest 3 messages per chat
      const recentMessages = messages.slice(0, 3);
      
      for (const msg of recentMessages) {
        const time = formatTimestamp(msg.timestamp);
        const sender = msg.sender_name || msg.sender_jid.split('@')[0];
        const content = truncate(msg.message || '[Media]', 40);
        
        console.log(`  [${time}] ${sender}: ${content}`);
      }
      
      if (messages.length > 3) {
        console.log(`  ... and ${messages.length - 3} more`);
      }
    }

    console.log('\n' + '═'.repeat(70));
    console.log('\n💡 Use `wa-cli read --chat <number>` to view full conversation');

  } catch (error) {
    console.error('❌ Error checking unread messages:', error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
