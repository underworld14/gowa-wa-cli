import { Database as SQLiteDatabase } from 'bun:sqlite';

export interface Message {
  id?: number;
  message_id: string;
  chat_jid: string;
  sender_jid: string;
  sender_name?: string;
  message?: string;
  timestamp: number;
  is_group?: boolean;
  group_name?: string;
  is_read?: boolean;
  media_type?: string;
  created_at?: string;
}

export interface Chat {
  jid: string;
  name?: string;
  is_group?: boolean;
  unread_count: number;
  last_message?: string;
  last_message_time?: number;
  updated_at?: string;
}

export interface Contact {
  jid: string;
  phone?: string;
  custom_name?: string;
  push_name?: string;
  verified_name?: string;
  status?: string;
  source?: string;
  is_whatsapp_user?: boolean;
  display_name?: string;
  last_seen_at?: string;
  last_synced_at?: string;
  created_at?: string;
  updated_at?: string;
}

type MessageRow = Omit<Message, 'is_group' | 'is_read'> & { is_group: number; is_read: number };
type ChatRow = Omit<Chat, 'is_group'> & { is_group: number };
type ContactRow = Omit<Contact, 'is_whatsapp_user'> & { is_whatsapp_user: number };

function asBoolean(value: unknown): boolean {
  return value === 1 || value === true;
}

function asMessage(row: MessageRow): Message {
  return {
    ...(row as Omit<MessageRow, 'is_group' | 'is_read'>),
    is_group: asBoolean(row.is_group),
    is_read: asBoolean(row.is_read)
  };
}

function asChat(row: ChatRow): Chat {
  return {
    ...(row as Omit<ChatRow, 'is_group'>),
    is_group: asBoolean(row.is_group)
  };
}

function asContact(row: ContactRow): Contact {
  return {
    ...(row as Omit<ContactRow, 'is_whatsapp_user'>),
    is_whatsapp_user: asBoolean(row.is_whatsapp_user)
  };
}

export class Database {
  private db: SQLiteDatabase;

