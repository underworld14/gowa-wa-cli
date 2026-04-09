import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { getDefaultConfigPath, loadConfig, saveConfig, type Config } from './config.js';

describe('Config', () => {
  let tempDir: string;
  const originalEnv = { ...process.env };

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'gowa-cli-config-'));
    process.env = { ...originalEnv };
    delete process.env.GOWA_URL;
    delete process.env.WA_CLI_DATA_DIR;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('should deep merge config file values with defaults', () => {
    const configPath = join(tempDir, 'config.json');
    writeFileSync(
      configPath,
      JSON.stringify({
        app: {
          dataDir: '/tmp/custom-dir'
        },
        gowa: {
          deviceId: 'device-123'
        }
      })
    );

    const config = loadConfig({ configPath });
    assert.strictEqual(config.app.dataDir, '/tmp/custom-dir');
    assert.strictEqual(config.app.checkIntervalMinutes, 60);
    assert.strictEqual(config.gowa.deviceId, 'device-123');
    assert.strictEqual(config.notifications.enabled, true);
  });

  it('should apply environment overrides on top of config file values', () => {
    const configPath = join(tempDir, 'config.json');
    writeFileSync(
      configPath,
      JSON.stringify({
        gowa: {
          url: 'http://from-file:3000'
        }
      })
    );

    process.env.GOWA_URL = 'http://from-env:3000';
    const config = loadConfig({ configPath });

    assert.strictEqual(config.gowa.url, 'http://from-env:3000');
  });

  it('should save config back to disk', () => {
    const configPath = join(tempDir, 'config.json');
    const config: Config = loadConfig({ configPath });
    config.gowa.url = 'http://saved.example.com';
    config.gowa.deviceId = 'device-9';
    config.output.defaultJson = true;

    saveConfig(configPath, config);

    const saved = loadConfig({ configPath });
    assert.strictEqual(saved.gowa.url, 'http://saved.example.com');
    assert.strictEqual(saved.gowa.deviceId, 'device-9');
    assert.strictEqual(saved.output.defaultJson, true);
  });

  it('should persist basic auth credentials in config files', () => {
    const configPath = join(tempDir, 'config.json');
    const config: Config = loadConfig({ configPath });
    config.gowa.basicAuth = {
      username: 'admin',
      password: 'secret'
    };

    saveConfig(configPath, config);

    const saved = loadConfig({ configPath });
    assert.strictEqual(saved.gowa.basicAuth?.username, 'admin');
    assert.strictEqual(saved.gowa.basicAuth?.password, 'secret');
  });

  it('should default to the gowa-cli config directory', () => {
    const config = loadConfig();

    assert.strictEqual(getDefaultConfigPath(), join(originalEnv.HOME || '', '.gowa-cli', 'config.json'));
    assert.strictEqual(config.app.dataDir, join(originalEnv.HOME || '', '.gowa-cli'));
  });
});
