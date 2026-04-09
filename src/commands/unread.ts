import type { Database } from '../database.js';
import type { CommandResult } from '../output.js';
import { formatTimestamp, truncate } from '../utils.js';

export async function unreadCommand(
  db: Database
): Promise<CommandResult<{ unread_count: number; chat_count: number; chats: unknown[]; messages: unknown[] }>> {
  const unreadMessages = db.getUnreadMessages();
  const chatsWithUnread = db.getChatsWithUnread();

  const grouped = new Map<string, typeof unreadMessages>();
  for (const message of unreadMessages) {
    if (!grouped.has(message.chat_jid)) {
      grouped.set(message.chat_jid, []);
    }
    grouped.get(message.chat_jid)!.push(message);
  }

  return {
    ok: true,
    command: 'unread',
    data: {
      unread_count: unreadMessages.length,
      chat_count: chatsWithUnread.length,
      chats: chatsWithUnread,
      messages: unreadMessages
    },
    human: unreadMessages.length
      ? [
          `📬 ${unreadMessages.length} unread message(s) across ${chatsWithUnread.length} chat(s)`,
          ...Array.from(grouped.entries()).flatMap(([chatJid, messages]) => {
            const chat = chatsWithUnread.find((entry) => entry.jid === chatJid);
            return [
              `${chat?.name || chatJid} (${chat?.unread_count || messages.length} unread)`,
              ...messages
                .slice(0, 3)
                .map((message) => `  [${formatTimestamp(message.timestamp)}] ${message.sender_name || message.sender_jid}: ${truncate(message.message || '[Media]', 50)}`)
            ];
          })
        ]
      : ['✅ No unread messages.']
  };
}
