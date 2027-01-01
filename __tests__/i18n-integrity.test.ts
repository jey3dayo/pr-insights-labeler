import { describe, expect, it } from 'vite-plus/test';

import commonEn from '../src/locales/en/common.json';
import errorsEn from '../src/locales/en/errors.json';
import labelsEn from '../src/locales/en/labels.json';
import logsEn from '../src/locales/en/logs.json';
import summaryEn from '../src/locales/en/summary.json';
import commonJa from '../src/locales/ja/common.json';
import errorsJa from '../src/locales/ja/errors.json';
import labelsJa from '../src/locales/ja/labels.json';
import logsJa from '../src/locales/ja/logs.json';
import summaryJa from '../src/locales/ja/summary.json';

function getAllKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];

  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;

    if (value && typeof value === 'object' && !Array.isArray(value)) {
      keys.push(...getAllKeys(value as Record<string, unknown>, fullKey));
    } else {
      keys.push(fullKey);
    }
  }

  return keys;
}

function getAllValues(obj: Record<string, unknown>): unknown[] {
  const values: unknown[] = [];

  for (const value of Object.values(obj)) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      values.push(...getAllValues(value as Record<string, unknown>));
    } else {
      values.push(value);
    }
  }

  return values;
}

function testNamespaceIntegrity(
  namespace: string,
  enResource: Record<string, unknown>,
  jaResource: Record<string, unknown>,
): void {
  describe(`${namespace} namespace`, () => {
    it('Japanese translation has the same keys as English', () => {
      const enKeys = getAllKeys(enResource).sort();
      const jaKeys = getAllKeys(jaResource).sort();

      expect(jaKeys).toEqual(enKeys);
    });

    it('All translation values are non-empty strings', () => {
      for (const value of [...getAllValues(enResource), ...getAllValues(jaResource)]) {
        expect(typeof value).toBe('string');
        expect((value as string).trim()).not.toBe('');
      }
    });
  });
}

describe('Translation Integrity', () => {
  testNamespaceIntegrity('summary', summaryEn, summaryJa);
  testNamespaceIntegrity('errors', errorsEn, errorsJa);
  testNamespaceIntegrity('logs', logsEn, logsJa);
  testNamespaceIntegrity('labels', labelsEn, labelsJa);
  testNamespaceIntegrity('common', commonEn, commonJa);
});
