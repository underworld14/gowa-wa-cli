import type { Config } from './config';

export interface SendMessageRequest {
  phone: string;
  message: string;
  reply_to?: string;
}

export interface SendMessageResponse {
  status: number;
  code: string;
  message: string;
  results?: {
    message_id: string;
  };
}

export interface ChatHistoryResponse {
  status: number;
  code: string;
  message: string;
  results?: {
    data: Array<{
      message_id: string;
      from: string;
      pushname?: string;
      message: string;
      timestamp: number;
      type?: string;
    }>;
  };
}

export interface GroupInfo {
  jid: string;
  name: string;
  participants?: string[];
}

export interface StatusResponse {
  status: number;
  code: string;
  message: string;
  results?: {
    is_connected: boolean;
    is_logged_in: boolean;
    device_id?: string;
  };
}

export class GowaClient {
  private baseUrl: string;
  private auth?: { username: string; password: string };

  constructor(baseUrl: string, username?: string, password?: string) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    if (username && password) {
      this.auth = { username, password };
    }
  }

  private buildUrl(path: string): string {
    return `${this.baseUrl}${path}`;
  }

  private getHeaders(): HeadersInit {
    const headers: HeadersInit = {
      'Content-Type': 'application/json'
    };

    if (this.auth) {
      const credentials = Buffer.from(`${this.auth.username}:${this.auth.password}`).toString('base64');
      headers['Authorization'] = `Basic ${credentials}`;
    }

    return headers;
  }

  formatPhoneToJid(phone: string): string {
    if (phone.includes('@')) {
      return phone;
    }
    return `${phone}@s.whatsapp.net`;
  }

  async checkStatus(): Promise<StatusResponse> {
    const response = await fetch(this.buildUrl('/app/status'), {
      method: 'GET',
      headers: this.getHeaders()
    });

    if (!response.ok) {
      throw new Error(`Failed to check status: ${response.statusText}`);
    }

    return response.json();
  }

  async sendMessage(phone: string, message: string, replyTo?: string): Promise<SendMessageResponse> {
    const jid = this.formatPhoneToJid(phone);
    
    const body: Record<string, string> = {
      phone: jid,
      message
    };

    if (replyTo) {
      body.reply_to = replyTo;
    }

    const response = await fetch(this.buildUrl('/send/message'), {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(body)
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Failed to send message: ${error}`);
    }

    return response.json();
  }

  async getChatHistory(phone: string, limit: number = 50): Promise<ChatHistoryResponse> {
    const jid = this.formatPhoneToJid(phone);
    const url = new URL(this.buildUrl('/chat/history'));
    url.searchParams.append('phone', jid);
    url.searchParams.append('limit', limit.toString());

    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: this.getHeaders()
    });

    if (!response.ok) {
      throw new Error(`Failed to get chat history: ${response.statusText}`);
    }

    return response.json();
  }

  async listGroups(): Promise<GroupInfo[]> {
    const response = await fetch(this.buildUrl('/group/list'), {
      method: 'GET',
      headers: this.getHeaders()
    });

    if (!response.ok) {
      throw new Error(`Failed to list groups: ${response.statusText}`);
    }

    const data = await response.json();
    return data.results?.data || [];
  }

  async getGroupInfo(groupJid: string): Promise<GroupInfo | null> {
    const response = await fetch(this.buildUrl('/group/info'), {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ group_jid: groupJid })
    });

    if (!response.ok) {
      return null;
    }

    const data = await response.json();
    return data.results;
  }

  async listChats(): Promise<Array<{ jid: string; name?: string; unread?: number }>> {
    const response = await fetch(this.buildUrl('/chat/list'), {
      method: 'GET',
      headers: this.getHeaders()
    });

    if (!response.ok) {
      throw new Error(`Failed to list chats: ${response.statusText}`);
    }

    const data = await response.json();
    return data.results?.data || [];
  }
}
