import type { Database } from '../database.js';
import type { ChatInfo, ChatMessage, ContactInfo, GowaClient } from '../gowa-client.js';
import type { CommandResult } from '../output.js';
import { upsertContactFromList, upsertSeenContact } from '../contact-store.js';
import { formatPhoneNumber, isGroupJid } from '../utils.js';

export interface SyncCommandArgs {
  scope?: 'messages' | 'contacts' | 'all';
  chat?: string;
  limit?: number;
  json?: boolean;
}

function toEpoch(value: number | string | undefined): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value === 'number') {
    return value;
  }
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? undefined : Math.floor(parsed / 1000);
}

function persistMessages(
  db: Database,
  chat: ChatInfo,
  messages: ChatMessage[]
): { unreadMessages: number } {
  const unreadTarget = Number(chat.unread_count || 0);
  db.markChatAsRead(chat.jid);

  let remainingUnread = unreadTarget;
  for (const message of messages) {
    const isUnread = !message.fromMe && remainingUnread > 0;
    if (isUnread) {
      remainingUnread -= 1;
    }

    db.saveMessage({
      message_id: message.id,
      chat_jid: chat.jid,
      sender_jid: message.sender,
      sender_name: message.from_name,
      message: message.content,
      timestamp: message.timestamp,
      is_group: chat.is_group,
      group_name: chat.is_group ? chat.name : undefined,
      is_read: !isUnread,
      media_type: message.isMedia ? 'media' : undefined
    });

    upsertSeenContact(db, {
      jid: message.sender,
      phone: message.sender.replace(/@.+$/, ''),
      name: message.from_name,
      source: chat.is_group ? 'group' : 'message'
    });
  }

  return {
    unreadMessages: unreadTarget
  };
}

export async function syncCommand(
  client: Pick<GowaClient, 'listChats' | 'getChatMessages' | 'listContacts'>,
  db: Database,
  args: SyncCommandArgs
): Promise<CommandResult<{
  chats_synced: number;
  messages_synced: number;
  contacts_synced: number;
  chats_skipped: number;
  errors: Array<{ chat_jid: string; error: string }>;
}>> {
  const scope = args.scope || 'all';
  const messageLimit = args.limit || 50;
  let chatsSynced = 0;
  let messagesSynced = 0;
  let contactsSynced = 0;
  let chatsSkipped = 0;
  const errors: Array<{ chat_jid: string; error: string }> = [];

  if (scope === 'contacts' || scope === 'all') {
    const contacts = await client.listContacts();
    for (const contact of contacts as ContactInfo[]) {
      upsertContactFromList(db, contact);
      contactsSynced += 1;
    }
    db.setSyncState('contacts:last_sync_at', new Date().toISOString());
  }

  if (scope === 'messages' || scope === 'all') {
    const chats = args.chat
      ? [{
          jid: formatPhoneNumber(args.chat),
          unread_count: 0,
          is_group: isGroupJid(formatPhoneNumber(args.chat))
        }]
      : await client.listChats({ limit: 100, offset: 0 });

    for (const chat of chats as ChatInfo[]) {
      db.upsertChat({
        jid: chat.jid,
        name: chat.name,
        is_group: chat.is_group,
        unread_count: Number(chat.unread_count || 0),
        last_message: chat.last_message,
        last_message_time: toEpoch(chat.last_message_time)
      });

      if (!chat.is_group) {
        upsertSeenContact(db, {
          jid: chat.jid,
          phone: chat.jid.replace(/@.+$/, ''),
          name: chat.name,
          source: 'chat'
        });
      }

      try {
        const response = await client.getChatMessages(chat.jid, { limit: messageLimit });
        const messages = response.results?.data || [];
        persistMessages(db, chat, messages);

        chatsSynced += 1;
        messagesSynced += messages.length;
      } catch (error) {
        chatsSkipped += 1;
        errors.push({
          chat_jid: chat.jid,
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }

    db.setSyncState('messages:last_sync_at', new Date().toISOString());
  }

  return {
    ok: true,
    command: 'sync',
    data: {
      chats_synced: chatsSynced,
      messages_synced: messagesSynced,
      contacts_synced: contactsSynced,
      chats_skipped: chatsSkipped,
      errors
    },
    human: [
      `Synced ${chatsSynced} chat(s)`,
      `Synced ${messagesSynced} message(s)`,
      `Synced ${contactsSynced} contact(s)`,
      ...(chatsSkipped ? [`Skipped ${chatsSkipped} chat(s)`] : [])
    ]
  };
}
