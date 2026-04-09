import DatabaseConstructor from 'better-sqlite3';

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

export class Database {
  private db: DatabaseConstructor.Database;

  constructor(dbPath: string) {
    this.db = new DatabaseConstructor(dbPath);
  }

  init(): void {
    // Create messages table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        message_id TEXT UNIQUE NOT NULL,
        chat_jid TEXT NOT NULL,
        sender_jid TEXT NOT NULL,
        sender_name TEXT,
        message TEXT,
        timestamp INTEGER NOT NULL,
        is_group BOOLEAN DEFAULT 0,
        group_name TEXT,
        is_read BOOLEAN DEFAULT 0,
        media_type TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Create index on chat_jid for faster queries
    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_messages_chat_jid ON messages(chat_jid)
    `);

    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_messages_timestamp ON messages(timestamp DESC)
    `);

    // Create chats table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS chats (
        jid TEXT PRIMARY KEY,
        name TEXT,
        is_group BOOLEAN DEFAULT 0,
        unread_count INTEGER DEFAULT 0,
        last_message TEXT,
        last_message_time INTEGER,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Create config table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS config (
        key TEXT PRIMARY KEY,
        value TEXT
      )
    `);
  }

  saveMessage(message: Omit<Message, 'id' | 'created_at'>): number {
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO messages 
      (message_id, chat_jid, sender_jid, sender_name, message, timestamp, is_group, group_name, is_read, media_type)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    
    const result = stmt.run(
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

    // Update chat summary
    this.upsertChat({
      jid: message.chat_jid,
      name: message.group_name || message.sender_name,
      is_group: message.is_group,
      last_message: message.message,
      last_message_time: message.timestamp,
      unread_count: 0
    });

    if (!message.is_read) {
      this.incrementUnreadCount(message.chat_jid);
    }

    return result.lastInsertRowid as number;
  }

  getMessagesByChat(chatJid: string, limit: number = 50): Message[] {
    const stmt = this.db.prepare(`
      SELECT * FROM messages 
      WHERE chat_jid = ? 
      ORDER BY timestamp DESC 
      LIMIT ?
    `);
    
    return stmt.all(chatJid, limit) as Message[];
  }

  getUnreadMessages(): Message[] {
    const stmt = this.db.prepare(`
      SELECT * FROM messages 
      WHERE is_read = 0 
      ORDER BY timestamp DESC
    `);
    
    return stmt.all() as Message[];
  }

  getUnreadCount(): number {
    const stmt = this.db.prepare(`
      SELECT COUNT(*) as count FROM messages WHERE is_read = 0
    `);
    
    const result = stmt.get() as { count: number };
    return result.count;
  }

  markChatAsRead(chatJid: string): void {
    const stmt = this.db.prepare(`
      UPDATE messages SET is_read = 1 WHERE chat_jid = ?
    `);
    stmt.run(chatJid);

    const chatStmt = this.db.prepare(`
      UPDATE chats SET unread_count = 0 WHERE jid = ?
    `);
    chatStmt.run(chatJid);
  }

  upsertChat(chat: Omit<Chat, 'updated_at'>): void {
    const stmt = this.db.prepare(`
      INSERT INTO chats (jid, name, is_group, unread_count, last_message, last_message_time)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(jid) DO UPDATE SET
        name = COALESCE(EXCLUDED.name, chats.name),
        last_message = COALESCE(EXCLUDED.last_message, chats.last_message),
        last_message_time = COALESCE(EXCLUDED.last_message_time, chats.last_message_time),
        updated_at = CURRENT_TIMESTAMP
    `);
    
    stmt.run(
      chat.jid,
      chat.name || null,
      chat.is_group ? 1 : 0,
      chat.unread_count,
      chat.last_message || null,
      chat.last_message_time || null
    );
  }

  incrementUnreadCount(chatJid: string): void {
    const stmt = this.db.prepare(`
      UPDATE chats 
      SET unread_count = unread_count + 1, updated_at = CURRENT_TIMESTAMP
      WHERE jid = ?
    `);
    stmt.run(chatJid);
  }

  getChatsWithUnread(): Chat[] {
    const stmt = this.db.prepare(`
      SELECT * FROM chats WHERE unread_count > 0 ORDER BY last_message_time DESC
    `);
    
    return stmt.all() as Chat[];
  }

  getAllChats(): Chat[] {
    const stmt = this.db.prepare(`
      SELECT * FROM chats ORDER BY last_message_time DESC
    `);
    
    return stmt.all() as Chat[];
  }

  setConfig(key: string, value: string): void {
    const stmt = this.db.prepare(`
      INSERT INTO config (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = EXCLUDED.value
    `);
    stmt.run(key, value);
  }

  getConfig(key: string): string | null {
    const stmt = this.db.prepare(`SELECT value FROM config WHERE key = ?`);
    const result = stmt.get(key) as { value: string } | undefined;
    return result?.value || null;
  }

  close(): void {
    this.db.close();
  }
}
