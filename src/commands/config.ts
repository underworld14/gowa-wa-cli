import type { Config } from '../config.js';
import { getConfigValue, saveConfig, setConfigValue } from '../config.js';
import type { CommandResult } from '../output.js';
import { CliError } from '../output.js';

export interface ConfigCommandArgs {
  key?: string;
  value?: string;
  list?: boolean;
  configPath: string;
}

function maskConfig(config: Config): Record<string, unknown> {
  return {
    ...config,
    gowa: {
      ...config.gowa,
      basicAuth: config.gowa.basicAuth
        ? {
            username: config.gowa.basicAuth.username,
            password: config.gowa.basicAuth.password ? '***' : ''
          }
        : undefined
    }
  };
}

export async function configCommand(
  config: Config,
  args: ConfigCommandArgs
): Promise<CommandResult<{ config?: Record<string, unknown>; key?: string; value?: unknown }>> {
  if (args.list || (!args.key && !args.value)) {
    return {
      ok: true,
      command: 'config',
      data: {
        config: maskConfig(config)
      },
      human: [
        '📋 Current configuration',
        `GOWA URL: ${config.gowa.url}`,
        `Device ID: ${config.gowa.deviceId || '(not set)'}`,
        `Data dir: ${config.app.dataDir}`,
        `Check interval: ${config.app.checkIntervalMinutes} minute(s)`,
        `Notifications: ${config.notifications.enabled ? 'enabled' : 'disabled'}`
      ]
    };
  }

  if (args.key && !args.value) {
    const value = getConfigValue(config, args.key);
    return {
      ok: true,
      command: 'config',
      data: {
        key: args.key,
        value
      },
      human: [`${args.key} = ${value === undefined ? '(not set)' : String(value)}`]
    };
  }

  if (!args.key || !args.value) {
    throw new CliError('INVALID_CONFIG_ARGS', 'Both --key and --value are required to update config');
  }

  const nextConfig = setConfigValue(config, args.key, args.value);
  saveConfig(args.configPath, nextConfig);

  return {
    ok: true,
    command: 'config',
    data: {
      key: args.key,
      value: getConfigValue(nextConfig, args.key)
    },
    human: [`Saved ${args.key}`]
  };
}
