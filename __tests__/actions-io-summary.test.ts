import * as core from '@actions/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { logDebugI18n, logErrorI18n, logInfoI18n, logWarningI18n } from '../src/actions-io';
import type { AnalysisResult } from '../src/file-metrics';
import { resetI18n } from '../src/i18n';
import { writeSummaryWithAnalysis } from '../src/summary/summary-writer';
import { clearGitHubTokens, setupI18nTestEnglish } from './__fixtures__/index.js';

vi.mock('@actions/core');

describe('GitHub Actions I/O (summary)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearGitHubTokens();

    setupI18nTestEnglish();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('writeSummaryWithAnalysis', () => {
    let mockSummary: any;

    beforeEach(() => {
      mockSummary = {
        addRaw: vi.fn().mockReturnThis(),
        write: vi.fn().mockResolvedValue(undefined),
      };
      Object.defineProperty(core, 'summary', {
        get: () => mockSummary,
        configurable: true,
      });
    });

    it('should skip summary when enableSummary is false', async () => {
      const analysis: AnalysisResult = {
        metrics: {
          totalFiles: 5,
          totalAdditions: 100,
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

      const result = await writeSummaryWithAnalysis(analysis, { enableSummary: false });

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.action).toBe('skipped');
      }
      expect(mockSummary.addRaw).not.toHaveBeenCalled();
      expect(mockSummary.write).not.toHaveBeenCalled();
    });

    it('should write summary when enableSummary is true', async () => {
      const analysis: AnalysisResult = {
        metrics: {
          totalFiles: 3,
          totalAdditions: 200,
          excludedAdditions: 0,
          filesAnalyzed: [
            {
              path: 'src/test.ts',
              size: 5000,
              lines: 100,
              additions: 50,
              deletions: 10,
            },
          ],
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

      const result = await writeSummaryWithAnalysis(analysis, { enableSummary: true });

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.action).toBe('written');
        expect(result.value.bytesWritten).toBeGreaterThan(0);
      }
      expect(mockSummary.addRaw).toHaveBeenCalled();
      expect(mockSummary.write).toHaveBeenCalled();

      const markdown = mockSummary.addRaw.mock.calls[0][0];
      expect(markdown).toContain('# 📊 PR Metrics Overview');
      expect(markdown).toContain('### 📈 Change breakdown');
      expect(markdown).toContain('Additions counted toward the limit:');
    });

    it('should handle summary write errors gracefully', async () => {
      mockSummary.write.mockRejectedValue(new Error('Write failed'));

      const analysis: AnalysisResult = {
        metrics: {
          totalFiles: 1,
          totalAdditions: 10,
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

      const result = await writeSummaryWithAnalysis(analysis, { enableSummary: true });

      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error.message).toContain('Failed to write GitHub Actions Summary');
      }
    });

    it('should respect custom summary title when provided', async () => {
      const analysis: AnalysisResult = {
        metrics: {
          totalFiles: 1,
          totalAdditions: 42,
          excludedAdditions: 0,
          filesAnalyzed: [
            {
              path: 'src/custom.ts',
              size: 1024,
              lines: 80,
              additions: 40,
              deletions: 5,
            },
          ],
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

      mockSummary.addRaw.mockClear();

      const result = await writeSummaryWithAnalysis(
        analysis,
        { enableSummary: true },
        {
          title: 'Custom Summary Title',
        },
      );

      expect(result.isOk()).toBe(true);
      const markdown = mockSummary.addRaw.mock.calls[0][0];
      expect(markdown).toContain('# 📊 Custom Summary Title');
    });

    it('should include violations in summary', async () => {
      const analysis: AnalysisResult = {
        metrics: {
          totalFiles: 2,
          totalAdditions: 1000,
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
              file: 'src/large.ts',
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

      const result = await writeSummaryWithAnalysis(analysis, { enableSummary: true });

      expect(result.isOk()).toBe(true);
      const markdown = mockSummary.addRaw.mock.calls[0][0];
      expect(markdown).toContain('### 📊 Limits exceeded');
      expect(markdown).not.toContain('### 🚫 Large Files Detected');
    });
  });

  describe('i18n Log Helpers', () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    describe('logInfoI18n', () => {
      it('should fallback to key when i18n not initialized', () => {
        resetI18n();
        const spy = vi.mocked(core.info);

        logInfoI18n('initialization.starting');

        expect(spy).toHaveBeenCalledWith('initialization.starting');
      });
    });

    describe('logWarningI18n', () => {
      it('reports the configuration load failure in English before i18n is initialized', () => {
        resetI18n();

        logWarningI18n('initialization.configLoadFailed', { message: 'Invalid size thresholds' });

        expect(core.warning).toHaveBeenCalledWith(expect.stringMatching(/load configuration.*Invalid size thresholds/));
      });
    });

    it('keeps diagnostic parameters for warnings without a startup template', () => {
      resetI18n();
      logWarningI18n('analysis.failed', { file: 'broken.ts' });
      expect(core.warning).toHaveBeenCalledWith(expect.stringMatching(/analysis.failed.*broken\.ts/));
    });

    it('still logs the key when diagnostic parameters are circular', () => {
      resetI18n();
      const params: Record<string, unknown> = {};
      params.self = params;
      logInfoI18n('analysis.failed', params);
      expect(core.info).toHaveBeenCalledWith('analysis.failed');
    });

    describe('logErrorI18n', () => {
      it('should fallback when i18n not initialized', () => {
        resetI18n();
        const spy = vi.mocked(core.error);

        logErrorI18n('completion.failed');

        expect(spy).toHaveBeenCalledWith('completion.failed');
      });
    });

    describe('logDebugI18n', () => {
      it('should fallback when i18n not initialized', () => {
        resetI18n();
        const spy = vi.mocked(core.debug);

        logDebugI18n('analysis.gettingDiff');

        expect(spy).toHaveBeenCalledWith('analysis.gettingDiff');
      });
    });
  });
});
