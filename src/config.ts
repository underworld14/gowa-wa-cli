import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { homedir } from 'os';
import { dirname, join } from 'path';

export interface Config {
  gowa: {
    url: string;
    deviceId?: string;
    basicAuth?: {
      username: string;
      password: string;
    };
  };
  app: {
    dataDir: string;
    checkIntervalMinutes: number;
  };
  notifications: {
    enabled: boolean;
    unreadThreshold: number;
  };
  sync: {
    pollIntervalMinutes: number;
    defaultMessageLimit: number;
    contactAutoUpsert: boolean;
  };
  output: {
    defaultJson: boolean;
  };
}

export interface LoadConfigOptions {
  configPath?: string;
  cliOverrides?: Partial<Config>;
}

function expandHome(filePath: string): string {
  return filePath.replace(/^~(?=$|\/)/, homedir());
}

export function getDefaultConfigPath(): string {
  return join(homedir(), '.gowa-cli', 'config.json');
}

export function getDefaultConfig(): Config {
  return {
    gowa: {
      url: 'http://localhost:3000'
    },
    app: {
      dataDir: join(homedir(), '.gowa-cli'),
      checkIntervalMinutes: 60
    },
    notifications: {
      enabled: true,
      unreadThreshold: 1
    },
    sync: {
      pollIntervalMinutes: 60,
      defaultMessageLimit: 50,
      contactAutoUpsert: true
    },
    output: {
      defaultJson: false
    }
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function deepMerge<T>(base: T, override: Partial<T>): T {
  const output: Record<string, unknown> = { ...(base as Record<string, unknown>) };

  for (const [key, value] of Object.entries(override as Record<string, unknown>)) {
    const existing = output[key];
    if (isObject(existing) && isObject(value)) {
      output[key] = deepMerge(existing, value);
    } else if (value !== undefined) {
      output[key] = value;
    }
  }

  return output as T;
}

function readConfigFile(configPath: string): Partial<Config> {
  if (!existsSync(configPath)) {
    return {};
  }

  const content = readFileSync(configPath, 'utf-8');
  const parsed = JSON.parse(content) as Partial<Config>;
  return parsed;
}

function envConfig(): Partial<Config> {
  return {
    gowa: {
      url: process.env.GOWA_URL,
      deviceId: process.env.GOWA_DEVICE_ID,
      basicAuth: process.env.GOWA_USERNAME
        ? {
            username: process.env.GOWA_USERNAME,
            password: process.env.GOWA_PASSWORD || ''
          }
        : undefined
    },
    app: {
      dataDir: process.env.WA_CLI_DATA_DIR,
      checkIntervalMinutes: process.env.WA_CLI_CHECK_INTERVAL
        ? parseInt(process.env.WA_CLI_CHECK_INTERVAL, 10)
        : undefined
    },
    notifications: {
      enabled: process.env.WA_CLI_NOTIFICATIONS
        ? process.env.WA_CLI_NOTIFICATIONS !== 'false'
        : undefined,
      unreadThreshold: process.env.WA_CLI_UNREAD_THRESHOLD
        ? parseInt(process.env.WA_CLI_UNREAD_THRESHOLD, 10)
        : undefined
    },
    sync: {
      pollIntervalMinutes: process.env.WA_CLI_SYNC_INTERVAL
        ? parseInt(process.env.WA_CLI_SYNC_INTERVAL, 10)
        : undefined,
      defaultMessageLimit: process.env.WA_CLI_SYNC_MESSAGE_LIMIT
        ? parseInt(process.env.WA_CLI_SYNC_MESSAGE_LIMIT, 10)
        : undefined,
      contactAutoUpsert: process.env.WA_CLI_CONTACT_AUTO_UPSERT
        ? process.env.WA_CLI_CONTACT_AUTO_UPSERT !== 'false'
        : undefined
    },
    output: {
      defaultJson: process.env.WA_CLI_OUTPUT_JSON
        ? process.env.WA_CLI_OUTPUT_JSON === 'true'
        : undefined
    }
  } as unknown as Partial<Config>;
}

function normalizeConfig(config: Config): Config {
  return {
    ...config,
    gowa: {
      ...config.gowa,
      url: config.gowa.url.replace(/\/$/, '')
    },
    app: {
      ...config.app,
      dataDir: expandHome(config.app.dataDir)
    }
  };
}

export function loadConfig(options?: string | LoadConfigOptions): Config {
  const configPath =
    typeof options === 'string'
      ? expandHome(options)
      : expandHome(options?.configPath || getDefaultConfigPath());

  const cliOverrides =
    typeof options === 'string'
      ? undefined
      : options?.cliOverrides;

  const merged = deepMerge(
    deepMerge(
      deepMerge(getDefaultConfig(), readConfigFile(configPath)),
      envConfig()
    ),
    cliOverrides || {}
  );

  return normalizeConfig(merged);
}

export function saveConfig(configPath: string, config: Config): void {
  const resolvedPath = expandHome(configPath);
  mkdirSync(dirname(resolvedPath), { recursive: true });
  writeFileSync(resolvedPath, JSON.stringify(config, null, 2) + '\n', 'utf-8');
}

export function getConfigValue(config: Config, key: string): unknown {
  return key.split('.').reduce<unknown>((current, segment) => {
    if (!isObject(current) || !(segment in current)) {
      return undefined;
    }
    return current[segment];
  }, config);
}

export function setConfigValue(config: Config, key: string, value: string): Config {
  const next = structuredClone(config);
  const segments = key.split('.');
  const last = segments.pop();

  if (!last) {
    return next;
  }

  let current = next as unknown as Record<string, unknown>;
  for (const segment of segments) {
    if (!isObject(current[segment])) {
      current[segment] = {};
    }
    current = current[segment] as Record<string, unknown>;
  }

  const existing = current[last];
  if (typeof existing === 'boolean') {
    current[last] = value === 'true';
  } else if (typeof existing === 'number') {
    current[last] = Number(value);
  } else {
    current[last] = value;
  }

  return normalizeConfig(next);
}
