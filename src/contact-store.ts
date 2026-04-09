import type { Database } from './database.js';
import type { ContactInfo, UserCheckResult, UserInfo } from './gowa-client.js';
import { formatPhoneNumber, normalizePhone } from './utils.js';

export interface SeenContactInput {
  jid?: string;
  phone?: string;
  name?: string;
  verified_name?: string;
  status?: string;
  source: string;
  is_whatsapp_user?: boolean;
  custom_name?: string;
  synced?: boolean;
}

export function upsertSeenContact(db: Database, input: SeenContactInput): void {
  const phone = input.phone ? normalizePhone(input.phone) : undefined;
  const jid = input.jid || (phone ? formatPhoneNumber(phone) : undefined);

  if (!jid) {
    return;
  }

  const timestamp = new Date().toISOString();
  db.upsertContact({
    jid,
    phone: phone || jid.replace(/@.+$/, ''),
    custom_name: input.custom_name,
    push_name: input.name,
    verified_name: input.verified_name,
    status: input.status,
    source: input.source,
    is_whatsapp_user: input.is_whatsapp_user,
    last_seen_at: timestamp,
    last_synced_at: input.synced ? timestamp : undefined
  });
}

export function upsertContactFromList(db: Database, contact: ContactInfo): void {
  upsertSeenContact(db, {
    jid: contact.jid,
    phone: contact.phone,
    name: contact.name,
    source: 'sync',
    is_whatsapp_user: true,
    synced: true
  });
}

export function applyEnrichment(
  db: Database,
  phone: string,
  name: string | undefined,
  check: UserCheckResult | null,
  info: UserInfo | null,
  source: string
): void {
  upsertSeenContact(db, {
    phone,
    custom_name: name,
    verified_name: info?.verified_name,
    status: info?.status,
    source,
    is_whatsapp_user: check?.is_on_whatsapp ?? false,
    synced: Boolean(check || info)
  });
}
