import * as core from '@actions/core';
import * as github from '@actions/github';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

vi.mock('@actions/github');
vi.mock('@actions/core');

import type { AnalysisResult } from '../src/file-metrics';
import { initializeI18n, resetI18n } from '../src/i18n.js';
import { LabelConfig, updateLabels } from '../src/label-manager';

describe('LabelManager (updateLabels)', () => {
  let mockOctokit: any;
  let mockListLabels: ReturnType<typeof vi.fn>;
  let mockAddLabels: ReturnType<typeof vi.fn>;
  let mockRemoveLabel: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();

    const originalLang = process.env['LANG'];
    const originalLanguage = process.env['LANGUAGE'];
    delete process.env['LANG'];
    delete process.env['LANGUAGE'];

    resetI18n();
    initializeI18n('en');

    if (originalLang) {
      process.env['LANG'] = originalLang;
    }
    if (originalLanguage) {
      process.env['LANGUAGE'] = originalLanguage;
    }

    mockListLabels = vi.fn();
    mockAddLabels = vi.fn();
    mockRemoveLabel = vi.fn();

    mockOctokit = {
      rest: {
        issues: {
          listLabelsOnIssue: mockListLabels,
          addLabels: mockAddLabels,
          removeLabel: mockRemoveLabel,
        },
      },
    };

    vi.mocked(github.getOctokit).mockReturnValue(mockOctokit);
    vi.mocked(core.info).mockImplementation(() => {});
    vi.mocked(core.warning).mockImplementation(() => {});
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('updateLabels', () => {
    const updateExisting = async (options: LabelConfig = {}) => {
      const config: LabelConfig = {
        ...options,
        sizeLabelThresholds: {
          small: 10,
          medium: 100,
          large: 500,
          xlarge: 1000,
        },
      };

      const analysisResult: AnalysisResult = {
        metrics: {
          totalFiles: 5,
          totalAdditions: 150,
          excludedAdditions: 0,
          filesAnalyzed: [],
          filesExcluded: [],
          filesSkippedBinary: [],
          filesSkippedByLimit: [],
          filesWithErrors: [],
        },
        violations: {
          largeFiles: [],
          exceedsFileLines: [],
          exceedsAdditions: false,
          exceedsFileCount: false,
        },
      };

      mockListLabels.mockResolvedValue({
        data: [{ name: 'bug' }, { name: 'size/small' }, { name: 'auto/too-many-files' }],
      });

      mockAddLabels.mockResolvedValue({
        data: [],
      });

      mockRemoveLabel.mockResolvedValue({});

      return updateLabels(analysisResult, config, 'token', {
        owner: 'owner',
        repo: 'repo',
        pullNumber: 123,
      });
    };
    it('keeps size labels untouched when disabled', async () => {
      const update = (await updateExisting({ applySizeLabels: false }))._unsafeUnwrap();
      expect(update.current).toContain('size/small');
      expect(mockAddLabels).not.toHaveBeenCalled();
      expect(mockRemoveLabel).not.toHaveBeenCalledWith(expect.objectContaining({ name: 'size/small' }));
    });
    it('adds the new size without automatic removal', async () => {
      const update = (await updateExisting({ autoRemoveLabels: false }))._unsafeUnwrap();
      expect(mockRemoveLabel).not.toHaveBeenCalled();
      expect(update.added).toContain('size/large');
    });
    it('returns failed additions', async () => {
      mockAddLabels.mockRejectedValueOnce(new Error('addition failed'));
      expect((await updateExisting())._unsafeUnwrapErr().message).toContain('addition failed');
    });
    it('continues adding after a failed removal', async () => {
      mockRemoveLabel.mockRejectedValueOnce(new Error('removal failed'));
      expect((await updateExisting())._unsafeUnwrap().added).toContain('size/large');
      expect(core.warning).toHaveBeenCalled();
    });
    it('should update labels with size and violations', async () => {
      const result = await updateExisting();
      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.added).toContain('size/large');
        expect(result.value.removed).toContain('size/small');
        expect(result.value.removed).toContain('auto/too-many-files');
        expect(result.value.current).toContain('bug');
        expect(result.value.current).toContain('size/large');
      }
    });

    it('should add violation labels', async () => {
      const config: LabelConfig = {
        sizeLabelThresholds: {
          small: 10,
          medium: 100,
          large: 500,
          xlarge: 1000,
        },
      };

      const analysisResult: AnalysisResult = {
        metrics: {
          totalFiles: 5,
          totalAdditions: 50,
          excludedAdditions: 0,
          filesAnalyzed: [],
          filesExcluded: [],
          filesSkippedBinary: [],
          filesSkippedByLimit: [],
          filesWithErrors: [],
        },
        violations: {
          largeFiles: [
            {
              file: 'test.ts',
              actualValue: 2000000,
              limit: 1000000,
              violationType: 'size',
              severity: 'critical',
            },
          ],
          exceedsFileLines: [],
          exceedsAdditions: true,
          exceedsFileCount: false,
        },
      };

      mockListLabels.mockResolvedValue({
        data: [],
      });

      mockAddLabels.mockResolvedValue({
        data: [],
      });

      const result = await updateLabels(analysisResult, config, 'token', {
        owner: 'owner',
        repo: 'repo',
        pullNumber: 123,
      });

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.added).toContain('size/medium');
        expect(result.value.added).toContain('auto/large-files');
        expect(result.value.added).toContain('auto/excessive-changes');
      }
    });

    it('should handle no changes needed', async () => {
      const config: LabelConfig = {
        sizeLabelThresholds: {
          small: 10,
          medium: 100,
          large: 500,
          xlarge: 1000,
        },
      };

      const analysisResult: AnalysisResult = {
        metrics: {
          totalFiles: 5,
          totalAdditions: 50,
          excludedAdditions: 0,
          filesAnalyzed: [],
          filesExcluded: [],
          filesSkippedBinary: [],
          filesSkippedByLimit: [],
          filesWithErrors: [],
        },
        violations: {
          largeFiles: [],
          exceedsFileLines: [],
          exceedsAdditions: false,
          exceedsFileCount: false,
        },
      };

      mockListLabels.mockResolvedValue({
        data: [{ name: 'size/medium' }],
      });

      const result = await updateLabels(analysisResult, config, 'token', {
        owner: 'owner',
        repo: 'repo',
        pullNumber: 123,
      });

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.added).toHaveLength(0);
        expect(result.value.removed).toHaveLength(0);
        expect(result.value.current).toEqual(['size/medium']);
      }
      expect(mockAddLabels).not.toHaveBeenCalled();
      expect(mockRemoveLabel).not.toHaveBeenCalled();
    });

    it('should remove managed violation labels when violations are resolved', async () => {
      const config: LabelConfig = {
        sizeLabelThresholds: {
          small: 10,
          medium: 100,
          large: 500,
          xlarge: 1000,
        },
        largeFilesLabel: 'quality/large-files',
      };

      const analysisResult: AnalysisResult = {
        metrics: {
          totalFiles: 2,
          totalAdditions: 5,
          excludedAdditions: 0,
          filesAnalyzed: [],
          filesExcluded: [],
          filesSkippedBinary: [],
          filesSkippedByLimit: [],
          filesWithErrors: [],
        },
        violations: {
          largeFiles: [],
          exceedsFileLines: [],
          exceedsAdditions: false,
          exceedsFileCount: false,
        },
      };

      mockListLabels.mockResolvedValue({
        data: [
          { name: 'size/large' },
          { name: 'auto/large-files' },
          { name: 'auto/excessive-changes' },
          { name: 'quality/large-files' },
          { name: 'auto/my-label' },
          { name: 'feature' },
        ],
      });

      mockAddLabels.mockResolvedValue({ data: [] });
      mockRemoveLabel.mockResolvedValue({});

      const result = await updateLabels(analysisResult, config, 'token', {
        owner: 'owner',
        repo: 'repo',
        pullNumber: 123,
      });

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.added).toContain('size/small');
        expect(result.value.removed).toEqual([
          'size/large',
          'auto/large-files',
          'auto/excessive-changes',
          'quality/large-files',
        ]);
        expect(result.value.current).toEqual(['auto/my-label', 'feature', 'size/small']);
      }
    });

    it('should return ConfigurationError for negative thresholds', async () => {
      const config: LabelConfig = {
        sizeLabelThresholds: {
          small: -10,
          medium: 100,
          large: 500,
          xlarge: 1000,
        },
      };

      const analysisResult: AnalysisResult = {
        metrics: {
          totalFiles: 5,
          totalAdditions: 50,
          excludedAdditions: 0,
          filesAnalyzed: [],
          filesExcluded: [],
          filesSkippedBinary: [],
          filesSkippedByLimit: [],
          filesWithErrors: [],
        },
        violations: {
          largeFiles: [],
          exceedsFileLines: [],
          exceedsAdditions: false,
          exceedsFileCount: false,
        },
      };

      const result = await updateLabels(analysisResult, config, 'token', {
        owner: 'owner',
        repo: 'repo',
        pullNumber: 123,
      });

      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error.type).toBe('ConfigurationError');
        expect(result.error.message).toContain('non-negative');
      }
    });

    it('should return ConfigurationError for non-monotonic thresholds', async () => {
      const config: LabelConfig = {
        sizeLabelThresholds: {
          small: 100,
          medium: 50,
          large: 500,
          xlarge: 1000,
        },
      };

      const analysisResult: AnalysisResult = {
        metrics: {
          totalFiles: 5,
          totalAdditions: 50,
          excludedAdditions: 0,
          filesAnalyzed: [],
          filesExcluded: [],
          filesSkippedBinary: [],
          filesSkippedByLimit: [],
          filesWithErrors: [],
        },
        violations: {
          largeFiles: [],
          exceedsFileLines: [],
          exceedsAdditions: false,
          exceedsFileCount: false,
        },
      };

      const result = await updateLabels(analysisResult, config, 'token', {
        owner: 'owner',
        repo: 'repo',
        pullNumber: 123,
      });

      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error.type).toBe('ConfigurationError');
        expect(result.error.message).toContain('monotonic');
      }
    });
  });
});
