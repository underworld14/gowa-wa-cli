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

  it('should build chat messages endpoint with raw jid path', () => {
    client = new GowaClient(baseUrl);
    const url = client.buildChatMessagesUrl('628123456789@s.whatsapp.net', { limit: 10 });
    assert.strictEqual(
      url,
      'http://localhost:3000/chat/628123456789@s.whatsapp.net/messages?limit=10'
    );
  });

  it('should include device id header when configured', () => {
    client = new GowaClient(baseUrl, 'admin', 'secret', 'device-1');
    const headers = (client as any).getHeaders();
    assert.strictEqual(headers['X-Device-Id'], 'device-1');
    assert.ok(String(headers.Authorization).startsWith('Basic '));
  });

  it('should build device login endpoint', () => {
    client = new GowaClient(baseUrl);
    const url = client.buildDeviceLoginUrl('primary-device');
    assert.strictEqual(url, 'http://localhost:3000/devices/primary-device/login');
  });

  it('should build device status endpoint', () => {
    client = new GowaClient(baseUrl);
    const url = client.buildDeviceStatusUrl('primary-device');
    assert.strictEqual(url, 'http://localhost:3000/devices/primary-device/status');
  });

  it('should normalize current GOWA message payload fields', async () => {
    client = new GowaClient(baseUrl);
    const originalFetch = globalThis.fetch;
    globalThis.fetch = ((async () =>
      ({
        ok: true,
        json: async () => ({
          code: 'SUCCESS',
          message: 'Success get chat messages',
          results: {
            data: [
              {
                id: 'msg-1',
                chat_jid: '628123456789@s.whatsapp.net',
                sender_jid: '628123456789@s.whatsapp.net',
                content: 'Hello',
                timestamp: '2026-04-09T06:00:41Z',
                is_from_me: true,
                media_type: ''
              }
            ]
          }
        })
      }) as any) as unknown) as typeof fetch;

    const response = await client.getChatMessages('628123456789@s.whatsapp.net', { limit: 1 });
    assert.strictEqual(response.results?.data[0]?.sender, '628123456789@s.whatsapp.net');
    assert.strictEqual(response.results?.data[0]?.fromMe, true);
    assert.ok(typeof response.results?.data[0]?.timestamp === 'number');

    globalThis.fetch = originalFetch;
  });
});
