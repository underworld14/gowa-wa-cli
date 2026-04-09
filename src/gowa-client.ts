export interface SendMessageResponse {
  status?: number;
  code: string;
  message: string;
  results?: {
    message_id?: string;
    status?: string;
  };
}

export interface ChatMessage {
  id: string;
  sender: string;
  fromMe: boolean;
  content?: string;
  timestamp: number;
  isMedia?: boolean;
  from_name?: string;
}

export interface ChatHistoryResponse {
  status?: number;
  code?: string;
  message?: string;
  results?: {
    data: ChatMessage[];
  };
}

export interface GroupInfo {
  jid: string;
  name: string;
  participants?: string[];
}

export interface ChatInfo {
  jid: string;
  name?: string;
  unread_count?: number;
  last_message?: string;
  last_message_time?: number | string;
  is_group?: boolean;
}

export interface ContactInfo {
  id?: string;
  jid: string;
  phone?: string;
  name?: string;
}

export interface UserInfo {
  verified_name?: string;
  status?: string;
  picture_id?: string;
}

export interface UserCheckResult {
  is_on_whatsapp: boolean;
}

export interface StatusResponse {
  status?: number;
  code: string;
  message: string;
  results?: {
    is_connected: boolean;
    is_logged_in: boolean;
    device_id?: string;
  };
}

export interface DeviceInfo {
  id: string;
  state?: string;
  phone_number?: string;
  display_name?: string;
  jid?: string;
  created_at?: string;
}

export interface DeviceLoginInfo {
  device_id?: string;
  qr_duration?: number;
  qr_link?: string;
  qrCode?: string;
}

export interface DeviceStatusInfo {
  device_id: string;
  is_connected: boolean;
  is_logged_in: boolean;
}

export interface PairCodeInfo {
  pair_code?: string;
}

type ChatQuery = {
  limit?: number;
  offset?: number;
  search?: string;
  hasMedia?: boolean;
};

type MessageQuery = {
  limit?: number;
  mediaOnly?: boolean;
  search?: string;
  startTime?: string;
  endTime?: string;
};

export class GowaClient {
  private baseUrl: string;
  private auth?: { username: string; password: string };
  private deviceId?: string;

