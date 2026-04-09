import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import type { Config } from '../config.js';
import type { CommandResult } from '../output.js';
import { CliError } from '../output.js';

export interface ServerRuntimePaths {
  runtimeDir: string;
  composePath: string;
  envPath: string;
  storageDir: string;
}

export interface ServerInitArgs {
  force?: boolean;
}

export interface ServerLogsArgs {
  follow?: boolean;
  tail?: number;
  json?: boolean;
}

export interface ServerCommandArgs {
  json?: boolean;
}

type ComposeResult = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

type ComposeRunner = (
  paths: ServerRuntimePaths,
  args: string[],
  options?: { stream?: boolean }
) => Promise<ComposeResult>;

interface ServerHelpers {
  runCompose: ComposeRunner;
}

export function getServerRuntimePaths(config: Config): ServerRuntimePaths {
  const runtimeDir = join(config.app.dataDir, 'runtime');
  return {
    runtimeDir,
    composePath: join(runtimeDir, 'compose.yml'),
    envPath: join(runtimeDir, '.env'),
    storageDir: join(runtimeDir, 'storages')
  };
}

function parsePort(input: string): number {
  try {
    return Number(new URL(input).port || 3000);
  } catch {
    return 3000;
  }
}

function buildComposeYaml(): string {
  return `services:
  whatsapp:
    image: \${GOWA_IMAGE}
    container_name: \${GOWA_CONTAINER_NAME}
    restart: unless-stopped
    ports:
      - "\${GOWA_PORT}:\${APP_PORT}"
    volumes:
      - ./storages:/app/storages
    environment:
      APP_BASIC_AUTH: \${APP_BASIC_AUTH}
      APP_PORT: \${APP_PORT}
      APP_DEBUG: \${APP_DEBUG}
      APP_OS: \${APP_OS}
      APP_ACCOUNT_VALIDATION: \${APP_ACCOUNT_VALIDATION}
      WHATSAPP_WEBHOOK: \${WHATSAPP_WEBHOOK}
      WHATSAPP_WEBHOOK_SECRET: \${WHATSAPP_WEBHOOK_SECRET}
`;
}

function buildEnvFile(config: Config): string {
  const port = parsePort(config.gowa.url || 'http://localhost:3000');
  const basicAuth = config.gowa.basicAuth
    ? `${config.gowa.basicAuth.username}:${config.gowa.basicAuth.password}`
    : 'admin:admin';

  return [
    'GOWA_IMAGE=ghcr.io/aldinokemal/go-whatsapp-web-multidevice:v8.3.5',
    'GOWA_CONTAINER_NAME=gowa-cli-whatsapp',
    `GOWA_PORT=${port}`,
    `APP_BASIC_AUTH=${basicAuth}`,
    `APP_PORT=${port}`,
    'APP_DEBUG=false',
    'APP_OS=Chrome',
    'APP_ACCOUNT_VALIDATION=false',
    'WHATSAPP_WEBHOOK=',
    'WHATSAPP_WEBHOOK_SECRET='
  ].join('\n') + '\n';
}

async function defaultRunCompose(
  paths: ServerRuntimePaths,
  args: string[],
  options?: { stream?: boolean }
): Promise<ComposeResult> {
  const command = [
    'docker',
    'compose',
    '-f',
    paths.composePath,
    '--env-file',
    paths.envPath,
    ...args
  ];

  try {
    if (options?.stream) {
      const proc = Bun.spawn({
        cmd: command,
        cwd: paths.runtimeDir,
        stdout: 'inherit',
        stderr: 'inherit'
      });
      const exitCode = await proc.exited;
      return { exitCode, stdout: '', stderr: '' };
    }

    const proc = Bun.spawn({
      cmd: command,
      cwd: paths.runtimeDir,
      stdout: 'pipe',
      stderr: 'pipe'
    });

    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited
    ]);

    return { exitCode, stdout, stderr };
  } catch (error) {
    throw new CliError(
      'DOCKER_UNAVAILABLE',
      'Docker or `docker compose` is not available on this host',
      { details: error instanceof Error ? error.message : String(error) }
    );
  }
}

const defaultHelpers: ServerHelpers = {
  runCompose: defaultRunCompose
};

