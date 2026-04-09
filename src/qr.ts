import { mkdirSync } from 'fs';
import { dirname, extname } from 'path';
import { Jimp } from 'jimp';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import qrcode from 'qrcode-terminal';

export type QrImageFormat = 'png' | 'jpg';

export async function fetchQrImage(url: string): Promise<Buffer> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch QR image (${response.status})`);
  }

  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

export async function encodeQrTextAsPng(qrText: string): Promise<Buffer> {
  return QRCode.toBuffer(qrText, { type: 'png', margin: 1 });
}

export async function saveQrImage(
  buffer: Buffer,
  outputPath: string,
  format: QrImageFormat = 'png'
): Promise<string> {
  mkdirSync(dirname(outputPath), { recursive: true });

  if (format === 'png') {
    await Bun.write(outputPath, buffer);
    return outputPath;
  }

  const image = await Jimp.fromBuffer(buffer);
  const jpeg = await image.getBuffer('image/jpeg', {
    quality: 90
  } as never);
  await Bun.write(outputPath, jpeg);
  return outputPath;
}

export async function decodeQrTextFromImage(buffer: Buffer): Promise<string | null> {
  const image = await Jimp.fromBuffer(buffer);
  const data = new Uint8ClampedArray(image.bitmap.data);
  const decoded = jsQR(data, image.bitmap.width, image.bitmap.height);
  return decoded?.data || null;
}

export async function renderTerminalQr(qrText: string): Promise<string> {
  return new Promise((resolve) => {
    qrcode.generate(qrText, { small: true }, (output) => {
      resolve(output);
    });
  });
}

export function ensureQrExtension(filePath: string, format: QrImageFormat): string {
  const expected = format === 'jpg' ? '.jpg' : '.png';
  return extname(filePath).toLowerCase() === expected ? filePath : `${filePath}${expected}`;
}
