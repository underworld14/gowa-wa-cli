import type { GowaClient } from '../gowa-client.js';
import type { Database } from '../database.js';
import { formatTimestamp, truncate } from '../utils.js';

export interface SummaryCommandArgs {
  group: string;
  limit?: number;
}

export async function summaryCommand(
  client: GowaClient,
  db: Database,
  args: SummaryCommandArgs
): Promise<void> {
  if (!args.group) {
    console.error('❌ Error: --group is required');
    console.log('Usage: wa-cli summary --group "Group Name" [--limit 50]');
    process.exit(1);
  }

  const limit = parseInt(String(args.limit || '50'), 10);

  try {
    console.log(`🔍 Finding group "${args.group}"...`);

    // List all groups
    const groups = await client.listGroups();
    
    // Find matching group (exact or partial match)
    const matchingGroup = groups.find(g => 
      g.name.toLowerCase() === args.group.toLowerCase() ||
      g.name.toLowerCase().includes(args.group.toLowerCase())
    );

    if (!matchingGroup) {
      console.error(`❌ Group "${args.group}" not found.`);
      console.log('\nAvailable groups:');
      for (const g of groups.slice(0, 10)) {
        console.log(`  • ${g.name}`);
      }
      if (groups.length > 10) {
        console.log(`  ... and ${groups.length - 10} more`);
      }
      process.exit(1);
    }

    console.log(`✅ Found group: ${matchingGroup.name}`);
    console.log(`   JID: ${matchingGroup.jid}\n`);

    // Get chat history for this group
    const response = await client.getChatHistory(matchingGroup.jid, limit);

    if (!response.results?.data || response.results.data.length === 0) {
      console.log('No messages in this group.');
      return;
    }

    const messages = response.results.data;
    
    // Generate summary
    console.log(`📊 Summary: Last ${messages.length} messages\n`);
    console.log('═'.repeat(60));
    console.log(`Group: ${matchingGroup.name}`);
    console.log(`Period: ${formatTimestamp(messages[messages.length - 1].timestamp)} - ${formatTimestamp(messages[0].timestamp)}`);
    console.log('═'.repeat(60));

    // Count messages by sender
    const senderStats = new Map<string, { count: number; name: string }>();
    
    for (const msg of messages) {
      const sender = msg.from;
      const name = msg.pushname || sender.split('@')[0];
      
      if (!senderStats.has(sender)) {
        senderStats.set(sender, { count: 0, name });
      }
      senderStats.get(sender)!.count++;
    }

    // Show sender stats
    console.log('\n📈 Message Count by Sender:');
    const sortedSenders = Array.from(senderStats.entries())
      .sort((a, b) => b[1].count - a[1].count);
    
    for (const [jid, stats] of sortedSenders.slice(0, 10)) {
      const bar = '█'.repeat(Math.min(stats.count, 20));
      console.log(`  ${stats.name.padEnd(15)} ${bar} ${stats.count}`);
    }

    // Show recent messages
    console.log('\n📝 Recent Messages:');
    console.log('─'.repeat(60));
    
    for (const msg of messages.slice(0, 10)) {
      const time = formatTimestamp(msg.timestamp);
      const sender = msg.pushname || msg.from.split('@')[0];
      const content = truncate(msg.message || '[Media/Other]', 40);
      
      console.log(`${time} | ${sender.padEnd(12)}: ${content}`);
    }

    console.log('\n' + '═'.repeat(60));

    // Save to database
    for (const msg of messages) {
      db.saveMessage({
        message_id: msg.message_id,
        chat_jid: matchingGroup.jid,
        sender_jid: msg.from,
        sender_name: msg.pushname,
        message: msg.message,
        timestamp: msg.timestamp,
        is_group: true,
        group_name: matchingGroup.name,
        is_read: true
      });
    }

    db.markChatAsRead(matchingGroup.jid);

  } catch (error) {
    console.error('❌ Error getting summary:', error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
