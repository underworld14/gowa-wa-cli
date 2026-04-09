import type { GowaClient } from '../gowa-client.js';
import { validatePhone } from '../utils.js';

export interface SendCommandArgs {
  to: string;
  message: string;
  reply_to?: string;
}

export async function sendCommand(client: GowaClient, args: SendCommandArgs): Promise<void> {
  if (!args.to) {
    console.error('❌ Error: --to is required');
    console.log('Usage: wa-cli send --to "62812xxxx" --message "Hello"');
    process.exit(1);
  }

  if (!args.message) {
    console.error('❌ Error: --message is required');
    console.log('Usage: wa-cli send --to "62812xxxx" --message "Hello"');
    process.exit(1);
  }

  const phone = args.to.trim();
  
  if (!validatePhone(phone)) {
    console.error('❌ Error: Invalid phone number format');
    process.exit(1);
  }

  try {
    console.log(`📤 Sending message to ${phone}...`);
    
    const response = await client.sendMessage(phone, args.message, args.reply_to);
    
    if (response.code === 'SUCCESS') {
      console.log('✅ Message sent successfully!');
      if (response.results?.message_id) {
        console.log(`   Message ID: ${response.results.message_id}`);
      }
    } else {
      console.error(`❌ Failed to send message: ${response.message}`);
      process.exit(1);
    }
  } catch (error) {
    console.error('❌ Error sending message:', error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
