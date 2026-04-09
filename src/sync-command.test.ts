import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { Database } from './database.js';
import { syncCommand } from './commands/sync.js';

describe('syncCommand', () => {
  let db: Database;
  let tempDir: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'gowa-cli-sync-'));
    db = new Database(join(tempDir, 'test.db'));
    db.init();
  });

  afterEach(() => {
    db.close();
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('should sync chats, messages, and contacts into sqlite', async () => {
    const client = {
      listChats: async () => ([
        {
          jid: '628123456789@s.whatsapp.net',
          name: 'Alice',
          unread_count: 2,
          last_message_time: '2026-04-09T10:00:00Z'
        }
      ]),
      getChatMessages: async () => ({
        results: {
          data: [
            {
              id: 'msg-1',
              sender: '628123456789@s.whatsapp.net',
              fromMe: false,
              content: 'Hello',
              timestamp: 1712656800,
              isMedia: false,
              from_name: 'Alice'
            }
          ]
        }
      }),
      listContacts: async () => ([
        {
          id: '628123456789@s.whatsapp.net',
          name: 'Alice'
        }
      ])
    } as any;

    const result = await syncCommand(client, db, {
      scope: 'all',
      limit: 10,
      json: true
    });

    assert.strictEqual(result.ok, true);
    assert.strictEqual(result.data.chats_synced, 1);
    assert.strictEqual(result.data.contacts_synced, 1);
    assert.strictEqual(db.getUnreadCount(), 1);
    assert.ok(db.getContactByJid('628123456789@s.whatsapp.net'));
  });

  it('should skip chats that fail to fetch while continuing the rest of sync', async () => {
    const client = {
      listChats: async () => ([
        {
          jid: '628111111111@s.whatsapp.net',
          name: 'Broken Chat',
          unread_count: 1,
          last_message_time: '2026-04-09T10:00:00Z'
        },
        {
          jid: '628222222222@s.whatsapp.net',
          name: 'Healthy Chat',
          unread_count: 1,
          last_message_time: '2026-04-09T10:01:00Z'
        }
      ]),
      getChatMessages: async (jid: string) => {
        if (jid === '628111111111@s.whatsapp.net') {
          throw new Error('chat not found');
        }

        return {
          results: {
            data: [
              {
                id: 'msg-healthy',
                sender: '628222222222@s.whatsapp.net',
                fromMe: false,
                content: 'Healthy',
                timestamp: 1712656800,
                isMedia: false,
                from_name: 'Healthy Chat'
              }
            ]
          }
        };
      },
      listContacts: async () => ([])
    } as any;

    const result = await syncCommand(client, db, {
      scope: 'messages',
      limit: 10,
      json: true
    });

    assert.strictEqual(result.ok, true);
    assert.strictEqual(result.data.chats_synced, 1);
    assert.strictEqual(result.data.messages_synced, 1);
    assert.strictEqual(result.data.chats_skipped, 1);
    assert.strictEqual(result.data.errors.length, 1);
    assert.match(result.data.errors[0]!.error, /chat not found/);
  });
});
