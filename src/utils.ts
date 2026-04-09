export type ParsedArgs = {
  [key: string]: string | boolean | number | string[] | undefined;
};

export function parseArgs(args: string[]): ParsedArgs {
  const result: ParsedArgs = { _: [] };

  const assignValue = (key: string, value: string | boolean) => {
    result[key] = value;
    const normalized = key.replace(/-/g, '_');
    if (normalized !== key) {
      result[normalized] = value;
    }
  };
  
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (!arg) {
      continue;
    }
    
    if (arg.startsWith('--')) {
      if (arg.includes('=')) {
        const [key, ...rest] = arg.slice(2).split('=');
        if (key) {
          assignValue(key, rest.join('='));
        }
        continue;
      }

      const key = arg.slice(2);
      const nextArg = args[i + 1];
      
      if (nextArg && !nextArg.startsWith('--')) {
        assignValue(key, nextArg);
        i++; // Skip next argument
      } else {
        assignValue(key, true);
      }
    } else if (arg.startsWith('-')) {
      const key = arg.slice(1);
      const nextArg = args[i + 1];
      
      if (nextArg && !nextArg.startsWith('-')) {
        assignValue(key, nextArg);
        i++;
      } else {
        assignValue(key, true);
      }
    } else {
      (result._ as string[]).push(arg);
    }
  }
  
  return result;
}

export function formatPhoneNumber(phone: string): string {
  // Remove any whitespace
  phone = phone.trim();
  
  // If already in JID format, return as is
  if (phone.includes('@')) {
    return phone;
  }
  
  // Remove any non-numeric characters
  phone = phone.replace(/\D/g, '');
  
  // Add JID suffix
  return `${phone}@s.whatsapp.net`;
}

export function validatePhone(phone: string): boolean {
  // Basic validation - should be numeric and reasonable length
  const numeric = phone.replace(/\D/g, '');
  return numeric.length >= 10 && numeric.length <= 15;
}

export function formatTimestamp(timestamp: number): string {
  const date = new Date(timestamp * 1000);
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function truncate(text: string, maxLength: number): string {
  if (!text) return '';
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength - 3) + '...';
}

export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '');
}

export function isGroupJid(jid: string): boolean {
  return jid.endsWith('@g.us');
}
