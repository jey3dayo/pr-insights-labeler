import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';

import {
  changeLanguage,
  getCurrentLanguage,
  getLabelDisplayName,
  initializeI18n,
  normalizeLanguageCode,
  t,
} from '../src/i18n';
import type { CategoryConfig } from '../src/labeler-types';
import { setupI18nEnvironment } from './__fixtures__/index.js';

describe('i18n Core Functions', () => {
  let restoreEnv: () => void;

  beforeEach(() => {
    restoreEnv = setupI18nEnvironment();
  });

  afterEach(() => {
    restoreEnv();
  });

  it('returns the key before initialization', () => {
    expect(t('summary', 'draftPr.title')).toBe('draftPr.title');
  });
  it('ignores language changes before initialization', () => {
    changeLanguage('ja');
    expect(getCurrentLanguage()).toBe('en');
  });
  describe('normalizeLanguageCode', () => {
    it('should normalize ja-JP to ja', () => {
      expect(normalizeLanguageCode('ja-JP')).toBe('ja');
    });

    it('should normalize en-US to en', () => {
      expect(normalizeLanguageCode('en-US')).toBe('en');
    });

    it('should handle already normalized codes', () => {
      expect(normalizeLanguageCode('ja')).toBe('ja');
      expect(normalizeLanguageCode('en')).toBe('en');
    });

    it('should handle uppercase codes', () => {
      expect(normalizeLanguageCode('JA')).toBe('ja');
      expect(normalizeLanguageCode('EN')).toBe('en');
    });

    it('should fallback to en for unsupported languages', () => {
      expect(normalizeLanguageCode('fr')).toBe('en');
      expect(normalizeLanguageCode('zh-CN')).toBe('en');
      expect(normalizeLanguageCode('invalid')).toBe('en');
    });
  });

  describe('initializeI18n', () => {
    it('should initialize successfully with English', () => {
      const result = initializeI18n('en');

      expect(result.isOk()).toBe(true);
      expect(getCurrentLanguage()).toBe('en');
    });

    it('should initialize successfully with Japanese', () => {
      const result = initializeI18n('ja');

      expect(result.isOk()).toBe(true);
      expect(getCurrentLanguage()).toBe('ja');
    });

    it('should handle language switching correctly', () => {
      const result1 = initializeI18n('en');
      expect(result1.isOk()).toBe(true);
      expect(getCurrentLanguage()).toBe('en');

      const result2 = initializeI18n('ja');
      expect(result2.isOk()).toBe(true);
      expect(getCurrentLanguage()).toBe('ja');
    });
  });

  describe('t (translation function)', () => {
    beforeEach(() => {
      initializeI18n('en');
      changeLanguage('en');
    });

    it('should support interpolation', () => {
      const result = t('summary', 'violations.filesExceedSize', { count: 5 });
      expect(result).toContain('5');
    });

    it('should return fallback for invalid keys', () => {
      const result = t('summary', 'nonexistent.key');
      expect(result).toBe('nonexistent.key');
    });
  });

  describe('getCurrentLanguage', () => {
    it('should return en when not initialized', () => {
      expect(getCurrentLanguage()).toBe('en');
    });
  });

  describe('getLabelDisplayName', () => {
    beforeEach(() => {
      initializeI18n('en');
    });

    it('should return custom display_name from category config (English)', () => {
      changeLanguage('en');

      const category: CategoryConfig = {
        label: 'category/tests',
        patterns: ['**/*.test.ts'],
        display_name: {
          en: 'Test Files',
          ja: 'テストファイル',
        },
      };

      const result = getLabelDisplayName('category/tests', [category]);
      expect(result).toBe('Test Files');
    });

    it('should return custom display_name from category config (Japanese)', () => {
      changeLanguage('ja');

      const category: CategoryConfig = {
        label: 'category/tests',
        patterns: ['**/*.test.ts'],
        display_name: {
          en: 'Test Files',
          ja: 'テストファイル',
        },
      };

      const result = getLabelDisplayName('category/tests', [category]);
      expect(result).toBe('テストファイル');
    });

    it('should fall back to labels namespace translation', () => {
      const category: CategoryConfig = {
        label: 'category/tests',
        patterns: ['**/*.test.ts'],
      };

      const result = getLabelDisplayName('category/tests', [category]);
      expect(result).toBeTruthy();
    });

    it('resolves the CI/CD category translation without a display name (English)', () => {
      expect(getLabelDisplayName('category/ci-cd', [{ label: 'category/ci-cd' }])).toBe('Category: CI/CD');
    });

    it('resolves the CI/CD category translation without a display name (Japanese)', () => {
      changeLanguage('ja');
      expect(getLabelDisplayName('category/ci-cd', [{ label: 'category/ci-cd' }])).toBe('カテゴリ: CI/CD');
    });

    it('should return label name if no display_name and no translation', () => {
      const category: CategoryConfig = {
        label: 'category/custom',
        patterns: ['**/*.custom'],
      };

      const result = getLabelDisplayName('category/custom', [category]);
      expect(result).toBe('category/custom');
    });

    it.each(['category/feature', 'category/infrastructure', 'category/security'])(
      'preserves custom labels without display names for %s',
      label => {
        expect(getLabelDisplayName(label, [{ label }])).toBe(label);
        changeLanguage('ja');
        expect(getLabelDisplayName(label, [{ label }])).toBe(label);
      },
    );
    it('should handle empty categories array', () => {
      const result = getLabelDisplayName('size/small', []);
      expect(result).toBeTruthy();
    });
  });
});
