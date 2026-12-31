import { describe, expect, it } from 'vite-plus/test';

import { parseBooleanStrict, parseSizeThresholds } from '../src/parsers/action-input-parsers';

describe('Selective Label Enabling - Input Parsing', () => {
  describe('parseBooleanStrict', () => {
    it('should parse valid true values', () => {
      const trueValues = ['true', 'TRUE', 'True', '1', 'yes', 'YES', 'on', 'ON', ' true '];
      for (const value of trueValues) {
        const result = parseBooleanStrict(value);
        expect(result.isOk()).toBe(true);
        if (result.isOk()) {
          expect(result.value).toBe(true);
        }
      }
    });

    it('should parse valid false values', () => {
      const falseValues = ['false', 'FALSE', 'False', '0', 'no', 'NO', 'off', 'OFF', ' false '];
      for (const value of falseValues) {
        const result = parseBooleanStrict(value);
        expect(result.isOk()).toBe(true);
        if (result.isOk()) {
          expect(result.value).toBe(false);
        }
      }
    });

    it('should reject unknown values with ConfigurationError', () => {
      const invalidValues = ['invalid', 'maybe', 'sometimes', '', 'truee', '2'];
      for (const value of invalidValues) {
        const result = parseBooleanStrict(value);
        expect(result.isErr()).toBe(true);
        if (result.isErr()) {
          expect(result.error.type).toBe('ConfigurationError');
          expect(result.error.message).toContain('Invalid boolean value');
        }
      }
    });
  });

  describe('parseSizeThresholds', () => {
    it('should reject negative values', () => {
      const json = '{"small": -10, "medium": 500, "large": 1000, "xlarge": 3000}';
      const result = parseSizeThresholds(json);
      expect(result.isErr()).toBe(true);
    });

    it('should reject invalid ordering (medium >= large)', () => {
      const json = '{"small": 100, "medium": 1000, "large": 500, "xlarge": 3000}';
      const result = parseSizeThresholds(json);
      expect(result.isErr()).toBe(true);
    });

    it('should reject invalid ordering (large >= xlarge)', () => {
      const json = '{"small": 100, "medium": 500, "large": 3000, "xlarge": 1000}';
      const result = parseSizeThresholds(json);
      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error.message).toContain('large');
        expect(result.error.message).toContain('xlarge');
      }
    });
  });
});
