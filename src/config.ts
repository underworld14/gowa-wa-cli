import { readFileSync } from 'fs';

export interface Config {
  gowa: {
    url: string;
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
}

export function loadConfig(configPath?: string): Config {
  const defaultConfig: Config = {
    gowa: {
      url: process.env.GOWA_URL || 'http://localhost:3000',
      basicAuth: process.env.GOWA_USERNAME ? {
        username: process.env.GOWA_USERNAME,
        password: process.env.GOWA_PASSWORD || ''
      } : undefined
    },
    app: {
      dataDir: process.env.WA_CLI_DATA_DIR || `${process.env.HOME || '~'}/.wa-cli`,
      checkIntervalMinutes: parseInt(process.env.WA_CLI_CHECK_INTERVAL || '60', 10)
    },
    notifications: {
      enabled: process.env.WA_CLI_NOTIFICATIONS !== 'false',
      unreadThreshold: parseInt(process.env.WA_CLI_UNREAD_THRESHOLD || '1', 10)
    }
  };

  if (configPath) {
    try {
      const content = readFileSync(configPath, 'utf-8');
      const parsed = JSON.parse(content);
      return { ...defaultConfig, ...parsed };
    } catch {
      // Return default config if file doesn't exist or is invalid
    }
  }

  return defaultConfig;
}
