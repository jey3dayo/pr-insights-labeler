import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Violations } from '../src/errors';
import { changeLanguage, initializeI18n, resetI18n } from '../src/i18n';
import type { ComplexityConfig, ComplexityMetrics } from '../src/labeler-types';
import type { SummaryContext } from '../src/report-formatter';
import { formatBestPractices, formatImprovementActions, generateComplexitySummary } from '../src/report-formatter';

describe('ReportFormatter (complexity)', () => {
  beforeEach(() => {
    vi.setSystemTime(new Date('2025-10-18T15:30:00Z'));

    resetI18n();
    initializeI18n('en');
    changeLanguage('en');
  });

  afterEach(() => {
    vi.useRealTimers();
  });
  describe('generateComplexitySummary', () => {
    const baseContext: SummaryContext = {
      owner: 'test-owner',
      repo: 'test-repo',
      sha: 'abc123',
    };

    const baseConfig: ComplexityConfig = {
      enabled: true,
      thresholds: { medium: 10, high: 20 },
      exclude: [],
    };

    it('should generate summary with high complexity files', () => {
      const metrics: ComplexityMetrics = {
        maxComplexity: 25,
        avgComplexity: 15.5,
        analyzedFiles: 5,
        files: [
          {
            path: 'src/complex1.ts',
            complexity: 25,
            functions: [
              { name: 'complexFunc1', complexity: 15, loc: { start: 10, end: 50 } },
              { name: 'complexFunc2', complexity: 10, loc: { start: 60, end: 80 } },
            ],
          },
          {
            path: 'src/complex2.ts',
            complexity: 18,
            functions: [{ name: 'func1', complexity: 18, loc: { start: 5, end: 30 } }],
          },
        ],
        skippedFiles: [],
        syntaxErrorFiles: [],
        hasTsconfig: true,
      };

      const result = generateComplexitySummary(metrics, baseConfig, baseContext);

      expect(result).toContain('## 📊 Code Complexity Analysis');
      expect(result).toContain('Maximum Complexity');
      expect(result).toContain('25');
      expect(result).toContain('Average Complexity');
      expect(result).toContain('15.5');
      expect(result).toContain('High Complexity Files (Top 10)');
      expect(result).toContain('src/complex1.ts');
      expect(result).toContain('src/complex2.ts');
    });

    it('should display function details for high complexity files', () => {
      const metrics: ComplexityMetrics = {
        maxComplexity: 30,
        avgComplexity: 20,
        analyzedFiles: 1,
        files: [
          {
            path: 'src/multi-function.ts',
            complexity: 30,
            functions: [
              { name: 'func1', complexity: 15, loc: { start: 10, end: 50 } },
              { name: 'func2', complexity: 10, loc: { start: 60, end: 80 } },
              { name: 'func3', complexity: 8, loc: { start: 90, end: 110 } },
              { name: 'func4', complexity: 6, loc: { start: 120, end: 140 } },
              { name: 'func5', complexity: 4, loc: { start: 150, end: 160 } },
              { name: 'func6', complexity: 2, loc: { start: 170, end: 180 } },
              { name: 'func7', complexity: 1, loc: { start: 190, end: 195 } },
            ],
          },
        ],
        skippedFiles: [],
        syntaxErrorFiles: [],
        hasTsconfig: true,
      };

      const result = generateComplexitySummary(metrics, baseConfig, baseContext);

      expect(result).toContain('Function Complexity (Top 5)');
      expect(result).toContain('func1');
      expect(result).toContain('func2');
      expect(result).toContain('func3');
      expect(result).toContain('func4');
      expect(result).toContain('func5');
      expect(result).toContain('+2 more functions (not shown)');
    });

    it('should show remaining files message when more than 10 high complexity files', () => {
      const files = Array.from({ length: 15 }, (_, i) => ({
        path: `src/file${i + 1}.ts`,
        complexity: 15 + i,
        functions: [],
      }));

      const metrics: ComplexityMetrics = {
        maxComplexity: 29,
        avgComplexity: 20,
        analyzedFiles: 15,
        files,
        skippedFiles: [],
        syntaxErrorFiles: [],
        hasTsconfig: true,
      };

      const result = generateComplexitySummary(metrics, baseConfig, baseContext);

      expect(result).toContain('+5 more files exceed complexity threshold (not shown)');
    });

    it('should show all files below threshold message when no high complexity files', () => {
      const metrics: ComplexityMetrics = {
        maxComplexity: 5,
        avgComplexity: 3,
        analyzedFiles: 10,
        files: [
          { path: 'src/simple1.ts', complexity: 5, functions: [] },
          { path: 'src/simple2.ts', complexity: 3, functions: [] },
        ],
        skippedFiles: [],
        syntaxErrorFiles: [],
        hasTsconfig: true,
      };

      const result = generateComplexitySummary(metrics, baseConfig, baseContext);

      expect(result).toContain('✅ All files are below complexity threshold');
      expect(result).toContain('medium threshold: 10');
    });

    it('should display skipped files warning with various reasons', () => {
      const metrics: ComplexityMetrics = {
        maxComplexity: 10,
        avgComplexity: 5,
        analyzedFiles: 5,
        files: [],
        skippedFiles: [
          { path: 'large-file.ts', reason: 'too_large' },
          { path: 'binary-file.bin', reason: 'binary' },
          { path: 'error-file.ts', reason: 'analysis_failed', details: 'Parse error' },
          { path: 'timeout-file.ts', reason: 'timeout' },
        ],
        syntaxErrorFiles: [],
        hasTsconfig: true,
      };

      const result = generateComplexitySummary(metrics, baseConfig, baseContext);

      expect(result).toContain('⚠️ Skipped Files');
      expect(result).toContain('large-file.ts');
      expect(result).toContain('File size exceeded (1MB or more)');
      expect(result).toContain('binary-file.bin');
      expect(result).toContain('Binary file');
      expect(result).toContain('error-file.ts');
      expect(result).toContain('Parse error');
      expect(result).toContain('timeout-file.ts');
      expect(result).toContain('Timeout');
    });

    it('should display syntax error files warning', () => {
      const metrics: ComplexityMetrics = {
        maxComplexity: 10,
        avgComplexity: 5,
        analyzedFiles: 5,
        files: [],
        skippedFiles: [],
        syntaxErrorFiles: ['src/error1.ts', 'src/error2.ts'],
        hasTsconfig: true,
      };

      const result = generateComplexitySummary(metrics, baseConfig, baseContext);

      expect(result).toContain('⚠️ Syntax Error Files');
      expect(result).toContain('counted with complexity 0 in the metrics');
      expect(result).toContain('src/error1.ts');
      expect(result).toContain('src/error2.ts');
      expect(result).toContain('Syntax errors should be fixed by developers');
    });

    it('should display PR file truncation warning', () => {
      const metrics: ComplexityMetrics = {
        maxComplexity: 10,
        avgComplexity: 5,
        analyzedFiles: 3000,
        files: [],
        skippedFiles: [],
        syntaxErrorFiles: [],
        truncated: true,
        totalPRFiles: 3500,
        hasTsconfig: true,
      };

      const result = generateComplexitySummary(metrics, baseConfig, baseContext);

      expect(result).toContain('⚠️ PR File Count Limitation');
      expect(result).toContain('Total PR Files: 3,500');
      expect(result).toContain('Analyzed Files: 3,000');
      expect(result).toContain('Unanalyzed Files: 500');
      expect(result).toContain("GitHub API's 3000 file limit");
    });

    it('should display tsconfig not found warning', () => {
      const metrics: ComplexityMetrics = {
        maxComplexity: 10,
        avgComplexity: 5,
        analyzedFiles: 5,
        files: [],
        skippedFiles: [],
        syntaxErrorFiles: [],
        hasTsconfig: false,
      };

      const result = generateComplexitySummary(metrics, baseConfig, baseContext);

      expect(result).toContain('⚠️ tsconfig.json Not Found');
      expect(result).toContain('using default settings');
      expect(result).toContain("ecmaVersion: 'latest'");
    });

    it('should display all warnings in a complex scenario', () => {
      const files = Array.from({ length: 12 }, (_, i) => ({
        path: `src/complex${i + 1}.ts`,
        complexity: i === 0 ? 30 : 15 + i,
        functions:
          i === 0
            ? Array.from({ length: 7 }, (_, j) => ({
                name: `func${j + 1}`,
                complexity: 10 - j,
                loc: { start: j * 10, end: j * 10 + 8 },
              }))
            : [],
      }));

      const metrics: ComplexityMetrics = {
        maxComplexity: 30,
        avgComplexity: 18,
        analyzedFiles: 3000,
        files,
        skippedFiles: [{ path: 'large.ts', reason: 'too_large' }],
        syntaxErrorFiles: ['error.ts'],
        truncated: true,
        totalPRFiles: 3500,
        hasTsconfig: false,
      };

      const result = generateComplexitySummary(metrics, baseConfig, baseContext);

      expect(result).toContain('High Complexity Files (Top 10)');
      expect(result).toContain('Function Complexity (Top 5)');
      expect(result).toContain('+2 more files exceed complexity threshold');
      expect(result).toContain('⚠️ Skipped Files');
      expect(result).toContain('⚠️ Syntax Error Files');
      expect(result).toContain('⚠️ PR File Count Limitation');
      expect(result).toContain('⚠️ tsconfig.json Not Found');
    });
  });

  describe('formatImprovementActions', () => {
    it('should return empty string when no violations exist', () => {
      const violations: Violations = {
        largeFiles: [],
        exceedsFileLines: [],
        exceedsAdditions: false,
        exceedsFileCount: false,
      };

      const result = formatImprovementActions(violations);

      expect(result).toBe('');
    });

    it('should return improvement actions when violations exist', () => {
      const violations: Violations = {
        largeFiles: [
          {
            file: 'large-file.ts',
            actualValue: 2000000,
            limit: 1000000,
            violationType: 'size',
            severity: 'critical',
          },
        ],
        exceedsFileLines: [],
        exceedsAdditions: false,
        exceedsFileCount: false,
      };

      const result = formatImprovementActions(violations);

      expect(result).toContain('<details open>');
      expect(result).toContain('<summary><strong>💡');
      expect(result).toContain('Here are some ways to reduce your PR size');
    });

    it('should include all improvement sections', () => {
      const violations: Violations = {
        largeFiles: [],
        exceedsFileLines: [
          {
            file: 'long-file.ts',
            actualValue: 1000,
            limit: 500,
            violationType: 'lines',
            severity: 'warning',
          },
        ],
        exceedsAdditions: false,
        exceedsFileCount: false,
      };

      const result = formatImprovementActions(violations);

      expect(result).toContain('#### 📦 PR Splitting Strategies');
      expect(result).toContain('Split by feature');
      expect(result).toContain('Split by file groups');
      expect(result).toContain('Separate refactoring and new features');

      expect(result).toContain('#### 🔨 Large File Refactoring');
      expect(result).toContain('Split functions or classes into multiple files');
      expect(result).toContain('Extract common logic into separate modules');
      expect(result).toContain('Organize files by layer');

      expect(result).toContain('#### 📄 Handling Generated/Lock Files');
      expect(result).toContain('Lock files');
      expect(result).toContain('Manage build artifacts');
      expect(result).toContain('auto-generated code in separate PRs');
    });

    it('should return improvement actions when exceedsAdditions is true', () => {
      const violations: Violations = {
        largeFiles: [],
        exceedsFileLines: [],
        exceedsAdditions: true,
        exceedsFileCount: false,
      };

      const result = formatImprovementActions(violations);

      expect(result).not.toBe('');
      expect(result).toContain('<details open>');
      expect(result).toContain('<summary><strong>💡');
    });

    it('should return improvement actions when exceedsFileCount is true', () => {
      const violations: Violations = {
        largeFiles: [],
        exceedsFileLines: [],
        exceedsAdditions: false,
        exceedsFileCount: true,
      };

      const result = formatImprovementActions(violations);

      expect(result).not.toBe('');
      expect(result).toContain('<details open>');
      expect(result).toContain('<summary><strong>💡');
    });
  });

  describe('formatBestPractices', () => {
    const createViolations = (overrides: Partial<Violations> = {}): Violations => ({
      largeFiles: [],
      exceedsFileLines: [],
      exceedsAdditions: false,
      exceedsFileCount: false,
      ...overrides,
    });

    it('should return an empty string when no violations are present', () => {
      const result = formatBestPractices(createViolations());

      expect(result).toBe('');
    });

    it('should include only PR size guidelines when total additions exceed limit', () => {
      const result = formatBestPractices(createViolations({ exceedsAdditions: true }));

      expect(result).toContain('#### Recommended PR Size');
      expect(result).toContain('✅ **Recommended: Under 400 lines**');
      expect(result).not.toContain('#### File Size Guidelines');
      expect(result).not.toContain('#### Review Efficiency Tips');
    });

    it('should include only file size guidelines when large files are detected', () => {
      const result = formatBestPractices(
        createViolations({
          largeFiles: [
            {
              file: 'big-file.ts',
              actualValue: 15000,
              limit: 10000,
              violationType: 'size',
              severity: 'warning',
            },
          ],
        }),
      );

      expect(result).toContain('#### File Size Guidelines');
      expect(result).not.toContain('#### Recommended PR Size');
      expect(result).not.toContain('#### Review Efficiency Tips');
    });

    it('should include file size guidelines when line count violations occur', () => {
      const result = formatBestPractices(
        createViolations({
          exceedsFileLines: [
            {
              file: 'long-file.ts',
              actualValue: 1200,
              limit: 500,
              violationType: 'lines',
              severity: 'warning',
            },
          ],
        }),
      );

      expect(result).toContain('#### File Size Guidelines');
      expect(result).not.toContain('#### Recommended PR Size');
      expect(result).not.toContain('#### Review Efficiency Tips');
    });

    it('should include review efficiency tips when file count exceeds limit', () => {
      const result = formatBestPractices(createViolations({ exceedsFileCount: true }));

      expect(result).toContain('#### Review Efficiency Tips');
      expect(result).not.toContain('#### Recommended PR Size');
      expect(result).not.toContain('#### File Size Guidelines');
    });

    it('should include all relevant sections when multiple violations exist', () => {
      const result = formatBestPractices(
        createViolations({
          exceedsAdditions: true,
          exceedsFileCount: true,
          largeFiles: [
            {
              file: 'big-file.ts',
              actualValue: 15000,
              limit: 10000,
              violationType: 'size',
              severity: 'warning',
            },
          ],
        }),
      );

      expect(result).toContain('#### Recommended PR Size');
      expect(result).toContain('#### File Size Guidelines');
      expect(result).toContain('#### Review Efficiency Tips');
    });

    it('should render content inside a collapsible details block', () => {
      const result = formatBestPractices(createViolations({ exceedsAdditions: true }));

      expect(result.startsWith('<details>')).toBe(true);
      expect(result).toContain('<summary>📚 Best Practices (Click to expand)</summary>');
      expect(result.trim().endsWith('</details>')).toBe(true);
    });
  });
});
