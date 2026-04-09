import { describe, it } from 'node:test';
import assert from 'node:assert';
import { parseArgs, formatPhoneNumber, validatePhone } from './utils.js';

describe('Utils', () => {
  describe('parseArgs', () => {
    it('should parse string arguments', () => {
      const args = ['--to', '628123', '--message', 'Hello'];
      const parsed = parseArgs(args);
      assert.strictEqual(parsed.to, '628123');
      assert.strictEqual(parsed.message, 'Hello');
    });

    it('should parse number arguments', () => {
      const args = ['--limit', '50'];
      const parsed = parseArgs(args);
      assert.strictEqual(parsed.limit, '50');
    });

    it('should handle boolean flags', () => {
      const args = ['--daemon'];
      const parsed = parseArgs(args);
      assert.strictEqual(parsed.daemon, true);
    });

    it('should alias kebab-case flags to underscore keys', () => {
      const args = ['--device-id', 'primary-device'];
      const parsed = parseArgs(args);
      assert.strictEqual(parsed['device-id'], 'primary-device');
      assert.strictEqual(parsed.device_id, 'primary-device');
    });
  });

  describe('formatPhoneNumber', () => {
    it('should add @s.whatsapp.net if missing', () => {
      const result = formatPhoneNumber('628123456789');
      assert.strictEqual(result, '628123456789@s.whatsapp.net');
    });

    it('should keep JID format if present', () => {
      const result = formatPhoneNumber('628123456789@s.whatsapp.net');
      assert.strictEqual(result, '628123456789@s.whatsapp.net');
    });
  });

  describe('validatePhone', () => {
    it('should validate correct phone number', () => {
      assert.strictEqual(validatePhone('628123456789'), true);
    });

    it('should reject invalid phone number', () => {
      assert.strictEqual(validatePhone('abc123'), false);
    });
  });
});
