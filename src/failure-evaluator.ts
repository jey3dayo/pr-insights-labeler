import type { Violations } from './errors/index.js';
import { t } from './i18n.js';
import type { Config } from './input-mapper.js';
import type { SizeThresholds } from './parsers/action-input-parsers.js';
import { calculateSizeCategory, compareSizeThreshold } from './size-comparison.js';
import type { Metrics } from './types/analysis.js';
import { formatNumber } from './utils/formatting.js';

export interface FailureEvaluationInput {
  config: Config;
  appliedLabels: string[] | undefined;
  violations: Violations;
  metrics: Pick<Metrics, 'totalAdditions' | 'totalFiles'>;
  sizeThresholds: SizeThresholds;
}

export interface GateFailure {
  gate: 'fail_on_large_files' | 'fail_on_too_many_files' | 'fail_on_pr_size';
  logMessage: string;
  reason: string;
}

export function evaluateFailureConditions(input: FailureEvaluationInput): GateFailure[] {
  const { config, appliedLabels, violations, metrics, sizeThresholds } = input;
  const failures: GateFailure[] = [];

  function addFailure(gate: GateFailure['gate'], logKey: string, label: string, measuredReason?: string): void {
    if (measuredReason !== undefined || appliedLabels?.includes(label)) {
      failures.push({
        gate,
        logMessage: t('logs', logKey),
        reason: measuredReason ?? t('common', 'gateFailures.labelPresent', { label }),
      });
    }
  }

  if (config.failOnLargeFiles && config.fileSizeLimitEnabled) {
    const [file] = violations.largeFiles;
    addFailure(
      'fail_on_large_files',
      'failures.largeFiles',
      config.largeFilesLabel,
      file &&
        t('common', 'gateFailures.fileSize', {
          actual: formatNumber(file.actualValue),
          limit: formatNumber(file.limit),
        }),
    );
  }

  if (config.failOnTooManyFiles && config.prFilesLimitEnabled) {
    addFailure(
      'fail_on_too_many_files',
      'failures.tooManyFiles',
      config.tooManyFilesLabel,
      violations.exceedsFileCount
        ? t('common', 'gateFailures.fileCount', {
            actual: formatNumber(metrics.totalFiles),
            limit: formatNumber(config.prFilesLimit),
          })
        : undefined,
    );
  }

  if (config.failOnLargeFiles && config.fileLinesLimitEnabled) {
    const [file] = violations.exceedsFileLines;
    addFailure(
      'fail_on_large_files',
      'failures.tooManyLines',
      config.tooManyLinesLabel,
      file &&
        t('common', 'gateFailures.fileLines', {
          actual: formatNumber(file.actualValue),
          limit: formatNumber(file.limit),
        }),
    );
  }

  if (config.failOnPrSize !== '' && config.prAdditionsLimitEnabled) {
    addFailure(
      'fail_on_pr_size',
      'failures.excessiveChanges',
      config.excessiveChangesLabel,
      violations.exceedsAdditions
        ? t('common', 'gateFailures.additions', {
            actual: formatNumber(metrics.totalAdditions),
            limit: formatNumber(config.prAdditionsLimit),
          })
        : undefined,
    );
  }

  if (config.failOnPrSize !== '') {
    const sizeLabel = appliedLabels?.find(l => l.startsWith('size/'));
    const actualSize = sizeLabel
      ? sizeLabel.replace(/^size\//, '')
      : calculateSizeCategory(metrics.totalAdditions, sizeThresholds);

    if (compareSizeThreshold(actualSize, config.failOnPrSize)) {
      failures.push({
        gate: 'fail_on_pr_size',
        logMessage: t('logs', 'failures.prSize', { size: actualSize, threshold: config.failOnPrSize }),
        reason: t('common', 'gateFailures.prSize', {
          size: actualSize.replace(/^size\//, ''),
          threshold: config.failOnPrSize,
        }),
      });
    }
  }

  return failures;
}
