import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { Database } from './database.js';
import { contactsListCommand, contactsSaveCommand } from './commands/contacts.js';

describe('Contacts commands', () => {
  let db: Database;
  let tempDir: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'gowa-cli-contacts-'));
    db = new Database(join(tempDir, 'test.db'));
    db.init();
  });

  afterEach(() => {
    db.close();
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('should save a contact locally and return json output', async () => {
    const result = await contactsSaveCommand(
      {
        checkUser: async () => ({ is_on_whatsapp: true }),
        getUserInfo: async () => ({ verified_name: 'Alice Verified', status: 'Ready' })
      } as any,
      db,
      {
        phone: '628123456789',
        name: 'Alice',
        enrich: true,
        json: true
      }
    );

    assert.strictEqual(result.ok, true);
    assert.strictEqual(result.command, 'contacts save');
    assert.strictEqual(result.data.contact.display_name, 'Alice');

    const contact = db.getContactByPhone('628123456789');
    assert.ok(contact);
    assert.strictEqual(contact.custom_name, 'Alice');
    assert.strictEqual(contact.verified_name, 'Alice Verified');
  });

  it('should list contacts from sqlite with effective names', async () => {
    db.upsertContact({
      jid: '628123456789@s.whatsapp.net',
      phone: '628123456789',
      custom_name: 'Alice',
      source: 'manual',
      is_whatsapp_user: true
    });

    const result = await contactsListCommand(db, {
      query: 'ali',
      json: true
    });

    assert.strictEqual(result.ok, true);
    assert.strictEqual(result.data.contacts.length, 1);
    assert.strictEqual(result.data.contacts[0]!.display_name, 'Alice');
  });
});
