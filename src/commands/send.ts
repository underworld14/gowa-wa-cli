import type { GowaClient } from '../gowa-client.js';
import type { CommandResult } from '../output.js';
import { CliError } from '../output.js';
import { validatePhone } from '../utils.js';

export interface SendCommandArgs {
  to: string;
  message: string;
  reply_to?: string;
}

export async function sendCommand(
  client: GowaClient,
  args: SendCommandArgs
): Promise<CommandResult<{ to: string; message_id?: string }>> {
  if (!args.to) {
    throw new CliError('MISSING_TO', '--to is required');
  }

  if (!args.message) {
    throw new CliError('MISSING_MESSAGE', '--message is required');
  }

  if (!validatePhone(args.to)) {
    throw new CliError('INVALID_PHONE', 'Invalid phone number format');
  }

  const response = await client.sendMessage(args.to, args.message, args.reply_to);

  if (response.code !== 'SUCCESS') {
    throw new CliError('SEND_FAILED', response.message, { details: response });
  }

  return {
    ok: true,
    command: 'send',
    data: {
      to: args.to.trim(),
      message_id: response.results?.message_id
    },
    human: [
      `📤 Message sent to ${args.to.trim()}`,
      ...(response.results?.message_id ? [`Message ID: ${response.results.message_id}`] : [])
    ]
  };
}
