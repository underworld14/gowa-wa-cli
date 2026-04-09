import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert';
import { Database } from './database.js';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

describe('Database', () => {
  let db: Database;
  let tempDir: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'gowa-cli-test-'));
    db = new Database(join(tempDir, 'test.db'));
    db.init();
  });

  afterEach(() => {
    db.close();
    rmSync(tempDir, { recursive: true });
  });

  it('should configure sqlite for safer concurrent access', () => {
    const internalDb = (db as unknown as { db: { query: <T = unknown>(sql: string) => { get: () => T | null } } }).db;

    const journalMode = internalDb
      .query<{ journal_mode: string }>('PRAGMA journal_mode')
      .get();
    const busyTimeout = internalDb
      .query<{ timeout: number }>('PRAGMA busy_timeout')
      .get();

    assert.strictEqual(journalMode?.journal_mode.toLowerCase(), 'wal');
    assert.strictEqual(busyTimeout?.timeout, 5000);
  });

  describe('Messages', () => {
    it('should save a message', () => {
      const message = {
        message_id: 'msg_123',
        chat_jid: '628123456789@s.whatsapp.net',
        sender_jid: '628123456789@s.whatsapp.net',
        sender_name: 'Test User',
        message: 'Hello World',
        timestamp: Date.now(),
        is_group: false,
        is_read: false
      };

      const id = db.saveMessage(message);
      assert.ok(id > 0);
    });

    it('should retrieve messages by chat', () => {
      const chatJid = '628123456789@s.whatsapp.net';
      
      db.saveMessage({
        message_id: 'msg_1',
        chat_jid: chatJid,
        sender_jid: chatJid,
        sender_name: 'User 1',
        message: 'Message 1',
        timestamp: 1000,
        is_group: false,
        is_read: false
      });

      db.saveMessage({
        message_id: 'msg_2',
        chat_jid: chatJid,
        sender_jid: chatJid,
        sender_name: 'User 1',
        message: 'Message 2',
        timestamp: 2000,
        is_group: false,
        is_read: true
      });

      const messages = db.getMessagesByChat(chatJid, 10);
      assert.strictEqual(messages.length, 2);
      assert.strictEqual(messages[0]!.message, 'Message 2'); // Most recent first
    });

    it('should get unread messages count', () => {
      db.saveMessage({
        message_id: 'msg_1',
        chat_jid: 'chat1@s.whatsapp.net',
        sender_jid: 'user1@s.whatsapp.net',
        sender_name: 'User 1',
        message: 'Unread',
        timestamp: Date.now(),
        is_group: false,
        is_read: false
      });

      db.saveMessage({
        message_id: 'msg_2',
        chat_jid: 'chat2@s.whatsapp.net',
        sender_jid: 'user2@s.whatsapp.net',
        sender_name: 'User 2',
        message: 'Read',
        timestamp: Date.now(),
        is_group: false,
        is_read: true
      });

      const unreadCount = db.getUnreadCount();
      assert.strictEqual(unreadCount, 1);
    });

    it('should mark messages as read', () => {
      const chatJid = 'chat1@s.whatsapp.net';
      
      db.saveMessage({
        message_id: 'msg_1',
        chat_jid: chatJid,
        sender_jid: chatJid,
        sender_name: 'User',
        message: 'Test',
        timestamp: Date.now(),
        is_group: false,
        is_read: false
      });

      db.markChatAsRead(chatJid);
      const unreadCount = db.getUnreadCount();
      assert.strictEqual(unreadCount, 0);
    });
  });

  describe('Chats', () => {
    it('should upsert chat', () => {
      db.upsertChat({
        jid: 'chat1@s.whatsapp.net',
        name: 'Test Chat',
        is_group: false,
        unread_count: 5,
        last_message: 'Hello',
        last_message_time: Date.now()
      });

      const chats = db.getChatsWithUnread();
      assert.strictEqual(chats.length, 1);
      assert.strictEqual(chats[0]!.name, 'Test Chat');
    });

    it('should update unread count', () => {
      const chatJid = 'chat1@s.whatsapp.net';
      
      db.upsertChat({
        jid: chatJid,
        name: 'Test Chat',
        is_group: false,
        unread_count: 0
      });

      db.incrementUnreadCount(chatJid);
      
      const chats = db.getChatsWithUnread();
      assert.strictEqual(chats[0]!.unread_count, 1);
    });

    it('should preserve upstream unread count when chat is upserted again', () => {
      const chatJid = 'chat2@s.whatsapp.net';

      db.upsertChat({
        jid: chatJid,
        name: 'Existing Chat',
        is_group: false,
        unread_count: 5,
        last_message: 'Earlier',
        last_message_time: 1000
      });

      db.upsertChat({
        jid: chatJid,
        name: 'Existing Chat',
        is_group: false,
        unread_count: 2,
        last_message: 'Latest',
        last_message_time: 2000
      });

      const chats = db.getChatsWithUnread();
      assert.strictEqual(chats[0]!.unread_count, 2);
      assert.strictEqual(chats[0]!.last_message, 'Latest');
    });
  });

  describe('Config', () => {
    it('should set and get config values', () => {
      db.setConfig('test.key', 'test_value');
      const value = db.getConfig('test.key');
      assert.strictEqual(value, 'test_value');
    });

    it('should return null for missing config', () => {
      const value = db.getConfig('nonexistent.key');
      assert.strictEqual(value, null);
    });
  });

  describe('Contacts', () => {
    it('should upsert contacts and preserve manual names during sync updates', () => {
      db.upsertContact({
        jid: '628123456789@s.whatsapp.net',
        phone: '628123456789',
        custom_name: 'Personal Alias',
        push_name: 'Push Name',
        verified_name: 'Verified Name',
        source: 'manual',
        is_whatsapp_user: true
      });

      db.upsertContact({
        jid: '628123456789@s.whatsapp.net',
        phone: '628123456789',
        push_name: 'Updated Push',
        verified_name: 'Updated Verified',
        source: 'sync',
        is_whatsapp_user: true
      });

      const contact = db.getContactByJid('628123456789@s.whatsapp.net');
      assert.ok(contact);
      assert.strictEqual(contact.custom_name, 'Personal Alias');
      assert.strictEqual(contact.push_name, 'Updated Push');
      assert.strictEqual(contact.verified_name, 'Updated Verified');
      assert.strictEqual(contact.display_name, 'Personal Alias');
    });

    it('should search contacts by phone and effective display name', () => {
      db.upsertContact({
        jid: '628123456789@s.whatsapp.net',
        phone: '628123456789',
        custom_name: 'Alice Ops',
        source: 'manual',
        is_whatsapp_user: true
      });

      db.upsertContact({
        jid: '628987654321@s.whatsapp.net',
        phone: '628987654321',
        push_name: 'Bob Sales',
        source: 'sync',
        is_whatsapp_user: true
      });

      const byName = db.listContacts('alice');
      const byPhone = db.listContacts('9876');

      assert.strictEqual(byName.length, 1);
      assert.strictEqual(byName[0]!.display_name, 'Alice Ops');
      assert.strictEqual(byPhone.length, 1);
      assert.strictEqual(byPhone[0]!.display_name, 'Bob Sales');
    });
  });

  describe('Sync state', () => {
    it('should persist and read sync state values', () => {
      db.setSyncState('contacts:last_sync_at', '2026-04-09T00:00:00.000Z');

      const value = db.getSyncState('contacts:last_sync_at');
      assert.strictEqual(value, '2026-04-09T00:00:00.000Z');
    });
  });
});
