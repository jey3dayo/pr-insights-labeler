import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Violations } from '../src/errors';
import type { AnalysisResult, FileMetrics } from '../src/file-metrics';
import { changeLanguage, initializeI18n, resetI18n } from '../src/i18n';
import type { ComplexityConfig, ComplexityMetrics } from '../src/labeler-types';
import type { SummaryContext } from '../src/report-formatter';
import {
  formatAppliedLabels,
  formatBasicMetrics,
  formatBestPractices,
  formatExcludedFiles,
  formatFileAnalysis,
  formatFileDetails,
  formatImprovementActions,
  formatSummaryBasicMetrics,
  formatViolations,
  generateComplexitySummary,
} from '../src/report-formatter';

describe('ReportFormatter (snapshots)', () => {
  beforeEach(() => {
    vi.setSystemTime(new Date('2025-10-18T15:30:00Z'));

    resetI18n();
    initializeI18n('en');
    changeLanguage('en');
  });

  afterEach(() => {
    vi.useRealTimers();
  });
  describe('Summary Output Snapshots (Multilingual)', () => {
    interface TestContext {
      analysisResult: AnalysisResult;
      hasViolations: boolean;
      prContext: { owner: string; repo: string; pullNumber: number };
      complexityMetrics: ComplexityMetrics;
      complexityConfig: ComplexityConfig;
      labels: string[];
      summaryContext: SummaryContext;
    }

    const createTestContext = (): TestContext => {
      const fileMetrics: FileMetrics = {
        path: 'src/example.ts',
        size: 51200,
        lines: 450,
        additions: 120,
        deletions: 30,
      };

      const violations: Violations = {
        largeFiles: [
          {
            file: 'src/example.ts',
            actualValue: 51200,
            limit: 10000,
            violationType: 'size',
            severity: 'warning',
          },
        ],
        exceedsFileLines: [],
        exceedsAdditions: false,
        exceedsFileCount: false,
      };

      const analysisResult: AnalysisResult = {
        metrics: {
          totalFiles: 10,
          totalAdditions: 500,
          excludedAdditions: 180,
          filesAnalyzed: [fileMetrics],
          filesExcluded: ['node_modules/package.json', 'dist/index.js'],
          filesSkippedBinary: ['icon.png', 'logo.svg'],
          filesSkippedByLimit: [],
          filesWithErrors: [],
        },
        violations,
      };

      const complexityMetrics: ComplexityMetrics = {
        maxComplexity: 15,
        avgComplexity: 5.2,
        analyzedFiles: 15,
        files: [
          {
            path: 'src/complex.ts',
            complexity: 15,
            functions: [
              { name: 'processData', complexity: 15, loc: { start: 42, end: 58 } },
              { name: 'validateInput', complexity: 8, loc: { start: 120, end: 135 } },
            ],
          },
        ],
        syntaxErrorFiles: [],
        skippedFiles: [],
        truncated: false,
        hasTsconfig: true,
      };

      const complexityConfig: ComplexityConfig = {
        enabled: true,
        thresholds: { medium: 10, high: 20 },
        maxFileSize: 1048576,
        timeout: 30000,
        excludePatterns: [],
      };

      const summaryContext: SummaryContext = {
        owner: 'test',
        repo: 'repo',
        sha: 'abc123def456',
      };

      return {
        analysisResult,
        hasViolations: true,
        prContext: { owner: 'test', repo: 'repo', pullNumber: 123 },
        complexityMetrics,
        complexityConfig,
        labels: ['size/large', 'complexity/medium'],
        summaryContext,
      };
    };

    beforeEach(() => {
      resetI18n();
    });

    it('should match English snapshot', () => {
      initializeI18n('en');
      changeLanguage('en');

      const context = createTestContext();
      const basicMetrics = formatSummaryBasicMetrics(context.analysisResult.metrics);
      const violations = formatViolations(context.analysisResult.violations);
      const complexitySummary = generateComplexitySummary(
        context.complexityMetrics,
        context.complexityConfig,
        context.summaryContext,
      );
      const fileDetails = formatFileDetails(context.analysisResult.metrics.filesAnalyzed, 10);
      const improvementActions = formatImprovementActions(context.analysisResult.violations);
      const bestPractices = formatBestPractices(context.analysisResult.violations, context.analysisResult.metrics);
      const excludedFiles = formatExcludedFiles(context.analysisResult.metrics.filesExcluded);
      const appliedLabels = formatAppliedLabels(context.labels);

      expect(basicMetrics).toMatchSnapshot('basic-metrics-en');
      expect(violations).toMatchSnapshot('violations-en');
      expect(complexitySummary).toMatchSnapshot('complexity-summary-en');
      expect(fileDetails).toMatchSnapshot('file-details-en');
      expect(improvementActions).toMatchSnapshot('improvement-actions-en');
      expect(bestPractices).toMatchSnapshot('best-practices-en');
      expect(excludedFiles).toMatchSnapshot('excluded-files-en');
      expect(appliedLabels).toMatchSnapshot('applied-labels-en');
    });

    it('should match Japanese snapshot', () => {
      initializeI18n('ja');
      changeLanguage('ja');

      const context = createTestContext();
      const basicMetrics = formatSummaryBasicMetrics(context.analysisResult.metrics);
      const violations = formatViolations(context.analysisResult.violations);
      const complexitySummary = generateComplexitySummary(
        context.complexityMetrics,
        context.complexityConfig,
        context.summaryContext,
      );
      const fileDetails = formatFileDetails(context.analysisResult.metrics.filesAnalyzed, 10);
      const improvementActions = formatImprovementActions(context.analysisResult.violations);
      const bestPractices = formatBestPractices(context.analysisResult.violations, context.analysisResult.metrics);
      const excludedFiles = formatExcludedFiles(context.analysisResult.metrics.filesExcluded);
      const appliedLabels = formatAppliedLabels(context.labels);

      expect(basicMetrics).toMatchSnapshot('basic-metrics-ja');
      expect(violations).toMatchSnapshot('violations-ja');
      expect(complexitySummary).toMatchSnapshot('complexity-summary-ja');
      expect(fileDetails).toMatchSnapshot('file-details-ja');
      expect(improvementActions).toMatchSnapshot('improvement-actions-ja');
      expect(bestPractices).toMatchSnapshot('best-practices-ja');
      expect(excludedFiles).toMatchSnapshot('excluded-files-ja');
      expect(appliedLabels).toMatchSnapshot('applied-labels-ja');
    });

    it('should detect regression in English output', () => {
      initializeI18n('en');
      changeLanguage('en');

      const context = createTestContext();
      const output1 = formatBasicMetrics(context.analysisResult.metrics);
      const output2 = formatBasicMetrics(context.analysisResult.metrics);

      expect(output1).toBe(output2);
      expect(output1).toContain('Total Additions');
      expect(output1).not.toContain('合計追加行数');
    });

    it('should detect regression in Japanese output', () => {
      initializeI18n('ja');
      changeLanguage('ja');

      const context = createTestContext();
      const output1 = formatBasicMetrics(context.analysisResult.metrics);
      const output2 = formatBasicMetrics(context.analysisResult.metrics);

      expect(output1).toBe(output2);
      expect(output1).toContain('総追加行数');
      expect(output1).not.toContain('Total Additions');
    });
  });

  describe('formatFileAnalysis', () => {
    it('should return empty string when no files provided', () => {
      const violations: Violations = {
        largeFiles: [],
        exceedsFileLines: [],
        exceedsAdditions: false,
        exceedsFileCount: false,
      };
      const result = formatFileAnalysis(violations, [], 10);
      expect(result).toBe('');
    });

    it('should format unified table with OK status for files without violations', () => {
      const violations: Violations = {
        largeFiles: [],
        exceedsFileLines: [],
        exceedsAdditions: false,
        exceedsFileCount: false,
      };
      const files: FileMetrics[] = [
        {
          path: 'src/index.ts',
          size: 19400,
          lines: 501,
          additions: 85,
          deletions: 87,
        },
        {
          path: 'src/utils.ts',
          size: 5000,
          lines: 150,
          additions: 20,
          deletions: 10,
        },
      ];

      const result = formatFileAnalysis(violations, files, 10);

      expect(result).toContain('### 📊 File Analysis');
      expect(result).toContain('src/index.ts');
      expect(result).toContain('18.9 KB');
      expect(result).toContain('501');
      expect(result).toContain('+85/-87');
      expect(result).toContain('✅ OK');
      expect(result).toContain('src/utils.ts');
      expect(result).toContain('4.9 KB');
      expect(result).toContain('150');
      expect(result).toContain('+20/-10');
    });

    it('should show line exceed status for files violating line limits', () => {
      const violations: Violations = {
        largeFiles: [],
        exceedsFileLines: [
          {
            file: 'src/index.ts',
            limit: 500,
            actualValue: 501,
            severity: 'warning',
          },
        ],
        exceedsAdditions: false,
        exceedsFileCount: false,
      };
      const files: FileMetrics[] = [
        {
          path: 'src/index.ts',
          size: 19400,
          lines: 501,
          additions: 85,
          deletions: 87,
        },
        {
          path: 'src/utils.ts',
          size: 5000,
          lines: 150,
          additions: 20,
          deletions: 10,
        },
      ];

      const result = formatFileAnalysis(violations, files, 10);

      expect(result).toContain('src/index.ts');
      expect(result).toContain('⚠️ Line Exceed (500)');
      expect(result).toContain('src/utils.ts');
      expect(result).toContain('✅ OK');
    });

    it('should show size exceed status for files violating size limits', () => {
      const violations: Violations = {
        largeFiles: [
          {
            file: 'src/large.ts',
            limit: 10000,
            actualValue: 50000,
            severity: 'critical',
          },
        ],
        exceedsFileLines: [],
        exceedsAdditions: false,
        exceedsFileCount: false,
      };
      const files: FileMetrics[] = [
        {
          path: 'src/large.ts',
          size: 50000,
          lines: 1000,
          additions: 500,
          deletions: 200,
        },
        {
          path: 'src/small.ts',
          size: 5000,
          lines: 150,
          additions: 20,
          deletions: 10,
        },
      ];

      const result = formatFileAnalysis(violations, files, 10);

      expect(result).toContain('src/large.ts');
      expect(result).toContain('🚫 Size Exceed (9.8 KB)');
      expect(result).toContain('src/small.ts');
      expect(result).toContain('✅ OK');
    });

    it('should prioritize line violations over size violations', () => {
      const violations: Violations = {
        largeFiles: [
          {
            file: 'src/both.ts',
            limit: 10000,
            actualValue: 50000,
            severity: 'critical',
          },
        ],
        exceedsFileLines: [
          {
            file: 'src/both.ts',
            limit: 500,
            actualValue: 1000,
            severity: 'warning',
          },
        ],
        exceedsAdditions: false,
        exceedsFileCount: false,
      };
      const files: FileMetrics[] = [
        {
          path: 'src/both.ts',
          size: 50000,
          lines: 1000,
          additions: 500,
          deletions: 200,
        },
      ];

      const result = formatFileAnalysis(violations, files, 10);

      expect(result).toContain('⚠️ Line Exceed (500)');
      expect(result).not.toContain('Size Exceed');
    });

    it('should sort files by size descending', () => {
      const violations: Violations = {
        largeFiles: [],
        exceedsFileLines: [],
        exceedsAdditions: false,
        exceedsFileCount: false,
      };
      const files: FileMetrics[] = [
        {
          path: 'src/small.ts',
          size: 5000,
          lines: 150,
          additions: 20,
          deletions: 10,
        },
        {
          path: 'src/large.ts',
          size: 50000,
          lines: 1000,
          additions: 500,
          deletions: 200,
        },
        {
          path: 'src/medium.ts',
          size: 25000,
          lines: 500,
          additions: 250,
          deletions: 100,
        },
      ];

      const result = formatFileAnalysis(violations, files, 10);

      const largeIndex = result.indexOf('src/large.ts');
      const mediumIndex = result.indexOf('src/medium.ts');
      const smallIndex = result.indexOf('src/small.ts');

      expect(largeIndex).toBeLessThan(mediumIndex);
      expect(mediumIndex).toBeLessThan(smallIndex);
    });

    it('should limit results to specified limit', () => {
      const violations: Violations = {
        largeFiles: [],
        exceedsFileLines: [],
        exceedsAdditions: false,
        exceedsFileCount: false,
      };
      const files: FileMetrics[] = Array.from({ length: 15 }, (_, i) => ({
        path: `src/file${i}.ts`,
        size: 10000 - i * 100,
        lines: 200,
        additions: 50,
        deletions: 20,
      }));

      const result = formatFileAnalysis(violations, files, 5);

      const fileMatches = result.match(/src\/file\d+\.ts/g);
      expect(fileMatches).toHaveLength(5);
      expect(result).toContain('src/file0.ts');
      expect(result).not.toContain('src/file10.ts');
    });

    it('should handle Japanese language', () => {
      changeLanguage('ja');

      const violations: Violations = {
        largeFiles: [],
        exceedsFileLines: [
          {
            file: 'src/index.ts',
            limit: 500,
            actualValue: 501,
            severity: 'warning',
          },
        ],
        exceedsAdditions: false,
        exceedsFileCount: false,
      };
      const files: FileMetrics[] = [
        {
          path: 'src/index.ts',
          size: 19400,
          lines: 501,
          additions: 85,
          deletions: 87,
        },
      ];

      const result = formatFileAnalysis(violations, files, 10);

      expect(result).toContain('### 📊 ファイル分析結果');
      expect(result).toContain('⚠️ 行数超過 (500)');
      expect(result).not.toContain('File Analysis');
      expect(result).not.toContain('Line Exceed');

      changeLanguage('en');
    });
  });
});
