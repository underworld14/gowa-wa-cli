import { describe, it } from 'node:test';
import assert from 'node:assert';
import { GowaClient } from './gowa-client.js';

describe('GowaClient', () => {
  let client: GowaClient;
  const baseUrl = 'http://localhost:3000';

  it('should create client with base URL', () => {
    client = new GowaClient(baseUrl);
    assert.ok(client);
  });

  it('should create client with auth', () => {
    const authedClient = new GowaClient(baseUrl, 'admin', 'secret');
    assert.ok(authedClient);
  });

  it('should build correct URL', () => {
    client = new GowaClient(baseUrl);
    const url = (client as any).buildUrl('/send/message');
    assert.strictEqual(url, `${baseUrl}/send/message`);
  });

  it('should format phone number to JID', () => {
    client = new GowaClient(baseUrl);
    const jid = (client as any).formatPhoneToJid('628123456789');
    assert.strictEqual(jid, '628123456789@s.whatsapp.net');
  });

  it('should not double format JID', () => {
    client = new GowaClient(baseUrl);
    const jid = (client as any).formatPhoneToJid('628123456789@s.whatsapp.net');
    assert.strictEqual(jid, '628123456789@s.whatsapp.net');
  });

  it('should build chats endpoint with pagination params', () => {
    client = new GowaClient(baseUrl, 'admin', 'secret', 'device-1');
    const url = client.buildChatsUrl({ limit: 25, offset: 5, search: 'John' });
    assert.strictEqual(
      url,
      'http://localhost:3000/chats?limit=25&offset=5&search=John'
    );
  });

  it('should build chat messages endpoint with encoded jid', () => {
    client = new GowaClient(baseUrl);
    const url = client.buildChatMessagesUrl('628123456789@s.whatsapp.net', { limit: 10 });
    assert.strictEqual(
      url,
      'http://localhost:3000/chat/628123456789%40s.whatsapp.net/messages?limit=10'
    );
  });

  it('should include device id header when configured', () => {
    client = new GowaClient(baseUrl, 'admin', 'secret', 'device-1');
    const headers = (client as any).getHeaders();
    assert.strictEqual(headers['X-Device-Id'], 'device-1');
    assert.ok(String(headers.Authorization).startsWith('Basic '));
  });
});
