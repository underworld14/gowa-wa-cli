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
    tempDir = mkdtempSync(join(tmpdir(), 'wa-cli-test-'));
    db = new Database(join(tempDir, 'test.db'));
    db.init();
  });

  afterEach(() => {
    db.close();
    rmSync(tempDir, { recursive: true });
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
      assert.strictEqual(messages[0].message, 'Message 2'); // Most recent first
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
      assert.strictEqual(chats[0].name, 'Test Chat');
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
      assert.strictEqual(chats[0].unread_count, 1);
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
});
