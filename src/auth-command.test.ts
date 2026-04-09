import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert';
import { mkdtempSync, rmSync, existsSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { loadConfig } from './config.js';
import {
  authInitCommand,
  authLoginCommand,
  authPairCommand,
  authStatusCommand,
  authLogoutCommand
} from './commands/auth.js';

describe('auth commands', () => {
  let tempDir: string;
  let configPath: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'gowa-cli-auth-'));
    configPath = join(tempDir, 'config.json');
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('should initialize and persist the primary device id', async () => {
    const config = loadConfig({ configPath });
    const client = {
      createDevice: async (deviceId?: string) => ({
        id: deviceId || 'primary-device',
        state: 'disconnected'
      })
    } as any;

    const result = await authInitCommand(client, config, {
      configPath,
      deviceId: 'primary-device'
    });

    assert.strictEqual(result.ok, true);
    assert.strictEqual(result.data.device.id, 'primary-device');

    const saved = loadConfig({ configPath });
    assert.strictEqual(saved.gowa.deviceId, 'primary-device');
  });

  it('should login with qr, save the image, and include terminal qr output', async () => {
    const config = loadConfig({ configPath });
    config.gowa.deviceId = 'primary-device';

    const outputPath = join(tempDir, 'auth', 'primary-device.png');
    const client = {
      startDeviceLogin: async () => ({
        qr_duration: 30,
        qr_link: 'http://localhost:3000/statics/images/qrcode/scan-qr.png'
      })
    } as any;

    const result = await authLoginCommand(
      client,
      config,
      {
        save: outputPath,
        format: 'png',
        terminal: true
      },
      {
        fetchQrImage: async () => Buffer.from('fake-png'),
        saveQrImage: async (buffer, path) => {
          await Bun.write(path, buffer);
          return path;
        },
        renderTerminalQrFromImage: async () => 'QRASCII',
        encodeQrTextAsPng: async () => Buffer.from('fake-png')
      }
    );

    assert.strictEqual(result.ok, true);
    assert.strictEqual(result.data.device_id, 'primary-device');
    assert.strictEqual(result.data.saved_path, outputPath);
    assert.strictEqual(result.data.terminal_qr, 'QRASCII');
    assert.ok(existsSync(outputPath));
  });

  it('should generate a pairing code with an explicit phone number', async () => {
    const config = loadConfig({ configPath });
    config.gowa.deviceId = 'primary-device';

    const client = {
      generatePairingCode: async (_deviceId: string, phone: string) => ({
        pair_code: 'ABCD-1234',
        phone
      })
    } as any;

    const result = await authPairCommand(client, config, {
      phone: '628123456789'
    });

    assert.strictEqual(result.ok, true);
    assert.strictEqual(result.data.pair_code, 'ABCD-1234');
  });

  it('should fall back to app-level qr login when device login is not implemented', async () => {
    const config = loadConfig({ configPath });
    config.gowa.deviceId = 'primary-device';

    const outputPath = join(tempDir, 'auth', 'fallback-login.png');
    const client = {
      startDeviceLogin: async () => {
        throw new Error('GOWA request failed (500): {"code":"INTERNAL_SERVER_ERROR","message":"device login per ID is not implemented yet"}');
      },
      startAppLogin: async (deviceId: string) => ({
        device_id: deviceId,
        qr_duration: 30,
        qr_link: 'http://localhost:3000/statics/images/qrcode/scan-qr.png'
      })
    } as any;

    const result = await authLoginCommand(
      client,
      config,
      {
        save: outputPath,
        format: 'png',
        terminal: false
      },
      {
        fetchQrImage: async () => Buffer.from('fake-png'),
        saveQrImage: async (buffer, path) => {
          await Bun.write(path, buffer);
          return path;
        },
        renderTerminalQrFromImage: async () => 'QRASCII',
        encodeQrTextAsPng: async () => Buffer.from('fake-png')
      }
    );

    assert.strictEqual(result.ok, true);
    assert.strictEqual(result.data.saved_path, outputPath);
  });

  it('should report auth status for the configured device', async () => {
    const config = loadConfig({ configPath });
    config.gowa.deviceId = 'primary-device';

    const client = {
      getDeviceStatus: async () => ({
        device_id: 'primary-device',
        is_connected: true,
        is_logged_in: true
      })
    } as any;

    const result = await authStatusCommand(client, config);
    assert.strictEqual(result.ok, true);
    assert.strictEqual(result.data.device_id, 'primary-device');
    assert.strictEqual(result.data.is_logged_in, true);
  });

  it('should logout the configured device', async () => {
    const config = loadConfig({ configPath });
    config.gowa.deviceId = 'primary-device';

    const client = {
      logoutDevice: async () => ({ code: 'SUCCESS' })
    } as any;

    const result = await authLogoutCommand(client, config);
    assert.strictEqual(result.ok, true);
    assert.strictEqual(result.data.device_id, 'primary-device');
  });
});