function ensureRuntimeReady(paths: ServerRuntimePaths): void {
  if (!existsSync(paths.composePath) || !existsSync(paths.envPath)) {
    throw new CliError(
      'SERVER_NOT_INITIALIZED',
      'Server runtime files are missing. Run `gowa-cli server init` first.'
    );
  }
}

async function runComposeCommand(
  commandName: string,
  config: Config,
  composeArgs: string[],
  helpers: ServerHelpers = defaultHelpers,
  options?: { stream?: boolean }
): Promise<CommandResult<{ runtime_dir: string; compose_file: string; env_file: string; stdout: string; stderr: string; exit_code: number }>> {
  const paths = getServerRuntimePaths(config);
  ensureRuntimeReady(paths);
  const outcome = await helpers.runCompose(paths, composeArgs, options);

  if (outcome.exitCode !== 0) {
    throw new CliError('DOCKER_COMPOSE_FAILED', `docker compose ${composeArgs.join(' ')} failed`, {
      details: {
        stdout: outcome.stdout,
        stderr: outcome.stderr,
        exitCode: outcome.exitCode
      }
    });
  }

  return {
    ok: true,
    command: commandName,
    data: {
      runtime_dir: paths.runtimeDir,
      compose_file: paths.composePath,
      env_file: paths.envPath,
      stdout: outcome.stdout,
      stderr: outcome.stderr,
      exit_code: outcome.exitCode
    },
    human: [
      `Runtime dir: ${paths.runtimeDir}`,
      ...(outcome.stdout ? [outcome.stdout.trim()] : []),
      ...(outcome.stderr ? [outcome.stderr.trim()] : [])
    ]
  };
}

export async function serverInitCommand(
  config: Config,
  args: ServerInitArgs
): Promise<CommandResult<{ runtime_dir: string; compose_file: string; env_file: string; storage_dir: string }>> {
  const paths = getServerRuntimePaths(config);

  mkdirSync(paths.runtimeDir, { recursive: true });
  mkdirSync(paths.storageDir, { recursive: true });

  if (!args.force && (existsSync(paths.composePath) || existsSync(paths.envPath))) {
    throw new CliError(
      'SERVER_ALREADY_INITIALIZED',
      'Server runtime already exists. Re-run with `--force` to overwrite.'
    );
  }

  writeFileSync(paths.composePath, buildComposeYaml(), 'utf-8');
  writeFileSync(paths.envPath, buildEnvFile(config), 'utf-8');

  return {
    ok: true,
    command: 'server init',
    data: {
      runtime_dir: paths.runtimeDir,
      compose_file: paths.composePath,
      env_file: paths.envPath,
      storage_dir: paths.storageDir
    },
    human: [
      `Initialized runtime in ${paths.runtimeDir}`,
      `Compose file: ${paths.composePath}`,
      `Env file: ${paths.envPath}`
    ]
  };
}

export async function serverUpCommand(
  config: Config,
  _args: ServerCommandArgs,
  helpers?: ServerHelpers
) {
  return runComposeCommand('server up', config, ['up', '-d'], helpers);
}

export async function serverDownCommand(
  config: Config,
  _args: ServerCommandArgs,
  helpers?: ServerHelpers
) {
  return runComposeCommand('server down', config, ['down'], helpers);
}

export async function serverStatusCommand(
  config: Config,
  _args: ServerCommandArgs,
  helpers?: ServerHelpers
) {
  return runComposeCommand('server status', config, ['ps'], helpers);
}

export async function serverPsCommand(
  config: Config,
  _args: ServerCommandArgs,
  helpers?: ServerHelpers
) {
  return runComposeCommand('server ps', config, ['ps'], helpers);
}

export async function serverLogsCommand(
  config: Config,
  args: ServerLogsArgs,
  helpers?: ServerHelpers
) {
  const composeArgs = ['logs'];
  if (args.follow) {
    composeArgs.push('--follow');
  }
  if (args.tail) {
    composeArgs.push('--tail', String(args.tail));
  }

  return runComposeCommand('server logs', config, composeArgs, helpers, {
    stream: Boolean(args.follow && !args.json)
  });
}
