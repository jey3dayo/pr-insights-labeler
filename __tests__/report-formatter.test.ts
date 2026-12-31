import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import type { Violations } from '../src/errors';
import type { AnalysisResult, FileMetrics } from '../src/file-metrics';
import { changeLanguage, initializeI18n, resetI18n } from '../src/i18n';
import {
  escapeMarkdown,
  formatAppliedLabels,
  formatBasicMetrics,
  formatBytes,
  formatExcludedFiles,
  formatFileAnalysis,
  formatFileDetails,
  formatGateFailures,
  formatNumber,
  formatSummaryBasicMetrics,
  formatViolations,
} from '../src/report-formatter';

describe('ReportFormatter', () => {
  beforeEach(() => {
    vi.setSystemTime(new Date('2025-10-18T15:30:00Z'));

    resetI18n();
    initializeI18n('en');
    changeLanguage('en');
  });

  afterEach(() => {
    vi.useRealTimers();
  });
  describe('formatBytes', () => {
    it('should format 0 bytes', () => {
      expect(formatBytes(0)).toBe('0 B');
    });

    it('should format bytes (< 1KB)', () => {
      expect(formatBytes(512)).toBe('512 B');
    });

    it('should format kilobytes', () => {
      expect(formatBytes(1024)).toBe('1 KB');
      expect(formatBytes(5120)).toBe('5 KB');
      expect(formatBytes(50000)).toBe('48.8 KB');
    });

    it('should format megabytes', () => {
      expect(formatBytes(1048576)).toBe('1 MB');
      expect(formatBytes(2000000)).toBe('1.9 MB');
      expect(formatBytes(1000000)).toBe('976.6 KB');
    });

    it('should format gigabytes', () => {
      expect(formatBytes(1073741824)).toBe('1 GB');
      expect(formatBytes(5368709120)).toBe('5 GB');
    });
  });

  describe('formatNumber', () => {
    it('should format small numbers without separators', () => {
      expect(formatNumber(0)).toBe('0');
      expect(formatNumber(99)).toBe('99');
      expect(formatNumber(999)).toBe('999');
    });

    it('should format thousands with commas', () => {
      expect(formatNumber(1000)).toBe('1,000');
      expect(formatNumber(2000)).toBe('2,000');
      expect(formatNumber(10000)).toBe('10,000');
    });

    it('should format large numbers with multiple separators', () => {
      expect(formatNumber(100000)).toBe('100,000');
      expect(formatNumber(1000000)).toBe('1,000,000');
      expect(formatNumber(1234567)).toBe('1,234,567');
    });
  });

  describe('formatBasicMetrics', () => {
    it('should format basic metrics with header', () => {
      const metrics: AnalysisResult['metrics'] = {
        totalFiles: 10,
        totalAdditions: 500,
        excludedAdditions: 75,
        filesAnalyzed: [{} as any, {} as any, {} as any],
        filesExcluded: ['package-lock.json'],
        filesSkippedBinary: ['image.png'],
        filesSkippedByLimit: [],
        filesWithErrors: [],
      };

      const result = formatBasicMetrics(metrics, { includeHeader: true });

      expect(result).toContain('### 📈 Change breakdown');
      expect(result).toContain('Additions counted toward the limit: **500**');
      expect(result).toContain('Additions not counted (exclusions or analysis errors): **75**');
      expect(result).toContain('Files analyzed: **3**');
      expect(result).toContain('2025-10-18 15:30:00 (UTC)');
    });

    it('should format basic metrics without header', () => {
      const metrics: AnalysisResult['metrics'] = {
        totalFiles: 5,
        totalAdditions: 200,
        excludedAdditions: 0,
        filesAnalyzed: [{} as any],
        filesExcluded: [],
        filesSkippedBinary: [],
        filesSkippedByLimit: [],
        filesWithErrors: [],
      };

      const result = formatBasicMetrics(metrics, { includeHeader: false });

      expect(result).not.toContain('### 📈 Change breakdown');
      expect(result).toContain('Additions counted toward the limit: **200**');
      expect(result).toContain('Files analyzed: **1**');
    });

    it('should handle zero files', () => {
      const metrics: AnalysisResult['metrics'] = {
        totalFiles: 0,
        totalAdditions: 0,
        excludedAdditions: 0,
        filesAnalyzed: [],
        filesExcluded: [],
        filesSkippedBinary: [],
        filesSkippedByLimit: [],
        filesWithErrors: [],
      };

      const result = formatBasicMetrics(metrics);

      expect(result).toContain('**No files to display**');
    });

    it('should show excluded and skipped files', () => {
      const metrics: AnalysisResult['metrics'] = {
        totalFiles: 10,
        totalAdditions: 300,
        excludedAdditions: 120,
        filesAnalyzed: [{} as any, {} as any],
        filesExcluded: ['lock1', 'lock2', 'lock3'],
        filesSkippedBinary: ['img1.png', 'img2.jpg'],
        filesSkippedByLimit: [],
        filesWithErrors: [],
      };

      const result = formatBasicMetrics(metrics);

      expect(result).toContain('Files matching exclusion patterns: **3**');
      expect(result).toContain('Binary files skipped: **2**');
    });

    it('should show files with errors when present', () => {
      const metrics: AnalysisResult['metrics'] = {
        totalFiles: 5,
        totalAdditions: 100,
        excludedAdditions: 0,
        filesAnalyzed: [{} as any],
        filesExcluded: [],
        filesSkippedBinary: [],
        filesSkippedByLimit: [],
        filesWithErrors: ['error1.ts', 'error2.ts'],
      };

      const result = formatBasicMetrics(metrics);

      expect(result).toContain('Files with analysis errors: **2** ⚠️');
    });
  });

  describe('formatSummaryBasicMetrics', () => {
    it('should include total files and analyzed files', () => {
      const metrics: AnalysisResult['metrics'] = {
        totalFiles: 8,
        totalAdditions: 450,
        excludedAdditions: 30,
        filesAnalyzed: [{} as any, {} as any, {} as any, {} as any],
        filesExcluded: ['lock.json'],
        filesSkippedBinary: [],
        filesSkippedByLimit: [],
        filesWithErrors: [],
      };

      const result = formatSummaryBasicMetrics(metrics);

      expect(result).toContain('Files changed: **8**');
      expect(result).toContain('Additions not counted (exclusions or analysis errors): **30**');
      expect(result).toContain('Files analyzed: **4**');
    });

    it('should handle zero files gracefully', () => {
      const metrics: AnalysisResult['metrics'] = {
        totalFiles: 0,
        totalAdditions: 0,
        excludedAdditions: 0,
        filesAnalyzed: [],
        filesExcluded: [],
        filesSkippedBinary: [],
        filesSkippedByLimit: [],
        filesWithErrors: [],
      };

      const result = formatSummaryBasicMetrics(metrics);

      expect(result).toContain('**No files to display**');
    });
  });

  describe('formatExcludedFiles', () => {
    it('should render details block with escaped file names', () => {
      const result = formatExcludedFiles(['dist/index.js', 'node_modules/@types/index.d.ts']);

      expect(result).toContain('<details>');
      expect(result).toContain('Files matching exclusion patterns');
      expect(result).toContain('dist/index.js');
      expect(result).toContain('node_modules/@types/index.d.ts');
    });

    it('should return empty string when no files provided', () => {
      expect(formatExcludedFiles([])).toBe('');
    });
  });

  describe('formatAppliedLabels', () => {
    it('should render header and labels when present', () => {
      const result = formatAppliedLabels(['size/large', 'category/docs']);

      expect(result).toContain('### 🏷️');
      expect(result).toContain('size/large');
      expect(result).toContain('category/docs');
    });

    it('should show no labels message when array is empty', () => {
      const result = formatAppliedLabels([]);

      expect(result).toContain('This PR has no labels.');
    });

    it('should render nothing when labels are undefined', () => {
      expect(formatAppliedLabels(undefined)).toBe('');
    });
  });

  describe('formatViolations', () => {
    it('should format no violations with success message', () => {
      const violations: Violations = {
        largeFiles: [],
        exceedsFileLines: [],
        exceedsAdditions: false,
        exceedsFileCount: false,
      };

      const result = formatViolations(violations, { includeHeader: true });

      expect(result).toContain('**No limit violations detected** ✅');
      expect(result).not.toContain('Violations');
    });

    it('should format large file violations', () => {
      const violations: Violations = {
        largeFiles: [
          {
            file: 'src/large.ts',
            actualValue: 2000000,
            limit: 1000000,
            violationType: 'size',
            severity: 'critical',
          },
          {
            file: 'src/big.ts',
            actualValue: 1500000,
            limit: 1000000,
            violationType: 'size',
            severity: 'warning',
          },
        ],
        exceedsFileLines: [],
        exceedsAdditions: false,
        exceedsFileCount: false,
      };

      const result = formatViolations(violations);

      expect(result).toContain('### 📊 Limits exceeded');
      expect(result).toContain('Files over the size limit: 2');
      expect(result).not.toContain('### 🚫 Large Files Detected');
      expect(result).not.toContain('| File Name | Size | Limit | Status |');
    });

    it('should format file lines violations', () => {
      const violations: Violations = {
        largeFiles: [],
        exceedsFileLines: [
          {
            file: 'src/long.ts',
            actualValue: 2000,
            limit: 1000,
            violationType: 'lines',
            severity: 'warning',
          },
        ],
        exceedsAdditions: false,
        exceedsFileCount: false,
      };

      const result = formatViolations(violations);

      expect(result).toContain('### 📊 Limits exceeded');
      expect(result).toContain('Files over the line limit: 1');
      expect(result).not.toContain('### ⚠️ Files Exceed Line Limit');
      expect(result).not.toContain('| File Name | Lines | Limit | Status |');
    });

    it('should format PR additions violation', () => {
      const violations: Violations = {
        largeFiles: [],
        exceedsFileLines: [],
        exceedsAdditions: true,
        exceedsFileCount: false,
      };

      const result = formatViolations(violations);

      expect(result).toContain('### 📊 Limits exceeded');
      expect(result).toContain('Counted additions exceed the limit');
    });

    it('should format file count violation', () => {
      const violations: Violations = {
        largeFiles: [],
        exceedsFileLines: [],
        exceedsAdditions: false,
        exceedsFileCount: true,
      };

      const result = formatViolations(violations);

      expect(result).toContain('### 📊 Limits exceeded');
      expect(result).toContain('The number of changed files exceeds the limit');
    });

    it('should format all violations combined', () => {
      const violations: Violations = {
        largeFiles: [
          {
            file: 'test.ts',
            actualValue: 2000000,
            limit: 1000000,
            violationType: 'size',
            severity: 'critical',
          },
        ],
        exceedsFileLines: [
          {
            file: 'long.ts',
            actualValue: 1500,
            limit: 1000,
            violationType: 'lines',
            severity: 'warning',
          },
        ],
        exceedsAdditions: true,
        exceedsFileCount: true,
      };

      const result = formatViolations(violations);

      expect(result).toContain('### 📊 Limits exceeded');
      expect(result).toContain('Files over the size limit: 1');
      expect(result).toContain('Files over the line limit: 1');
      expect(result).toContain('Counted additions exceed the limit');
      expect(result).toContain('The number of changed files exceeds the limit');
      expect(result).not.toContain('### 🚫 Large Files Detected');
      expect(result).not.toContain('### ⚠️ Files Exceed Line Limit');
    });

    it('should format without header when specified', () => {
      const violations: Violations = {
        largeFiles: [],
        exceedsFileLines: [],
        exceedsAdditions: true,
        exceedsFileCount: false,
      };

      const result = formatViolations(violations, { includeHeader: false });

      expect(result).not.toContain('### 📊 Limits exceeded');
      expect(result).toContain('Counted additions exceed the limit');
    });
  });

  describe('formatFileDetails', () => {
    it('keeps pipes inside the filename cell without changing ordinary code spans', () => {
      const metrics = { size: 100, lines: 10, additions: 2, deletions: 1 };
      const output = formatFileDetails(['a|b|c.ts', 'my_file[1].ts'].map(path => ({ ...metrics, path })));
      expect(output.trim().split('\n').slice(-2)).toEqual([
        '| `a\\|b\\|c.ts` | 100 B | 10 | +2/-1 |',
        '| `my_file[1].ts` | 100 B | 10 | +2/-1 |',
      ]);
    });

    it('should format file details table', () => {
      const files: FileMetrics[] = [
        {
          path: 'src/file1.ts',
          size: 50000,
          lines: 500,
          additions: 100,
          deletions: 20,
        },
        {
          path: 'src/file2.ts',
          size: 30000,
          lines: 300,
          additions: 50,
          deletions: 10,
        },
      ];

      const result = formatFileDetails(files);

      expect(result).toContain('### 📈 Largest Files');
      expect(result).toContain('| File Name | Size | Lines | Changes |');
      expect(result).toContain('src/file1.ts');
      expect(result).toContain('48.8 KB');
      expect(result).toContain('500');
      expect(result).toContain('+100/-20');
      expect(result).toContain('src/file2.ts');
    });

    it('should limit files when limit specified', () => {
      const files: FileMetrics[] = Array.from({ length: 15 }, (_, i) => ({
        path: `file${i}.ts`,
        size: 10000,
        lines: 100,
        additions: 10,
        deletions: 5,
      }));

      const result = formatFileDetails(files, 5);

      expect(result).toContain('file0.ts');
      expect(result).toContain('file4.ts');
      expect(result).not.toContain('file5.ts');
      expect(result).not.toContain('file10.ts');
    });

    it('should handle empty file list', () => {
      const result = formatFileDetails([]);

      expect(result).toBe('');
    });

    it('should sort files by size descending', () => {
      const files: FileMetrics[] = [
        { path: 'small.ts', size: 1000, lines: 10, additions: 5, deletions: 0 },
        { path: 'large.ts', size: 100000, lines: 1000, additions: 500, deletions: 100 },
        { path: 'medium.ts', size: 50000, lines: 500, additions: 100, deletions: 20 },
      ];

      const result = formatFileDetails(files);
      const lines = result.split('\n');
      const fileLines = lines.filter(line => line.includes('.ts'));

      expect(fileLines[0]).toContain('large.ts');
      expect(fileLines[1]).toContain('medium.ts');
      expect(fileLines[2]).toContain('small.ts');
    });
  });

  describe('escapeMarkdown', () => {
    it('should escape special markdown characters', () => {
      expect(escapeMarkdown('test_file.ts')).toBe('test\\_file.ts');
      expect(escapeMarkdown('test*file.ts')).toBe('test\\*file.ts');
      expect(escapeMarkdown('test[file].ts')).toBe('test\\[file\\].ts');
      expect(escapeMarkdown('test`file.ts')).toBe('test\\`file.ts');
    });

    it('should handle multiple special characters', () => {
      expect(escapeMarkdown('test_*[file].ts')).toBe('test\\_\\*\\[file\\].ts');
    });

    it('should not escape normal text', () => {
      expect(escapeMarkdown('normalfile.ts')).toBe('normalfile.ts');
    });

    it('should handle empty string', () => {
      expect(escapeMarkdown('')).toBe('');
    });
  });
  it('reports skipped files without a timestamp', () => {
    const output = formatBasicMetrics(
      {
        totalFiles: 1,
        totalAdditions: 10,
        excludedAdditions: 0,
        filesAnalyzed: [],
        filesExcluded: [],
        filesSkippedBinary: [],
        filesSkippedByLimit: ['a'],
        filesWithErrors: [],
      },
      { includeTimestamp: false },
    );
    expect(output).toContain('Files skipped at the file limit');
    expect(output).not.toContain('(UTC)');
  });
  it('marks capped lines and keeps the warning on the matching table row', () => {
    const file = { path: 'ab.ts', size: 100, lines: 101, isLineCountCapped: true, additions: 10, deletions: 0 };
    const output = formatFileAnalysis(
      {
        largeFiles: [],
        exceedsFileLines: [
          { file: file.path, actualValue: 101, limit: 100, violationType: 'lines', severity: 'warning' },
        ],
        exceedsAdditions: false,
        exceedsFileCount: false,
      },
      [file],
    );
    expect(output).toMatch(/ab\.ts.*101\+.*⚠️/);
  });
  it('keeps pipes inside the filename cell without changing ordinary code spans', () => {
    const metrics = { size: 100, lines: 10, additions: 2, deletions: 1 };
    const output = formatFileAnalysis(
      { largeFiles: [], exceedsFileLines: [], exceedsAdditions: false, exceedsFileCount: false },
      ['a|b|c.ts', 'my_file[1].ts'].map(path => ({ ...metrics, path })),
    );
    const rows = output.trim().split('\n').slice(-2);
    expect(rows).toEqual([
      '| `a\\|b\\|c.ts` | 100 B | 10 | +2/-1 | ✅ OK |',
      '| `my_file[1].ts` | 100 B | 10 | +2/-1 | ✅ OK |',
    ]);
  });
  it('escapes table delimiters', () => {
    expect(escapeMarkdown('a|b')).toBe('a\\|b');
  });
  it('keeps gate reasons on one line and escapes HTML', () => {
    const output = formatGateFailures([{ gate: 'fail_on_pr_size', reason: 'one\r\n<b>&', logMessage: 'failed' }]);
    expect(output).toContain('one &#60;b&#62;&#38;');
  });
});
