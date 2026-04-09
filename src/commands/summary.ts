import type { GowaClient } from '../gowa-client.js';
import type { Database } from '../database.js';
import type { CommandResult } from '../output.js';
import { CliError } from '../output.js';
import { upsertSeenContact } from '../contact-store.js';
import { formatTimestamp, truncate } from '../utils.js';

export interface SummaryCommandArgs {
  group: string;
  limit?: number;
}

export async function summaryCommand(
  client: GowaClient,
  db: Database,
  args: SummaryCommandArgs
): Promise<CommandResult<{ group: string; group_jid: string; sender_stats: Array<{ sender: string; count: number }>; messages: unknown[] }>> {
  if (!args.group) {
    throw new CliError('MISSING_GROUP', '--group is required');
  }

  const groups = await client.listGroups();
  const matchingGroup = groups.find((group) =>
    group.name.toLowerCase() === args.group.toLowerCase() ||
    group.name.toLowerCase().includes(args.group.toLowerCase())
  );

  if (!matchingGroup) {
    throw new CliError('GROUP_NOT_FOUND', `Group "${args.group}" not found`);
  }

  const limit = args.limit || 50;
  const response = await client.getChatMessages(matchingGroup.jid, { limit });
  const messages = response.results?.data || [];

  const senderCounts = new Map<string, number>();
  for (const message of messages) {
    senderCounts.set(message.sender, (senderCounts.get(message.sender) || 0) + 1);

    db.saveMessage({
      message_id: message.id,
      chat_jid: matchingGroup.jid,
      sender_jid: message.sender,
      sender_name: message.from_name,
      message: message.content,
      timestamp: message.timestamp,
      is_group: true,
      group_name: matchingGroup.name,
      is_read: true,
      media_type: message.isMedia ? 'media' : undefined
    });

    upsertSeenContact(db, {
      jid: message.sender,
      phone: message.sender.replace(/@.+$/, ''),
      name: message.from_name,
      source: 'group'
    });
  }

  const sender_stats = Array.from(senderCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([sender, count]) => ({
      sender,
      count
    }));

  return {
    ok: true,
    command: 'summary',
    data: {
      group: matchingGroup.name,
      group_jid: matchingGroup.jid,
      sender_stats,
      messages
    },
    human: [
      `📊 Group summary for ${matchingGroup.name}`,
      `Messages analyzed: ${messages.length}`,
      ...sender_stats.slice(0, 10).map((entry) => `${entry.sender}: ${entry.count}`),
      ...messages.slice(0, 10).map((msg) => `${formatTimestamp(msg.timestamp)} | ${msg.from_name || msg.sender}: ${truncate(msg.content || '[Media/Other]', 50)}`)
    ]
  };
}
