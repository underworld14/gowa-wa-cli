import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { Database } from './database.js';
import { readCommand } from './commands/read.js';

describe('readCommand', () => {
  let db: Database;
  let tempDir: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'gowa-cli-read-'));
    db = new Database(join(tempDir, 'test.db'));
    db.init();
  });

  afterEach(() => {
    db.close();
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('should persist seen contacts without clearing existing unread state', async () => {
    db.upsertChat({
      jid: '628123456789@s.whatsapp.net',
      name: 'Alice',
      is_group: false,
      unread_count: 2,
      last_message: 'Earlier',
      last_message_time: 1000
    });

    db.saveMessage({
      message_id: 'old-1',
      chat_jid: '628123456789@s.whatsapp.net',
      sender_jid: '628123456789@s.whatsapp.net',
      sender_name: 'Alice',
      message: 'Unread 1',
      timestamp: 1000,
      is_group: false,
      is_read: false
    });

    const client = {
      getChatMessages: async () => ({
        results: {
          data: [
            {
              id: 'msg-2',
              sender: '628123456789@s.whatsapp.net',
              fromMe: false,
              content: 'Fresh message',
              timestamp: 1712656800,
              isMedia: false,
              from_name: 'Alice'
            }
          ]
        }
      })
    } as any;

    const result = await readCommand(client, db, {
      chat: '628123456789',
      limit: 10
    });

    assert.strictEqual(result.ok, true);
    assert.strictEqual(db.getChatsWithUnread()[0]!.unread_count, 2);
    assert.ok(db.getContactByPhone('628123456789'));
  });
});
