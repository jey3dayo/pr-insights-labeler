import { beforeEach, describe, expect, it } from 'vite-plus/test';

import type { FailureEvaluationInput } from '../src/failure-evaluator';
import { evaluateFailureConditions } from '../src/failure-evaluator';
import { changeLanguage, initializeI18n } from '../src/i18n';
import type { Config } from '../src/input-mapper';

describe('FailureEvaluator', () => {
  beforeEach(() => {
    initializeI18n('en');
    changeLanguage('en');
  });

  const createBaseConfig = (): Config => ({
    fileSizeLimit: 100000,
    fileSizeLimitEnabled: true,
    fileLinesLimit: 500,
    fileLinesLimitEnabled: true,
    prAdditionsLimitEnabled: true,
    prFilesLimitEnabled: true,
    prAdditionsLimit: 5000,
    prFilesLimit: 50,
    sizeEnabled: true,
    sizeThresholds: { small: 200, medium: 500, large: 1000, xlarge: 3000 },
    categoryEnabled: true,
    riskEnabled: true,
    largeFilesLabel: 'auto/large-files',
    tooManyFilesLabel: 'auto/too-many-files',
    tooManyLinesLabel: 'auto/too-many-lines',
    excessiveChangesLabel: 'auto/excessive-changes',
    skipDraftPr: true,
    commentOnPr: 'auto',
    failOnLargeFiles: false,
    failOnTooManyFiles: false,
    failOnPrSize: '',
    enableSummary: true,
    additionalExcludePatterns: [],
    githubToken: 'test-token',
    enableDirectoryLabeling: false,
    directoryLabelerConfigPath: '.github/directory-labeler.yml',
    maxLabels: 10,
    useDefaultExcludes: true,
    language: 'en',
  });

  describe('evaluateFailureConditions', () => {
    describe('fail_on_large_files', () => {
      it('should detect large files from label', () => {
        const config = createBaseConfig();
        config.failOnLargeFiles = true;

        const input: FailureEvaluationInput = {
          config,
          appliedLabels: ['auto/large-files'],
          violations: {
            largeFiles: [],
            exceedsFileLines: [],
            exceedsAdditions: false,
            exceedsFileCount: false,
          },
          metrics: { totalAdditions: 100, totalFiles: 1 },
          sizeThresholds: config.sizeThresholds,
        };

        const failures = evaluateFailureConditions(input);
        expect(failures).toHaveLength(1);
        expect(failures[0]?.logMessage).toContain('Large files detected');
        expect(failures[0]).toMatchObject({
          gate: 'fail_on_large_files',
          reason: 'The PR has the configured label “auto/large-files”.',
        });
      });

      it.each([[], ['auto/large-files']].map(appliedLabels => ({ appliedLabels })))(
        'reports measured size once with labels $appliedLabels',
        ({ appliedLabels }) => {
          const config = createBaseConfig();
          config.failOnLargeFiles = true;

          const input: FailureEvaluationInput = {
            config,
            appliedLabels,
            violations: {
              largeFiles: [
                {
                  file: 'large-file.ts',
                  violationType: 'size',
                  severity: 'critical',
                  actualValue: 200000,
                  limit: config.fileSizeLimit,
                },
              ],
              exceedsFileLines: [],
              exceedsAdditions: false,
              exceedsFileCount: false,
            },
            metrics: { totalAdditions: 100, totalFiles: 1 },
            sizeThresholds: config.sizeThresholds,
          };

          const failures = evaluateFailureConditions(input);
          expect(failures).toHaveLength(1);
          expect(failures[0]?.reason).toContain('200,000');
          expect(failures[0]?.logMessage).toContain('Large files detected');
        },
      );

      it('should detect too-many-lines from label', () => {
        const config = createBaseConfig();
        config.failOnLargeFiles = true;

        const input: FailureEvaluationInput = {
          config,
          appliedLabels: ['auto/too-many-lines'],
          violations: {
            largeFiles: [],
            exceedsFileLines: [],
            exceedsAdditions: false,
            exceedsFileCount: false,
          },
          metrics: { totalAdditions: 100, totalFiles: 1 },
          sizeThresholds: config.sizeThresholds,
        };

        const failures = evaluateFailureConditions(input);
        expect(failures).toHaveLength(1);
        expect(failures[0]?.logMessage).toContain('Files with too many lines detected');
      });

      it('should detect too-many-lines from violation', () => {
        const config = createBaseConfig();
        config.failOnLargeFiles = true;

        const input: FailureEvaluationInput = {
          config,
          appliedLabels: [],
          violations: {
            largeFiles: [],
            exceedsFileLines: [
              {
                file: 'long-file.ts',
                violationType: 'lines',
                severity: 'warning',
                actualValue: 1000,
                limit: 500,
              },
            ],
            exceedsAdditions: false,
            exceedsFileCount: false,
          },
          metrics: { totalAdditions: 100, totalFiles: 1 },
          sizeThresholds: config.sizeThresholds,
        };

        const failures = evaluateFailureConditions(input);
        expect(failures).toHaveLength(1);
        expect(failures[0]?.logMessage).toContain('Files with too many lines detected');
      });

      it('should ignore large-files when file size checks are disabled', () => {
        const config = createBaseConfig();
        config.failOnLargeFiles = true;
        config.fileSizeLimitEnabled = false;

        const input: FailureEvaluationInput = {
          config,
          appliedLabels: ['auto/large-files'],
          violations: {
            largeFiles: [
              {
                file: 'large-file.ts',
                violationType: 'size',
                severity: 'critical',
                actualValue: 999999,
                limit: 100000,
              },
            ],
            exceedsFileLines: [],
            exceedsAdditions: false,
            exceedsFileCount: false,
          },
          metrics: { totalAdditions: 100, totalFiles: 1 },
          sizeThresholds: config.sizeThresholds,
        };

        const failures = evaluateFailureConditions(input);
        expect(failures).toHaveLength(0);
      });

      it('should skip too-many-lines when line limit checks are disabled', () => {
        const config = createBaseConfig();
        config.failOnLargeFiles = true;
        config.fileLinesLimitEnabled = false;

        const input: FailureEvaluationInput = {
          config,
          appliedLabels: ['auto/too-many-lines'],
          violations: {
            largeFiles: [],
            exceedsFileLines: [
              {
                file: 'long-file.ts',
                violationType: 'lines',
                severity: 'warning',
                actualValue: 1200,
                limit: 500,
              },
            ],
            exceedsAdditions: false,
            exceedsFileCount: false,
          },
          metrics: { totalAdditions: 100, totalFiles: 1 },
          sizeThresholds: config.sizeThresholds,
        };

        const failures = evaluateFailureConditions(input);
        expect(failures).toHaveLength(0);
      });

      it('should handle both largeFiles and tooManyLines simultaneously (no duplication)', () => {
        const config = createBaseConfig();
        config.failOnLargeFiles = true;

        const input: FailureEvaluationInput = {
          config,
          appliedLabels: ['auto/large-files', 'auto/too-many-lines'],
          violations: {
            largeFiles: [
              {
                file: 'large-file.ts',
                violationType: 'size',
                severity: 'critical',
                actualValue: 200000,
                limit: config.fileSizeLimit,
              },
            ],
            exceedsFileLines: [
              {
                file: 'long-file.ts',
                reason: 'lines',
                size: 50000,
                lines: 1000,
                additions: 100,
                deletions: 50,
              },
            ],
            exceedsAdditions: false,
            exceedsFileCount: false,
          },
          metrics: { totalAdditions: 100, totalFiles: 1 },
          sizeThresholds: config.sizeThresholds,
        };

        const failures = evaluateFailureConditions(input);
        expect(failures).toHaveLength(2);
        expect(failures.some(f => f.logMessage.includes('Large files detected'))).toBe(true);
        expect(failures.some(f => f.logMessage.includes('Files with too many lines detected'))).toBe(true);
      });

      it('should not fail when disabled', () => {
        const config = createBaseConfig();
        config.failOnLargeFiles = false;

        const input: FailureEvaluationInput = {
          config,
          appliedLabels: ['auto/large-files'],
          violations: {
            largeFiles: [
              {
                file: 'large-file.ts',
                violationType: 'size',
                severity: 'critical',
                actualValue: 200000,
                limit: config.fileSizeLimit,
              },
            ],
            exceedsFileLines: [],
            exceedsAdditions: false,
            exceedsFileCount: false,
          },
          metrics: { totalAdditions: 100, totalFiles: 1 },
          sizeThresholds: config.sizeThresholds,
        };

        const failures = evaluateFailureConditions(input);
        expect(failures).toHaveLength(0);
      });
    });

    describe('fail_on_too_many_files', () => {
      it('should detect too many files from label', () => {
        const config = createBaseConfig();
        config.failOnTooManyFiles = true;

        const input: FailureEvaluationInput = {
          config,
          appliedLabels: ['auto/too-many-files'],
          violations: {
            largeFiles: [],
            exceedsFileLines: [],
            exceedsAdditions: false,
            exceedsFileCount: false,
          },
          metrics: { totalAdditions: 100, totalFiles: 1 },
          sizeThresholds: config.sizeThresholds,
        };

        const failures = evaluateFailureConditions(input);
        expect(failures).toHaveLength(1);
        expect(failures[0]?.logMessage).toContain('Too many files in PR');
      });

      it('should detect too many files from violation', () => {
        const config = createBaseConfig();
        config.failOnTooManyFiles = true;

        const input: FailureEvaluationInput = {
          config,
          appliedLabels: [],
          violations: {
            largeFiles: [],
            exceedsFileLines: [],
            exceedsAdditions: false,
            exceedsFileCount: true,
          },
          metrics: { totalAdditions: 100, totalFiles: 1 },
          sizeThresholds: config.sizeThresholds,
        };

        const failures = evaluateFailureConditions(input);
        expect(failures).toHaveLength(1);
        expect(failures[0]?.logMessage).toContain('Too many files in PR');
      });

      it('should not fail when disabled', () => {
        const config = createBaseConfig();
        config.failOnTooManyFiles = false;

        const input: FailureEvaluationInput = {
          config,
          appliedLabels: ['auto/too-many-files'],
          violations: {
            largeFiles: [],
            exceedsFileLines: [],
            exceedsAdditions: false,
            exceedsFileCount: true,
          },
          metrics: { totalAdditions: 100, totalFiles: 1 },
          sizeThresholds: config.sizeThresholds,
        };

        const failures = evaluateFailureConditions(input);
        expect(failures).toHaveLength(0);
      });

      it('should ignore too many files when file count check is disabled', () => {
        const config = createBaseConfig();
        config.failOnTooManyFiles = true;
        config.prFilesLimitEnabled = false;

        const input: FailureEvaluationInput = {
          config,
          appliedLabels: ['auto/too-many-files'],
          violations: {
            largeFiles: [],
            exceedsFileLines: [],
            exceedsAdditions: false,
            exceedsFileCount: true,
          },
          metrics: { totalAdditions: 100, totalFiles: 1 },
          sizeThresholds: config.sizeThresholds,
        };

        const failures = evaluateFailureConditions(input);
        expect(failures).toHaveLength(0);
      });
    });
  });
});
