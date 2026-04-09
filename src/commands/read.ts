import type { ChatMessage, GowaClient } from '../gowa-client.js';
import type { Database } from '../database.js';
import type { CommandResult } from '../output.js';
import { CliError } from '../output.js';
import { upsertSeenContact } from '../contact-store.js';
import { formatPhoneNumber, formatTimestamp, truncate } from '../utils.js';

export interface ReadCommandArgs {
  chat: string;
  limit?: number;
}

export async function readCommand(
  client: GowaClient,
  db: Database,
  args: ReadCommandArgs
): Promise<CommandResult<{ chat_jid: string; messages: ChatMessage[] }>> {
  if (!args.chat) {
    throw new CliError('MISSING_CHAT', '--chat is required');
  }

  const chatJid = formatPhoneNumber(args.chat);
  const limit = args.limit || 50;
  const response = await client.getChatMessages(chatJid, { limit });
  const messages = response.results?.data || [];

  upsertSeenContact(db, {
    jid: chatJid,
    phone: chatJid.replace(/@.+$/, ''),
    source: 'chat'
  });

  for (const message of messages) {
    db.saveMessage({
      message_id: message.id,
      chat_jid: chatJid,
      sender_jid: message.sender,
      sender_name: message.from_name,
      message: message.content,
      timestamp: message.timestamp,
      is_group: chatJid.endsWith('@g.us'),
      is_read: true,
      media_type: message.isMedia ? 'media' : undefined
    });

    upsertSeenContact(db, {
      jid: message.sender,
      phone: message.sender.replace(/@.+$/, ''),
      name: message.from_name,
      source: 'message'
    });
  }

  return {
    ok: true,
    command: 'read',
    data: {
      chat_jid: chatJid,
      messages
    },
    human: messages.length
      ? [
          `📖 ${messages.length} message(s) from ${chatJid}`,
          ...messages
            .slice()
            .reverse()
            .map((msg) => `[${formatTimestamp(msg.timestamp)}] ${msg.from_name || msg.sender}: ${truncate(msg.content || '[Media/Other]', 60)}`)
        ]
      : ['No messages found.']
  };
}
