import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';

import {
  createConfigurationError,
  createPermissionError,
  createRateLimitError,
  createUnexpectedError,
} from '../src/errors/factories.js';
import { changeLanguage, initializeI18n, resetI18n } from '../src/i18n.js';

describe('Error Factories - i18n Integration', () => {
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    originalEnv = { ...process.env };
    delete process.env['LANGUAGE'];
    delete process.env['LANG'];
    resetI18n();
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('Language Switching', () => {
    it('should use correct language when language is switched', () => {
      initializeI18n('en');
      const errorEn = createConfigurationError('field1', 'value1');
      expect(errorEn.message).toContain('Invalid configuration field');

      changeLanguage('ja');
      const errorJa = createConfigurationError('field2', 'value2');
      expect(errorJa.message).toContain('設定フィールドが無効です');
    });
  });

  describe('All Error Factory Functions', () => {
    beforeEach(() => {
      initializeI18n('en');
    });

    it('createPermissionError - should work with translation', () => {
      const error = createPermissionError('write');
      expect(error.type).toBe('PermissionError');
      expect(error.required).toBe('write');
      expect(error.message).toContain('Permission denied');
    });

    it('createRateLimitError - should work with translation', () => {
      const error = createRateLimitError(3600);
      expect(error.type).toBe('RateLimitError');
      expect(error.retryAfter).toBe(3600);
      expect(error.message).toContain('Rate limit exceeded');
    });

    it('createUnexpectedError - should work with translation', () => {
      const originalError = new Error('Original error');
      const error = createUnexpectedError(originalError);
      expect(error.type).toBe('UnexpectedError');
      expect(error.originalError).toBe(originalError);
      expect(error.message).toContain('Unexpected');
    });
  });
});
