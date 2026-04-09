import type { Database } from '../database.js';
import type { Config } from '../config.js';

export interface ConfigCommandArgs {
  key?: string;
  value?: string;
  list?: boolean;
}

export async function configCommand(
  db: Database,
  config: Config,
  args: ConfigCommandArgs
): Promise<void> {
  if (args.list || (!args.key && !args.value)) {
    // Show all config
    console.log('📋 Current Configuration:\n');
    console.log('GOWA Settings:');
    console.log(`  URL: ${config.gowa.url}`);
    console.log(`  Auth: ${config.gowa.basicAuth ? '✅ Configured' : '❌ Not configured'}`);
    console.log('\nApp Settings:');
    console.log(`  Data Directory: ${config.app.dataDir}`);
    console.log(`  Check Interval: ${config.app.checkIntervalMinutes} minutes`);
    console.log('\nNotification Settings:');
    console.log(`  Enabled: ${config.notifications.enabled ? '✅' : '❌'}`);
    console.log(`  Unread Threshold: ${config.notifications.unreadThreshold}`);
    return;
  }

  if (args.key && !args.value) {
    // Get specific config
    const value = db.getConfig(args.key);
    if (value !== null) {
      console.log(`${args.key} = ${value}`);
    } else {
      console.log(`${args.key} is not set`);
    }
    return;
  }

  if (args.key && args.value) {
    // Set config
    db.setConfig(args.key, String(args.value));
    console.log(`✅ Set ${args.key} = ${args.value}`);
    return;
  }
}
