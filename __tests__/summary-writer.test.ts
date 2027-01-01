import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { changeLanguage, initializeI18n, resetI18n } from '../src/i18n';
import * as reportFormatter from '../src/report-formatter';
import { writeSummary, writeSummaryWithAnalysis } from '../src/summary/summary-writer';
import type { AnalysisResult } from '../src/types/analysis.js';

vi.mock('../src/actions-io', () => ({
  logDebug: vi.fn(),
  logInfo: vi.fn(),
  logWarning: vi.fn(),
}));

const { summaryMock } = vi.hoisted(() => {
  const summary = {
    addRaw: vi.fn(),
    write: vi.fn(),
    clear: vi.fn(),
  };

  return { summaryMock: summary };
});

vi.mock('@actions/core', () => ({
  summary: summaryMock,
  debug: vi.fn(),
}));

describe('summary-writer', () => {
  const baseAnalysis: AnalysisResult = {
    metrics: {
      totalFiles: 2,
      totalAdditions: 150,
      excludedAdditions: 0,
      filesAnalyzed: [
        { path: 'src/a.ts', size: 1024, lines: 200, additions: 120, deletions: 10 },
        { path: 'src/b.ts', size: 512, lines: 80, additions: 30, deletions: 5 },
      ],
      filesExcluded: ['package-lock.json'],
      filesSkippedBinary: [],
      filesSkippedByLimit: [],
      filesWithErrors: ['src/error.ts'],
    },
    violations: {
      largeFiles: [
        {
          file: 'src/a.ts',
          actualValue: 1024,
          limit: 512,
          violationType: 'size',
          severity: 'warning',
        },
      ],
      exceedsFileLines: [],
      exceedsAdditions: true,
      exceedsFileCount: false,
    },
  };

  beforeEach(() => {
    resetI18n();
    initializeI18n('en');
    changeLanguage('en');

    summaryMock.addRaw.mockReset();
    summaryMock.write.mockReset();
    summaryMock.clear.mockReset?.();
    summaryMock.addRaw.mockImplementation((_content: string) => summaryMock);
    summaryMock.write.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('writeSummary should resolve when core summary succeeds', async () => {
    const result = await writeSummary('# content');
    expect(result.isOk()).toBe(true);
    expect(summaryMock.addRaw).toHaveBeenCalledWith('# content');
    expect(summaryMock.write).toHaveBeenCalled();
  });

  it('writeSummary should wrap errors from summary.write', async () => {
    const error = new Error('disk full');
    summaryMock.write.mockRejectedValue(error);

    const result = await writeSummary('body');

    expect(result.isErr()).toBe(true);
    if (result.isErr()) {
      expect(result.error.message).toContain('Failed to write GitHub Actions Summary');
      expect(result.error.message).toContain('disk full');
    }
  });

  it('writeSummaryWithAnalysis should include metrics, exclusions, labels, and disabled features', async () => {
    const summaryResult = await writeSummaryWithAnalysis(
      baseAnalysis,
      { enableSummary: true },
      {
        disabledFeatures: ['risk', 'category'],
        title: 'Custom Title',
        appliedLabels: ['size/large', 'auto/large-files'],
      },
    );

    expect(summaryResult.isOk()).toBe(true);
    expect(summaryMock.addRaw).toHaveBeenCalledTimes(1);
    const markdown = summaryMock.addRaw.mock.calls[0][0] as string;
    expect(markdown).toContain('# 📊 Custom Title');
    expect(markdown).toContain('Files analyzed');
    expect(markdown).toContain('<details>');
    expect(markdown).toContain('### 🏷️');
    expect(markdown).toContain('size/large');
    expect(markdown).toContain('Disabled label types');
    const labelsIndex = markdown.indexOf('### 🏷️');
    const excludedIndex = markdown.indexOf('<details>');
    expect(labelsIndex).toBeGreaterThan(-1);
    expect(excludedIndex).toBeGreaterThan(-1);
    expect(labelsIndex).toBeLessThan(excludedIndex);
    expect(summaryResult.isOk() && summaryResult.value.bytesWritten).toBeGreaterThan(0);
  });

  it('writeSummaryWithAnalysis should return error when markdown generation fails', async () => {
    const formatStub = vi.spyOn(reportFormatter, 'formatSummaryBasicMetrics').mockImplementation(() => {
      throw new Error('format failed');
    });

    const result = await writeSummaryWithAnalysis(baseAnalysis, { enableSummary: true });

    expect(result.isErr()).toBe(true);
    if (result.isErr()) {
      expect(result.error.message).toContain('Failed to generate GitHub Actions Summary content');
    }

    formatStub.mockRestore();
  });

  it('writeSummaryWithAnalysis should forward write errors', async () => {
    summaryMock.write.mockRejectedValue(new Error('write failed'));

    const result = await writeSummaryWithAnalysis(baseAnalysis, { enableSummary: true });

    expect(result.isErr()).toBe(true);
    if (result.isErr()) {
      expect(result.error.message).toContain('Failed to write GitHub Actions Summary');
    }
  });
  it('skips summary writes when disabled', async () => {
    const result = await writeSummaryWithAnalysis(baseAnalysis, { enableSummary: false });
    expect(result._unsafeUnwrap().action).toBe('skipped');
    expect(summaryMock.write).not.toHaveBeenCalled();
  });
  it('reports an empty dry run and limits error paths to ten', async () => {
    const filesWithErrors = Array.from({ length: 11 }, (_, i) => 'error-' + i + '.ts');
    await writeSummaryWithAnalysis(
      { ...baseAnalysis, metrics: { ...baseAnalysis.metrics, filesWithErrors } },
      { enableSummary: true },
      { dryRun: { directoryLabels: [] } },
    );
    const markdown = summaryMock.addRaw.mock.calls[0]?.[0];
    expect(markdown).toContain('No labels are planned.');
    expect(markdown).toContain('error-9.ts');
    expect(markdown).not.toContain('error-10.ts');
    expect(markdown).toContain('and 1 more');
  });
});