  constructor(dbPath: string) {
    this.db = new SQLiteDatabase(dbPath);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 5000;
      PRAGMA synchronous = NORMAL;
    `);
  }

  init(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        message_id TEXT UNIQUE NOT NULL,
        chat_jid TEXT NOT NULL,
        sender_jid TEXT NOT NULL,
        sender_name TEXT,
        message TEXT,
        timestamp INTEGER NOT NULL,
        is_group INTEGER DEFAULT 0,
        group_name TEXT,
        is_read INTEGER DEFAULT 0,
        media_type TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_messages_chat_jid ON messages(chat_jid);
      CREATE INDEX IF NOT EXISTS idx_messages_timestamp ON messages(timestamp DESC);

      CREATE TABLE IF NOT EXISTS chats (
        jid TEXT PRIMARY KEY,
        name TEXT,
        is_group INTEGER DEFAULT 0,
        unread_count INTEGER DEFAULT 0,
        last_message TEXT,
        last_message_time INTEGER,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS config (
        key TEXT PRIMARY KEY,
        value TEXT
      );

      CREATE TABLE IF NOT EXISTS contacts (
        jid TEXT PRIMARY KEY,
        phone TEXT,
        custom_name TEXT,
        push_name TEXT,
        verified_name TEXT,
        status TEXT,
        source TEXT,
        is_whatsapp_user INTEGER DEFAULT 0,
        last_seen_at DATETIME,
        last_synced_at DATETIME,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_contacts_phone ON contacts(phone);
      CREATE INDEX IF NOT EXISTS idx_contacts_names ON contacts(custom_name, push_name, verified_name);

      CREATE TABLE IF NOT EXISTS sync_state (
        key TEXT PRIMARY KEY,
        value TEXT,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);
  }

  saveMessage(message: Omit<Message, 'id' | 'created_at'>): number {
    const result = this.db
      .query(
        `
          INSERT INTO messages
          (message_id, chat_jid, sender_jid, sender_name, message, timestamp, is_group, group_name, is_read, media_type)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(message_id) DO UPDATE SET
            chat_jid = excluded.chat_jid,
            sender_jid = excluded.sender_jid,
            sender_name = COALESCE(excluded.sender_name, messages.sender_name),
            message = COALESCE(excluded.message, messages.message),
            timestamp = excluded.timestamp,
            is_group = excluded.is_group,
            group_name = COALESCE(excluded.group_name, messages.group_name),
            is_read = excluded.is_read,
            media_type = COALESCE(excluded.media_type, messages.media_type)
        `
      )
      .run(
        message.message_id,
        message.chat_jid,
        message.sender_jid,
        message.sender_name || null,
        message.message || null,
        message.timestamp,
        message.is_group ? 1 : 0,
        message.group_name || null,
        message.is_read ? 1 : 0,
        message.media_type || null
      );

    return Number(result.lastInsertRowid || 0);
  }

  getMessagesByChat(chatJid: string, limit: number = 50): Message[] {
    return this.db
      .query<MessageRow>(
        `
          SELECT *
          FROM messages
          WHERE chat_jid = ?
          ORDER BY timestamp DESC
          LIMIT ?
        `
      )
      .all(chatJid, limit)
      .map(asMessage);
  }

  getUnreadMessages(): Message[] {
    return this.db
      .query<MessageRow>(
        `
          SELECT *
          FROM messages
          WHERE is_read = 0
          ORDER BY timestamp DESC
        `
      )
      .all()
      .map(asMessage);
  }

  getUnreadCount(): number {
    const result = this.db
      .query<{ count: number }>('SELECT COUNT(*) as count FROM messages WHERE is_read = 0')
      .get();
    return result?.count ?? 0;
  }

  markChatAsRead(chatJid: string): void {
    this.db.query('UPDATE messages SET is_read = 1 WHERE chat_jid = ?').run(chatJid);
    this.db.query('UPDATE chats SET unread_count = 0, updated_at = CURRENT_TIMESTAMP WHERE jid = ?').run(chatJid);
  }

  upsertChat(chat: Omit<Chat, 'updated_at'>): void {
    this.db
      .query(
        `
          INSERT INTO chats (jid, name, is_group, unread_count, last_message, last_message_time)
          VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(jid) DO UPDATE SET
            name = COALESCE(excluded.name, chats.name),
            is_group = excluded.is_group,
            unread_count = excluded.unread_count,
            last_message = COALESCE(excluded.last_message, chats.last_message),
            last_message_time = COALESCE(excluded.last_message_time, chats.last_message_time),
            updated_at = CURRENT_TIMESTAMP
        `
      )
      .run(
        chat.jid,
        chat.name || null,
        chat.is_group ? 1 : 0,
        chat.unread_count,
        chat.last_message || null,
        chat.last_message_time || null
      );
  }

  incrementUnreadCount(chatJid: string): void {
    this.db
      .query(
        `
          UPDATE chats
          SET unread_count = unread_count + 1, updated_at = CURRENT_TIMESTAMP
          WHERE jid = ?
        `
      )
      .run(chatJid);
  }

  getChatsWithUnread(): Chat[] {
    return this.db
      .query<ChatRow>(
        `
          SELECT *
          FROM chats
          WHERE unread_count > 0
          ORDER BY last_message_time DESC
        `
      )
      .all()
      .map(asChat);
  }

  getAllChats(): Chat[] {
    return this.db
      .query<ChatRow>('SELECT * FROM chats ORDER BY last_message_time DESC')
      .all()
      .map(asChat);
  }

  setConfig(key: string, value: string): void {
    this.db
      .query(
        `
          INSERT INTO config (key, value)
          VALUES (?, ?)
          ON CONFLICT(key) DO UPDATE SET value = excluded.value
        `
      )
      .run(key, value);
  }

  getConfig(key: string): string | null {
    const result = this.db
      .query<{ value: string }>('SELECT value FROM config WHERE key = ?')
      .get(key);
    return result?.value ?? null;
  }

  upsertContact(contact: Omit<Contact, 'display_name' | 'created_at' | 'updated_at'>): void {
    this.db
      .query(
        `
          INSERT INTO contacts
          (jid, phone, custom_name, push_name, verified_name, status, source, is_whatsapp_user, last_seen_at, last_synced_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(jid) DO UPDATE SET
            phone = COALESCE(excluded.phone, contacts.phone),
            custom_name = COALESCE(excluded.custom_name, contacts.custom_name),
            push_name = COALESCE(excluded.push_name, contacts.push_name),
            verified_name = COALESCE(excluded.verified_name, contacts.verified_name),
            status = COALESCE(excluded.status, contacts.status),
            source = COALESCE(excluded.source, contacts.source),
            is_whatsapp_user = COALESCE(excluded.is_whatsapp_user, contacts.is_whatsapp_user),
            last_seen_at = COALESCE(excluded.last_seen_at, contacts.last_seen_at),
            last_synced_at = COALESCE(excluded.last_synced_at, contacts.last_synced_at),
            updated_at = CURRENT_TIMESTAMP
        `
      )
      .run(
        contact.jid,
        contact.phone || null,
        contact.custom_name || null,
        contact.push_name || null,
        contact.verified_name || null,
        contact.status || null,
        contact.source || null,
        contact.is_whatsapp_user ? 1 : 0,
        contact.last_seen_at || null,
        contact.last_synced_at || null
      );
  }

  getContactByJid(jid: string): Contact | null {
    const row = this.db
      .query<ContactRow>(
        `
          SELECT *,
                 COALESCE(custom_name, verified_name, push_name, phone, jid) AS display_name
          FROM contacts
          WHERE jid = ?
        `
      )
      .get(jid);
    return row ? asContact(row) : null;
  }

  getContactByPhone(phone: string): Contact | null {
    const row = this.db
      .query<ContactRow>(
        `
          SELECT *,
                 COALESCE(custom_name, verified_name, push_name, phone, jid) AS display_name
          FROM contacts
          WHERE phone = ?
        `
      )
      .get(phone);
    return row ? asContact(row) : null;
  }

  listContacts(query?: string, limit: number = 50): Contact[] {
    const normalized = query ? `%${query.toLowerCase()}%` : null;
    const rows = normalized
      ? this.db
          .query<ContactRow>(
            `
              SELECT *,
                     COALESCE(custom_name, verified_name, push_name, phone, jid) AS display_name
              FROM contacts
              WHERE LOWER(COALESCE(custom_name, verified_name, push_name, '')) LIKE ?
                 OR LOWER(COALESCE(phone, '')) LIKE ?
                 OR LOWER(jid) LIKE ?
              ORDER BY COALESCE(custom_name, verified_name, push_name, phone, jid) ASC
              LIMIT ?
            `
          )
          .all(normalized, normalized, normalized, limit)
      : this.db
          .query<ContactRow>(
            `
              SELECT *,
                     COALESCE(custom_name, verified_name, push_name, phone, jid) AS display_name
              FROM contacts
              ORDER BY COALESCE(custom_name, verified_name, push_name, phone, jid) ASC
              LIMIT ?
            `
          )
          .all(limit);

    return rows.map(asContact);
  }

  setSyncState(key: string, value: string): void {
    this.db
      .query(
        `
          INSERT INTO sync_state (key, value)
          VALUES (?, ?)
          ON CONFLICT(key) DO UPDATE SET
            value = excluded.value,
            updated_at = CURRENT_TIMESTAMP
        `
      )
      .run(key, value);
  }

  getSyncState(key: string): string | null {
    const result = this.db
      .query<{ value: string }>('SELECT value FROM sync_state WHERE key = ?')
      .get(key);
    return result?.value ?? null;
  }

  close(): void {
    this.db.close();
  }
}
