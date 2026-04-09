import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert';
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { loadConfig } from './config.js';
import {
  getServerRuntimePaths,
  serverInitCommand,
  serverLogsCommand,
  serverStatusCommand,
  serverUpCommand
} from './commands/server.js';

describe('server commands', () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'gowa-cli-server-'));
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('should write compose and env files into the runtime directory', async () => {
    const config = loadConfig({
      configPath: join(tempDir, 'config.json'),
      cliOverrides: {
        app: {
          dataDir: tempDir,
          checkIntervalMinutes: 60
        }
      }
    });

    const result = await serverInitCommand(config, { force: true });
    const paths = getServerRuntimePaths(config);

    assert.strictEqual(result.ok, true);
    assert.ok(existsSync(paths.composePath));
    assert.ok(existsSync(paths.envPath));
    assert.ok(existsSync(paths.storageDir));

    const compose = readFileSync(paths.composePath, 'utf-8');
    const env = readFileSync(paths.envPath, 'utf-8');

    assert.match(compose, /image: \$\{GOWA_IMAGE\}/);
    assert.match(env, /GOWA_IMAGE=ghcr\.io\/aldinokemal\/go-whatsapp-web-multidevice:v8\.3\.5/);
    assert.match(env, /APP_PORT=3000/);
  });

  it('should invoke docker compose up against the generated runtime files', async () => {
    const config = loadConfig({
      configPath: join(tempDir, 'config.json'),
      cliOverrides: {
        app: {
          dataDir: tempDir,
          checkIntervalMinutes: 60
        }
      }
    });

    await serverInitCommand(config, { force: true });

    let receivedArgs: string[] = [];
    const result = await serverUpCommand(
      config,
      {},
      {
        runCompose: async (_paths, args) => {
          receivedArgs = args;
          return { exitCode: 0, stdout: 'started', stderr: '' };
        }
      }
    );

    assert.strictEqual(result.ok, true);
    assert.deepStrictEqual(receivedArgs, ['up', '-d']);
  });

  it('should invoke docker compose ps for status', async () => {
    const config = loadConfig({
      configPath: join(tempDir, 'config.json'),
      cliOverrides: {
        app: {
          dataDir: tempDir,
          checkIntervalMinutes: 60
        }
      }
    });

    await serverInitCommand(config, { force: true });

    let receivedArgs: string[] = [];
    const result = await serverStatusCommand(
      config,
      {},
      {
        runCompose: async (_paths, args) => {
          receivedArgs = args;
          return { exitCode: 0, stdout: 'NAME STATUS', stderr: '' };
        }
      }
    );

    assert.strictEqual(result.ok, true);
    assert.deepStrictEqual(receivedArgs, ['ps']);
  });

  it('should pass through follow and tail flags for logs', async () => {
    const config = loadConfig({
      configPath: join(tempDir, 'config.json'),
      cliOverrides: {
        app: {
          dataDir: tempDir,
          checkIntervalMinutes: 60
        }
      }
    });

    await serverInitCommand(config, { force: true });

    let receivedArgs: string[] = [];
    const result = await serverLogsCommand(
      config,
      {
        follow: true,
        tail: 25
      },
      {
        runCompose: async (_paths, args) => {
          receivedArgs = args;
          return { exitCode: 0, stdout: '', stderr: '' };
        }
      }
    );

    assert.strictEqual(result.ok, true);
    assert.deepStrictEqual(receivedArgs, ['logs', '--follow', '--tail', '25']);
  });
});
