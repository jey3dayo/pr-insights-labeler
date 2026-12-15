import * as core from '@actions/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { logDebugI18n, logErrorI18n, logInfoI18n, logWarningI18n } from '../src/actions-io';
import type { AnalysisResult } from '../src/file-metrics';
import { resetI18n } from '../src/i18n';
import { writeSummaryWithAnalysis } from '../src/summary/summary-writer';
import { clearGitHubTokens, setupI18nTestEnglish, setupI18nTestJapanese } from './__fixtures__/index.js';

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
      it('should translate log message in English', () => {
        setupI18nTestEnglish();
        const spy = vi.mocked(core.info);

        logInfoI18n('initialization.starting');

        expect(spy).toHaveBeenCalledWith('Starting PR Insights Labeler');
      });

      it('should translate log message in Japanese', () => {
        setupI18nTestJapanese();
        const spy = vi.mocked(core.info);

        logInfoI18n('initialization.starting');

        expect(spy).toHaveBeenCalledWith('PR Insights Labelerを開始します');
      });

      it('should interpolate variables in English', () => {
        setupI18nTestEnglish();
        const spy = vi.mocked(core.info);

        logInfoI18n('initialization.analyzingPr', { prNumber: 123, owner: 'user', repo: 'test-repo' });

        expect(spy).toHaveBeenCalledWith('Analyzing PR #123 in user/test-repo');
      });

      it('should interpolate variables in Japanese', () => {
        setupI18nTestJapanese();
        const spy = vi.mocked(core.info);

        logInfoI18n('initialization.analyzingPr', { prNumber: 123, owner: 'user', repo: 'test-repo' });

        expect(spy).toHaveBeenCalledWith('PR #123 を分析中（user/test-repo）');
      });

      it('should fallback to key when i18n not initialized', () => {
        resetI18n();
        const spy = vi.mocked(core.info);

        logInfoI18n('initialization.starting');

        expect(spy).toHaveBeenCalledWith('initialization.starting');
      });
    });

    describe('logWarningI18n', () => {
      it('should translate warning message in English', () => {
        setupI18nTestEnglish();
        const spy = vi.mocked(core.warning);

        logWarningI18n('initialization.i18nFailed', { message: 'Invalid JSON' });

        expect(spy).toHaveBeenCalledWith(expect.stringContaining('Failed to initialize i18n'));
        expect(spy).toHaveBeenCalledWith(expect.stringContaining('Invalid JSON'));
      });

      it('should translate warning message in Japanese', () => {
        setupI18nTestJapanese();
        const spy = vi.mocked(core.warning);

        logWarningI18n('initialization.i18nFailed', { message: 'Invalid JSON' });

        expect(spy).toHaveBeenCalledWith(expect.stringContaining('i18nの初期化に失敗しました'));
        expect(spy).toHaveBeenCalledWith(expect.stringContaining('Invalid JSON'));
      });

      it('reports the configuration load failure in English before i18n is initialized', () => {
        resetI18n();

        logWarningI18n('initialization.configLoadFailed', { message: 'Invalid size thresholds' });

        expect(core.warning).toHaveBeenCalledWith(
          'Failed to load configuration file: Invalid size thresholds. Using default configuration.',
        );
      });

      it('reports the missing base SHA in English before i18n is initialized', () => {
        resetI18n();

        logWarningI18n('initialization.policyConfigBaseShaMissing');

        expect(core.warning).toHaveBeenCalledWith(
          'pull_request_target / workflow_dispatch detected but base SHA is unavailable: loading labeler configuration from the default branch',
        );
      });

      it('reports a failed i18n initialization in English', () => {
        resetI18n();

        logWarningI18n('initialization.i18nFailed', { message: 'Invalid resource' });

        expect(core.warning).toHaveBeenCalledWith(
          'Failed to initialize i18n: Invalid resource. Falling back to English.',
        );
      });
    });

    describe('logErrorI18n', () => {
      it('should translate error message in English', () => {
        setupI18nTestEnglish();
        const spy = vi.mocked(core.error);

        logErrorI18n('completion.failed', { message: 'Network error' });

        expect(spy).toHaveBeenCalledWith(expect.stringContaining('Action failed'));
        expect(spy).toHaveBeenCalledWith(expect.stringContaining('Network error'));
      });

      it('should translate error message in Japanese', () => {
        setupI18nTestJapanese();
        const spy = vi.mocked(core.error);

        logErrorI18n('completion.failed', { message: 'Network error' });

        expect(spy).toHaveBeenCalledWith(expect.stringContaining('アクションが失敗しました'));
        expect(spy).toHaveBeenCalledWith(expect.stringContaining('Network error'));
      });

      it('should fallback when i18n not initialized', () => {
        resetI18n();
        const spy = vi.mocked(core.error);

        logErrorI18n('completion.failed');

        expect(spy).toHaveBeenCalledWith('completion.failed');
      });
    });

    describe('logDebugI18n', () => {
      it('should translate debug message in English', () => {
        setupI18nTestEnglish();
        const spy = vi.mocked(core.debug);

        logDebugI18n('analysis.gettingDiff');

        expect(spy).toHaveBeenCalledWith('Getting PR diff files...');
      });

      it('should translate debug message in Japanese', () => {
        setupI18nTestJapanese();
        const spy = vi.mocked(core.debug);

        logDebugI18n('analysis.gettingDiff');

        expect(spy).toHaveBeenCalledWith('PR差分ファイルを取得中...');
      });

      it('should fallback when i18n not initialized', () => {
        resetI18n();
        const spy = vi.mocked(core.debug);

        logDebugI18n('analysis.gettingDiff');

        expect(spy).toHaveBeenCalledWith('analysis.gettingDiff');
      });
    });

    describe('Technical Details Preservation', () => {
      it('should preserve filename in translated messages', () => {
        setupI18nTestJapanese();

        vi.clearAllMocks();
        const spy = vi.mocked(core.info);

        logInfoI18n('analysis.retrievedFiles', { count: 5, strategy: 'api' });

        const message = spy.mock.calls[0][0] as string;
        expect(message).toContain('5');
        expect(message).toContain('api');
      });

      it('should preserve error messages in original form', () => {
        setupI18nTestJapanese();

        vi.clearAllMocks();
        const spy = vi.mocked(core.warning);

        const errorMessage = 'File not found: /path/to/file.ts';
        logWarningI18n('initialization.i18nFailed', { message: errorMessage });

        const message = spy.mock.calls[0][0] as string;
        expect(message).toContain(errorMessage);
      });
    });
  });
});
