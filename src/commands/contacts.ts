import type { Database } from '../database.js';
import type { GowaClient } from '../gowa-client.js';
import type { CommandResult } from '../output.js';
import { CliError } from '../output.js';
import { applyEnrichment, upsertContactFromList } from '../contact-store.js';
import { formatPhoneNumber, normalizePhone, validatePhone } from '../utils.js';

export interface ContactsListArgs {
  query?: string;
  limit?: number;
  json?: boolean;
}

export interface ContactsSaveArgs {
  phone: string;
  name: string;
  enrich?: boolean;
  json?: boolean;
}

export interface ContactsGetArgs {
  phone: string;
  json?: boolean;
}

export async function contactsListCommand(
  db: Database,
  args: ContactsListArgs
): Promise<CommandResult<{ contacts: ReturnType<Database['listContacts']> }>> {
  const contacts = db.listContacts(args.query, args.limit || 50);
  return {
    ok: true,
    command: 'contacts list',
    data: {
      contacts
    },
    human: contacts.length
      ? contacts.map((contact) => `${contact.display_name} <${contact.phone || contact.jid}>`)
      : ['No contacts found.']
  };
}

export async function contactsSyncCommand(
  client: GowaClient,
  db: Database
): Promise<CommandResult<{ contacts_synced: number }>> {
  const contacts = await client.listContacts();
  for (const contact of contacts) {
    upsertContactFromList(db, contact);
  }
  db.setSyncState('contacts:last_sync_at', new Date().toISOString());

  return {
    ok: true,
    command: 'contacts sync',
    data: {
      contacts_synced: contacts.length
    },
    human: [`Synced ${contacts.length} contact(s).`]
  };
}

export async function contactsSaveCommand(
  client: Pick<GowaClient, 'checkUser' | 'getUserInfo'>,
  db: Database,
  args: ContactsSaveArgs
): Promise<CommandResult<{ contact: NonNullable<ReturnType<Database['getContactByPhone']>> }>> {
  if (!args.phone) {
    throw new CliError('MISSING_PHONE', '--phone is required');
  }
  if (!args.name) {
    throw new CliError('MISSING_NAME', '--name is required');
  }
  if (!validatePhone(args.phone)) {
    throw new CliError('INVALID_PHONE', 'Invalid phone number format');
  }

  const normalizedPhone = normalizePhone(args.phone);
  let checkResult = null;
  let info = null;
  if (args.enrich) {
    checkResult = await client.checkUser(normalizedPhone);
    info = await client.getUserInfo(normalizedPhone);
  }

  applyEnrichment(db, normalizedPhone, args.name, checkResult, info, 'manual');
  const contact = db.getContactByPhone(normalizedPhone);
  if (!contact) {
    throw new CliError('CONTACT_SAVE_FAILED', 'Failed to persist contact');
  }

  return {
    ok: true,
    command: 'contacts save',
    data: {
      contact
    },
    human: [`Saved contact ${contact.display_name} <${contact.phone || contact.jid}>`]
  };
}

export async function contactsGetCommand(
  client: Pick<GowaClient, 'checkUser' | 'getUserInfo'>,
  db: Database,
  args: ContactsGetArgs
): Promise<CommandResult<{ contact: NonNullable<ReturnType<Database['getContactByPhone']>> | NonNullable<ReturnType<Database['getContactByJid']>> }>> {
  if (!args.phone) {
    throw new CliError('MISSING_PHONE', '--phone is required');
  }

  const normalizedPhone = normalizePhone(args.phone);
  const jid = formatPhoneNumber(normalizedPhone);
  const existing = db.getContactByPhone(normalizedPhone) || db.getContactByJid(jid);
  if (existing) {
    return {
      ok: true,
      command: 'contacts get',
      data: {
        contact: existing
      },
      human: [`${existing.display_name} <${existing.phone || existing.jid}>`]
    };
  }

  const check = await client.checkUser(normalizedPhone);
  const info = check.is_on_whatsapp ? await client.getUserInfo(normalizedPhone) : null;
  applyEnrichment(db, normalizedPhone, undefined, check, info, 'lookup');
  const contact = db.getContactByPhone(normalizedPhone);

  if (!contact) {
    throw new CliError('CONTACT_NOT_FOUND', `No contact found for ${normalizedPhone}`);
  }

  return {
    ok: true,
    command: 'contacts get',
    data: {
      contact
    },
    human: [`${contact.display_name} <${contact.phone || contact.jid}>`]
  };
}