  constructor(baseUrl: string, username?: string, password?: string, deviceId?: string) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.deviceId = deviceId;
    if (username && password) {
      this.auth = { username, password };
    }
  }

  private buildUrl(path: string): string {
    return `${this.baseUrl}${path}`;
  }

  private getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };

    if (this.auth) {
      headers.Authorization = `Basic ${Buffer.from(
        `${this.auth.username}:${this.auth.password}`
      ).toString('base64')}`;
    }

    if (this.deviceId) {
      headers['X-Device-Id'] = this.deviceId;
    }

    return headers;
  }

  formatPhoneToJid(phone: string): string {
    if (phone.includes('@')) {
      return phone;
    }
    return `${phone.replace(/\D/g, '')}@s.whatsapp.net`;
  }

  buildChatsUrl(query: ChatQuery = {}): string {
    const url = new URL(this.buildUrl('/chats'));
    if (query.limit) url.searchParams.set('limit', String(query.limit));
    if (query.offset) url.searchParams.set('offset', String(query.offset));
    if (query.search) url.searchParams.set('search', query.search);
    if (query.hasMedia) url.searchParams.set('has_media', 'true');
    return url.toString();
  }

  buildChatMessagesUrl(chatId: string, query: MessageQuery = {}): string {
    const jid = this.formatPhoneToJid(chatId);
    const url = new URL(this.buildUrl(`/chat/${jid}/messages`));
    if (query.limit) url.searchParams.set('limit', String(query.limit));
    if (query.mediaOnly) url.searchParams.set('media_only', 'true');
    if (query.search) url.searchParams.set('search', query.search);
    if (query.startTime) url.searchParams.set('start_time', query.startTime);
    if (query.endTime) url.searchParams.set('end_time', query.endTime);
    return url.toString();
  }

  buildDeviceLoginUrl(deviceId: string): string {
    return this.buildUrl(`/devices/${encodeURIComponent(deviceId)}/login`);
  }

  buildDeviceStatusUrl(deviceId: string): string {
    return this.buildUrl(`/devices/${encodeURIComponent(deviceId)}/status`);
  }

  private async request<T>(url: string, init?: RequestInit): Promise<T> {
    const mergedHeaders = {
      ...this.getHeaders(),
      ...(init?.headers as Record<string, string> | undefined)
    };
    const response = await fetch(url, {
      ...init,
      headers: mergedHeaders
    });

    if (!response.ok) {
      throw new Error(`GOWA request failed (${response.status}): ${await response.text()}`);
    }

    return response.json() as Promise<T>;
  }

  async checkStatus(): Promise<StatusResponse> {
    return this.request<StatusResponse>(this.buildUrl('/app/status'));
  }

  async createDevice(deviceId?: string): Promise<DeviceInfo> {
    const data = await this.request<Record<string, any>>(this.buildUrl('/devices'), {
      method: 'POST',
      body: JSON.stringify(deviceId ? { device_id: deviceId } : {})
    });

    const device = data.results || data.device || data;
    return {
      id: device.id || device.device_id || deviceId || 'primary-device',
      state: device.state,
      phone_number: device.phone_number,
      display_name: device.display_name,
      jid: device.jid,
      created_at: device.created_at
    };
  }

  async startDeviceLogin(deviceId: string): Promise<DeviceLoginInfo> {
    const data = await this.request<Record<string, any>>(this.buildDeviceLoginUrl(deviceId));
    const login = data.results || data;
    return {
      device_id: login.device_id || deviceId,
      qr_duration: login.qr_duration,
      qr_link: login.qr_link,
      qrCode: login.qrCode || login.qr_code
    };
  }

  async startAppLogin(deviceId: string): Promise<DeviceLoginInfo> {
    const headers = this.getHeaders();
    delete headers['X-Device-Id'];
    const url = new URL(this.buildUrl('/app/login'));
    url.searchParams.set('device_id', deviceId);
    const data = await this.request<Record<string, any>>(url.toString(), {
      headers
    });
    const login = data.results || data;
    return {
      device_id: login.device_id,
      qr_duration: login.qr_duration,
      qr_link: login.qr_link,
      qrCode: login.qrCode || login.qr_code
    };
  }

  async generatePairingCode(deviceId: string, phone: string): Promise<PairCodeInfo> {
    const url = new URL(this.buildUrl(`/devices/${encodeURIComponent(deviceId)}/login/code`));
    url.searchParams.set('phone', phone.replace(/\D/g, ''));
    const data = await this.request<Record<string, any>>(url.toString(), {
      method: 'POST'
    });
    const pair = data.results || data;
    return {
      pair_code: pair.pair_code
    };
  }

  async getDeviceStatus(deviceId: string): Promise<DeviceStatusInfo> {
    const data = await this.request<Record<string, any>>(this.buildDeviceStatusUrl(deviceId));
    const status = data.results || data;
    return {
      device_id: status.device_id || deviceId,
      is_connected: Boolean(status.is_connected),
      is_logged_in: Boolean(status.is_logged_in)
    };
  }

  async logoutDevice(deviceId: string): Promise<SendMessageResponse> {
    return this.request<SendMessageResponse>(
      this.buildUrl(`/devices/${encodeURIComponent(deviceId)}/logout`),
      { method: 'POST' }
    );
  }

  async sendMessage(phone: string, message: string, replyTo?: string): Promise<SendMessageResponse> {
    const body: Record<string, unknown> = {
      phone: this.formatPhoneToJid(phone),
      message
    };

    if (replyTo) {
      body.reply_message_id = replyTo;
    }

    return this.request<SendMessageResponse>(this.buildUrl('/send/message'), {
      method: 'POST',
      body: JSON.stringify(body)
    });
  }

  async getChatMessages(chatId: string, query: MessageQuery = {}): Promise<ChatHistoryResponse> {
    const data = await this.request<Record<string, any>>(this.buildChatMessagesUrl(chatId, query));
    const rawMessages = data.results?.data || data.data || [];

    return {
      code: data.code,
      message: data.message,
      results: {
        data: rawMessages.map((item: Record<string, any>) => ({
          id: item.id || item.message_id,
          sender: item.sender || item.sender_jid || item.from,
          fromMe: Boolean(item.fromMe ?? item.from_me ?? item.is_from_me),
          content: item.content ?? item.message,
          timestamp: typeof item.timestamp === 'string'
            ? Math.floor(new Date(item.timestamp).getTime() / 1000)
            : Number(item.timestamp || 0),
          isMedia: Boolean(item.isMedia ?? item.is_media ?? item.media_type),
          from_name: item.from_name || item.pushname
        }))
      }
    };
  }

  async listGroups(): Promise<GroupInfo[]> {
    const data = await this.request<Record<string, any>>(this.buildUrl('/user/my/groups'));
    const rawGroups = data.results?.data || data.results?.groups || data.groups || data.results || [];
    return rawGroups.map((item: Record<string, any>) => ({
      jid: item.jid || item.id || item.group_id,
      name: item.name || item.subject || item.push_name
    }));
  }

  async getGroupInfo(groupJid: string): Promise<GroupInfo | null> {
    const url = new URL(this.buildUrl('/group/info'));
    url.searchParams.set('group_id', groupJid);
    const data = await this.request<Record<string, any>>(url.toString());
    const group = data.results || data.group || data;
    if (!group) {
      return null;
    }

    return {
      jid: group.jid || group.id || group.group_id || groupJid,
      name: group.name || group.subject || groupJid,
      participants: group.participants
    };
  }

  async listChats(query: ChatQuery = {}): Promise<ChatInfo[]> {
    const data = await this.request<Record<string, any>>(this.buildChatsUrl(query));
    const rawChats = data.results?.data || data.chats || data.results || [];

    return rawChats.map((item: Record<string, any>) => ({
      jid: item.jid || item.id || item.chat_id,
      name: item.name || item.contact_name,
      unread_count: Number(item.unread_count ?? item.unread ?? 0),
      last_message: item.last_message || item.content,
      last_message_time: item.last_message_time || item.timestamp,
      is_group: String(item.jid || item.id || item.chat_id || '').includes('@g.us')
    }));
  }

  async listContacts(): Promise<ContactInfo[]> {
    const data = await this.request<Record<string, any>>(this.buildUrl('/user/my/contacts'));
    const rawContacts = data.results?.data || data.results?.contacts || data.contacts || data.results || [];

    return rawContacts.map((item: Record<string, any>) => {
      const rawId = item.jid || item.id || item.phone || '';
      const jid = rawId.includes('@') ? rawId : this.formatPhoneToJid(rawId);
      return {
        id: rawId,
        jid,
        phone: item.phone || rawId.replace(/@.+$/, ''),
        name: item.name || item.push_name || item.pushName || item.verified_name
      };
    });
  }

  async checkUser(phone: string): Promise<UserCheckResult> {
    const url = new URL(this.buildUrl('/user/check'));
    url.searchParams.set('phone', phone.replace(/\D/g, ''));
    const data = await this.request<Record<string, any>>(url.toString());
    return {
      is_on_whatsapp: Boolean(data.results?.is_on_whatsapp ?? data.is_on_whatsapp)
    };
  }

  async getUserInfo(phone: string): Promise<UserInfo> {
    const url = new URL(this.buildUrl('/user/info'));
    url.searchParams.set('phone', this.formatPhoneToJid(phone));
    const data = await this.request<Record<string, any>>(url.toString());
    const info = data.results || data.userInfo || {};
    return {
      verified_name: info.verified_name || info.verifiedName || info.pushName,
      status: info.status,
      picture_id: info.picture_id || info.pictureId
    };
  }
}
