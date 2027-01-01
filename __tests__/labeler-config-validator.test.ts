import * as core from '@actions/core';
import { describe, expect, it, vi } from 'vite-plus/test';

import { mergeWithDefaults, validateLabelerConfig } from '../src/config/loaders/labeler-config-validator';
import { initializeI18n, resetI18n } from '../src/i18n.js';
import { DEFAULT_LABELER_CONFIG } from '../src/labeler-types.js';

vi.mock('@actions/core', () => ({
  debug: vi.fn(),
  warning: vi.fn(),
}));

describe('labeler-config-validator', () => {
  afterEach(() => {
    vi.mocked(core.warning).mockReset();
    resetI18n();
  });

  it('returns error when config is not an object', async () => {
    const result = await validateLabelerConfig(null);

    expect(result.isErr()).toBe(true);
    if (result.isErr()) {
      expect(result.error.field).toBe('root');
    }
  });

  it('returns error for invalid language format', async () => {
    const result = await validateLabelerConfig({ language: 'fr-FR' });

    expect(result.isErr()).toBe(true);
    if (result.isErr()) {
      expect(result.error.field).toBe('language');
    }
  });

  it('uses the default summary title when the configured title is not a string', async () => {
    const result = await validateLabelerConfig({ summary: { title: 123 } });

    expect(result._unsafeUnwrap().summary).toBeUndefined();
    expect(core.warning).toHaveBeenCalledExactlyOnceWith(
      'Invalid configuration field summary.title. Expected string. Using the default for this field.',
    );
  });

  it('rejects negative size thresholds', async () => {
    const result = await validateLabelerConfig({
      size: { thresholds: { small: -1 } },
    });

    expect(result.isErr()).toBe(true);
    if (result.isErr()) {
      expect(result.error.field).toBe('size.thresholds.small');
    }
  });

  it('validates size threshold order', async () => {
    const result = await validateLabelerConfig({
      size: { thresholds: { small: 500, medium: 400 } },
    });

    expect(result.isErr()).toBe(true);
    if (result.isErr()) {
      expect(result.error.field).toBe('size.thresholds');
    }
  });

  it('warns about a legacy complexity section and keeps valid settings', async () => {
    const result = await validateLabelerConfig({
      complexity: { thresholds: { medium: 20, high: 10 } },
      runtime: { dry_run: true, fail_on_error: true },
    });

    expect(result._unsafeUnwrap().runtime).toEqual({ dry_run: true, fail_on_error: true });
    expect(core.warning).toHaveBeenCalledExactlyOnceWith('Unknown configuration keys will be ignored: complexity');
  });

  it('uses the default categories when the configured categories are not an array', async () => {
    const result = await validateLabelerConfig({ categories: {} });

    expect(result._unsafeUnwrap().categories).toEqual(DEFAULT_LABELER_CONFIG.categories);
    expect(core.warning).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/categories.*Expected array/));
  });

  it('keeps usable category rules and display names when sibling values have the wrong type', async () => {
    const result = await validateLabelerConfig({
      categories: [
        {
          label: 123,
          patterns: ['src/**'],
        },
        {
          label: 'category/tests',
          patterns: [false, '**/*.test.ts'],
          display_name: { en: 'Tests', ja: false },
        },
      ],
    });

    expect(result._unsafeUnwrap().categories).toEqual([
      { label: 'category/tests', patterns: ['**/*.test.ts'], display_name: { en: 'Tests' } },
    ]);
    expect(vi.mocked(core.warning).mock.calls.flat()).toEqual([
      expect.stringMatching(/categories\[0\]\.label.*Expected string/),
      expect.stringMatching(/categories\[1\]\.display_name\.ja.*Expected string/),
      expect.stringMatching(/categories\[1\]\.patterns\[0\].*Expected string/),
    ]);
  });

  it('rejects invalid minimatch patterns', async () => {
    const result = await validateLabelerConfig({
      categories: [
        {
          label: 'feature',
          patterns: ['{invalid'],
        },
      ],
    });

    expect(result.isErr()).toBe(true);
    if (result.isErr()) {
      expect(result.error.field).toBe('categories[0].patterns[0]');
    }
  });

  it('warns in Japanese when i18n is initialized and keeps valid nested overrides', async () => {
    expect(initializeI18n('ja').isOk()).toBe(true);
    const result = await validateLabelerConfig({
      size: { enabled: false, thresholds: { small: '50', medium: 400 } },
      risk: { use_ci_status: 'yes', high_if_no_tests_for_core: false, core_paths: ['app/**'] },
      labels: { create_missing: false, namespace_policies: { 'size/*': 1, 'risk/*': 'additive' } },
      runtime: { fail_on_error: 'true', dry_run: false },
      categoryLabeling: { enabled: 'false' },
      exclude: { additional: ['vendor/**'] },
    });

    expect(result._unsafeUnwrap()).toMatchObject({
      size: { enabled: false, thresholds: { small: DEFAULT_LABELER_CONFIG.size.thresholds.small, medium: 400 } },
      risk: { use_ci_status: true, high_if_no_tests_for_core: false, core_paths: ['app/**'] },
      labels: { create_missing: false, namespace_policies: { 'size/*': 'replace', 'risk/*': 'additive' } },
      runtime: { fail_on_error: false, dry_run: false },
      categoryLabeling: { enabled: true },
      exclude: { additional: ['vendor/**'] },
    });
    const warnings = vi.mocked(core.warning).mock.calls.flat();
    expect(warnings).toHaveLength(5);
    expect(warnings).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/設定項目 risk\.use_ci_status.*boolean/),
        expect.stringMatching(/設定項目 size\.thresholds\.small.*number/),
        expect.stringMatching(/設定項目 runtime\.fail_on_error.*boolean/),
        expect.stringMatching(/設定項目 labels\.namespace_policies\.size\/\*.*additive/),
      ]),
    );
  });

  it('keeps thresholds that still fit when a type fallback changes threshold order', async () => {
    const result = await validateLabelerConfig({
      size: { thresholds: { small: '100', medium: 180, large: 1500 } },
    });

    expect(result._unsafeUnwrap().size.thresholds).toEqual({
      ...DEFAULT_LABELER_CONFIG.size.thresholds,
      large: 1500,
    });
    expect(core.warning).toHaveBeenCalledWith(expect.stringContaining('size.thresholds.medium is out of order'));
  });

  it('enables dry run for an empty string and names the required YAML type', async () => {
    const result = await validateLabelerConfig({ runtime: { dry_run: '', fail_on_error: true } });

    expect(result._unsafeUnwrap().runtime).toEqual({ dry_run: true, fail_on_error: true });
    expect(core.warning).toHaveBeenCalledExactlyOnceWith(
      'Invalid configuration field runtime.dry_run. Expected boolean. Using true to prevent label and comment writes.',
    );
  });

  it('merges overrides with defaults correctly', () => {
    const merged = mergeWithDefaults({
      language: 'ja-JP',
      summary: { title: 'Custom' },
      size: { thresholds: { small: 50 } },
      risk: { use_ci_status: false },
    });

    expect(merged.language).toBe('ja-JP');
    expect(merged.summary?.title).toBe('Custom');
    expect(merged.size.thresholds.small).toBe(50);
    expect(merged.size.thresholds.medium).toBe(DEFAULT_LABELER_CONFIG.size.thresholds.medium);
    expect(merged.risk.use_ci_status).toBe(false);
  });

  it('rejects a fractional size threshold', async () => {
    const config = (await validateLabelerConfig({ size: { thresholds: { small: 12.5 } } }))._unsafeUnwrapErr();
    expect(config.field).toBe('size.thresholds.small');
  });
  it('disables categories only for an explicitly empty list', async () => {
    expect((await validateLabelerConfig({ categories: [] }))._unsafeUnwrap().categories).toEqual([]);
    expect((await validateLabelerConfig({ categories: [{ label: 42 }] }))._unsafeUnwrap().categories).toEqual(
      DEFAULT_LABELER_CONFIG.categories,
    );
  });
});
