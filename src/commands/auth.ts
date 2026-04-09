import { join } from 'path';
import type { Config } from '../config.js';
import { saveConfig } from '../config.js';
import type {
  DeviceInfo,
  DeviceLoginInfo,
  DeviceStatusInfo,
  GowaClient,
  PairCodeInfo
} from '../gowa-client.js';
import type { CommandResult } from '../output.js';
import { CliError } from '../output.js';
import {
  decodeQrTextFromImage,
  encodeQrTextAsPng,
  ensureQrExtension,
  fetchQrImage,
  renderTerminalQr,
  saveQrImage,
  type QrImageFormat
} from '../qr.js';
import { normalizePhone } from '../utils.js';

export interface AuthInitArgs {
  configPath: string;
  deviceId?: string;
}

export interface AuthLoginArgs {
  deviceId?: string;
  save?: string;
  format?: QrImageFormat;
  terminal?: boolean;
}

export interface AuthPairArgs {
  deviceId?: string;
  phone: string;
}

export interface AuthStatusArgs {
  deviceId?: string;
}

export interface AuthLogoutArgs {
  deviceId?: string;
}

type AuthQrHelpers = {
  fetchQrImage: typeof fetchQrImage;
  saveQrImage: typeof saveQrImage;
  renderTerminalQrFromImage: (buffer: Buffer) => Promise<string | undefined>;
  encodeQrTextAsPng: typeof encodeQrTextAsPng;
};

const defaultQrHelpers: AuthQrHelpers = {
  fetchQrImage,
  saveQrImage,
  renderTerminalQrFromImage: async (buffer: Buffer) => {
    const qrText = await decodeQrTextFromImage(buffer);
    return qrText ? renderTerminalQr(qrText) : undefined;
  },
  encodeQrTextAsPng
};

function resolveDeviceId(config: Config, override?: string): string {
  const deviceId = override || config.gowa.deviceId;
  if (!deviceId) {
    throw new CliError('MISSING_DEVICE_ID', 'No primary device configured. Run `gowa-cli auth init` first.');
  }
  return deviceId;
}

function persistDeviceId(config: Config, configPath: string, deviceId: string): void {
  const next = structuredClone(config);
  next.gowa.deviceId = deviceId;
  saveConfig(configPath, next);
}

function resolveQrLink(baseUrl: string, qrLink: string): string {
  return new URL(qrLink, `${baseUrl.replace(/\/$/, '')}/`).toString();
}

export async function authInitCommand(
  client: Pick<GowaClient, 'createDevice'>,
  config: Config,
  args: AuthInitArgs
): Promise<CommandResult<{ device: DeviceInfo }>> {
  const deviceId = args.deviceId || config.gowa.deviceId || 'primary-device';
  const device = await client.createDevice(deviceId);
  persistDeviceId(config, args.configPath, device.id);

  return {
    ok: true,
    command: 'auth init',
    data: {
      device
    },
    human: [
      `Initialized primary device ${device.id}`,
      `State: ${device.state || 'unknown'}`
    ]
  };
}

function shouldFallbackToAppLogin(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return message.includes('device login per ID is not implemented yet');
}

export async function authLoginCommand(
  client: Pick<GowaClient, 'startDeviceLogin' | 'startAppLogin'>,
  config: Config,
  args: AuthLoginArgs,
  helpers: AuthQrHelpers = defaultQrHelpers
): Promise<CommandResult<{
  device_id: string;
  qr_link?: string;
  saved_path?: string;
  expires_in?: number;
  terminal_qr?: string;
}>> {
  const deviceId = resolveDeviceId(config, args.deviceId);
  let login: DeviceLoginInfo;
  try {
    login = await client.startDeviceLogin(deviceId) as DeviceLoginInfo;
  } catch (error) {
    if (!shouldFallbackToAppLogin(error)) {
      throw error;
    }
    login = await client.startAppLogin(deviceId) as DeviceLoginInfo;
  }
  const format = args.format || 'png';
  const savePath = ensureQrExtension(
    args.save || join(config.app.dataDir, 'auth', `${deviceId}-login`),
    format
  );

  let qrBuffer: Buffer | undefined;
  let resolvedQrLink: string | undefined;
  if (login.qr_link) {
    resolvedQrLink = resolveQrLink(config.gowa.url, login.qr_link);
    qrBuffer = await helpers.fetchQrImage(resolvedQrLink);
  } else if (login.qrCode) {
    qrBuffer = await helpers.encodeQrTextAsPng(login.qrCode);
  } else {
    throw new CliError('AUTH_QR_UNAVAILABLE', 'GOWA did not return a QR code or QR image link');
  }

  const savedPath = await helpers.saveQrImage(qrBuffer, savePath, format);
  const terminalEnabled = args.terminal ?? true;
  const terminalQr = terminalEnabled ? await helpers.renderTerminalQrFromImage(qrBuffer) : undefined;

  const human = [
    `QR login ready for device ${deviceId}`,
    `Saved QR: ${savedPath}`,
    ...(resolvedQrLink ? [`QR URL: ${resolvedQrLink}`] : []),
    ...(login.qr_duration ? [`Expires in: ${login.qr_duration}s`] : [])
  ];

  if (terminalQr) {
    human.push('', terminalQr);
  } else if (terminalEnabled) {
    human.push('Terminal QR unavailable; use the saved PNG/JPG or qr_link instead.');
  }

  return {
    ok: true,
    command: 'auth login',
    data: {
      device_id: deviceId,
      qr_link: resolvedQrLink,
      saved_path: savedPath,
      expires_in: login.qr_duration,
      terminal_qr: terminalQr
    },
    human
  };
}

export async function authPairCommand(
  client: Pick<GowaClient, 'generatePairingCode'>,
  config: Config,
  args: AuthPairArgs
): Promise<CommandResult<{ device_id: string; phone: string; pair_code?: string }>> {
  if (!args.phone) {
    throw new CliError('MISSING_PHONE', '--phone is required');
  }

  const phone = normalizePhone(args.phone);
  if (!phone) {
    throw new CliError('INVALID_PHONE', 'Invalid phone number format');
  }

  const deviceId = resolveDeviceId(config, args.deviceId);
  const pair = await client.generatePairingCode(deviceId, phone) as PairCodeInfo;

  return {
    ok: true,
    command: 'auth pair',
    data: {
      device_id: deviceId,
      phone,
      pair_code: pair.pair_code
    },
    human: [
      `Pairing code for ${deviceId}: ${pair.pair_code || '(not provided)'}`
    ]
  };
}

export async function authStatusCommand(
  client: Pick<GowaClient, 'getDeviceStatus'>,
  config: Config,
  args: AuthStatusArgs = {}
): Promise<CommandResult<DeviceStatusInfo>> {
  const deviceId = resolveDeviceId(config, args.deviceId);
  const status = await client.getDeviceStatus(deviceId) as DeviceStatusInfo;

  return {
    ok: true,
    command: 'auth status',
    data: status,
    human: [
      `Device: ${status.device_id}`,
      `Connected: ${status.is_connected}`,
      `Logged in: ${status.is_logged_in}`
    ]
  };
}

export async function authLogoutCommand(
  client: Pick<GowaClient, 'logoutDevice'>,
  config: Config,
  args: AuthLogoutArgs = {}
): Promise<CommandResult<{ device_id: string }>> {
  const deviceId = resolveDeviceId(config, args.deviceId);
  await client.logoutDevice(deviceId);

  return {
    ok: true,
    command: 'auth logout',
    data: {
      device_id: deviceId
    },
    human: [`Logged out device ${deviceId}`]
  };
}
