import { beforeEach, describe, expect, it } from 'vitest';

import { initializeI18n, resetI18n } from '../src/i18n.js';
import { decideLabels, decideViolationLabels } from '../src/label-decision-engine';
import { DEFAULT_LABELER_CONFIG, type PRMetrics } from '../src/labeler-types';
import {} from './__fixtures__/index.js';

describe('Label Decision Engine (violations)', () => {
  const emptyViolations = {
    largeFiles: [],
    exceedsFileLines: [],
    exceedsAdditions: false,
    exceedsFileCount: false,
  };

  describe('decideViolationLabels', () => {
    it('should return empty arrays when no violations', () => {
      const result = decideViolationLabels(emptyViolations);
      expect(result.labels).toEqual([]);
      expect(result.reasoning).toEqual([]);
    });

    it('should add auto/large-files label when largeFiles violation exists', () => {
      const violations = {
        ...emptyViolations,
        largeFiles: [
          {
            file: 'large.ts',
            actualValue: 2048000,
            limit: 1048576,
            violationType: 'size' as const,
            severity: 'critical' as const,
          },
        ],
      };
      const result = decideViolationLabels(violations);
      expect(result.labels).toContain('auto/large-files');
      expect(result.reasoning).toHaveLength(1);
      expect(result.reasoning[0]?.category).toBe('violation');
      expect(result.reasoning[0]?.matchedFiles).toEqual(['large.ts']);
    });

    it('should add auto/too-many-lines label when exceedsFileLines violation exists', () => {
      const violations = {
        ...emptyViolations,
        exceedsFileLines: [
          {
            file: 'long.ts',
            actualValue: 600,
            limit: 500,
            violationType: 'lines' as const,
            severity: 'warning' as const,
          },
        ],
      };
      const result = decideViolationLabels(violations);
      expect(result.labels).toContain('auto/too-many-lines');
      expect(result.reasoning).toHaveLength(1);
      expect(result.reasoning[0]?.category).toBe('violation');
      expect(result.reasoning[0]?.matchedFiles).toEqual(['long.ts']);
    });

    it('should add auto/excessive-changes label when exceedsAdditions is true', () => {
      const violations = {
        ...emptyViolations,
        exceedsAdditions: true,
      };
      const result = decideViolationLabels(violations);
      expect(result.labels).toContain('auto/excessive-changes');
      expect(result.reasoning).toHaveLength(1);
      expect(result.reasoning[0]?.category).toBe('violation');
      expect(result.reasoning[0]?.matchedFiles).toEqual([]);
    });

    it('should add auto/too-many-files label when exceedsFileCount is true', () => {
      const violations = {
        ...emptyViolations,
        exceedsFileCount: true,
      };
      const result = decideViolationLabels(violations);
      expect(result.labels).toContain('auto/too-many-files');
      expect(result.reasoning).toHaveLength(1);
      expect(result.reasoning[0]?.category).toBe('violation');
      expect(result.reasoning[0]?.matchedFiles).toEqual([]);
    });

    it('should add multiple violation labels when multiple violations exist', () => {
      const violations = {
        largeFiles: [
          {
            file: 'large.ts',
            actualValue: 2048000,
            limit: 1048576,
            violationType: 'size' as const,
            severity: 'critical' as const,
          },
        ],
        exceedsFileLines: [
          {
            file: 'long.ts',
            actualValue: 600,
            limit: 500,
            violationType: 'lines' as const,
            severity: 'warning' as const,
          },
        ],
        exceedsAdditions: true,
        exceedsFileCount: true,
      };
      const result = decideViolationLabels(violations);
      expect(result.labels).toHaveLength(4);
      expect(result.labels).toContain('auto/large-files');
      expect(result.labels).toContain('auto/too-many-lines');
      expect(result.labels).toContain('auto/excessive-changes');
      expect(result.labels).toContain('auto/too-many-files');
      expect(result.reasoning).toHaveLength(4);
    });

    it('should use custom violation label names when provided', () => {
      const violations = {
        largeFiles: [
          {
            file: 'large.ts',
            actualValue: 2048000,
            limit: 1048576,
            violationType: 'size' as const,
            severity: 'critical' as const,
          },
        ],
        exceedsFileLines: [
          {
            file: 'long.ts',
            actualValue: 600,
            limit: 500,
            violationType: 'lines' as const,
            severity: 'warning' as const,
          },
        ],
        exceedsAdditions: true,
        exceedsFileCount: true,
      };
      const result = decideViolationLabels(violations, {
        largeFiles: 'custom/large-files',
        tooManyFiles: 'custom/too-many-files',
        tooManyLines: 'custom/too-many-lines',
        excessiveChanges: 'custom/excessive-changes',
      });
      expect(result.labels).toEqual(
        expect.arrayContaining([
          'custom/large-files',
          'custom/too-many-lines',
          'custom/excessive-changes',
          'custom/too-many-files',
        ]),
      );
      expect(result.labels).not.toContain('auto/large-files');
      expect(result.reasoning.every(r => r.label.startsWith('custom/'))).toBe(true);
    });

    it('should fall back to auto/* defaults when custom labels are not provided', () => {
      const violations = {
        ...emptyViolations,
        largeFiles: [
          {
            file: 'large.ts',
            actualValue: 2048000,
            limit: 1048576,
            violationType: 'size' as const,
            severity: 'critical' as const,
          },
        ],
      };
      const result = decideViolationLabels(violations, {});
      expect(result.labels).toContain('auto/large-files');
    });
  });
});

describe('Label Decision Engine (mutation audit survivors)', () => {
  beforeEach(() => {
    resetI18n();
    initializeI18n('en');
  });

  const config = DEFAULT_LABELER_CONFIG;
  const emptyViolations = {
    largeFiles: [],
    exceedsFileLines: [],
    exceedsAdditions: false,
    exceedsFileCount: false,
  };

  it('should render size reasoning with additions and label interpolated', () => {
    const metrics: PRMetrics = {
      totalAdditions: 250,
      excludedAdditions: 0,
      files: [{ path: 'src/index.ts', size: 5000, lines: 150, additions: 250, deletions: 20 }],
      filesForClassification: ['src/index.ts'],
    };

    const result = decideLabels(metrics, config, emptyViolations);
    const decisions = result._unsafeUnwrap();

    const sizeReasoning = decisions.reasoning.find(r => r.category === 'size');
    expect(sizeReasoning?.reason).toBe('additions (250) falls in size/medium range');
  });

  it('should render category reasoning with the label interpolated', () => {
    const metrics: PRMetrics = {
      totalAdditions: 100,
      excludedAdditions: 0,
      files: [{ path: '__tests__/a.test.ts', size: 3000, lines: 80, additions: 100, deletions: 10 }],
      filesForClassification: ['__tests__/a.test.ts'],
    };

    const result = decideLabels(metrics, config, emptyViolations);
    const decisions = result._unsafeUnwrap();

    const categoryReasoning = decisions.reasoning.find(r => r.label === 'category/tests');
    expect(categoryReasoning?.reason).toBe('file patterns match category/tests category');
  });

  it('should propagate violation reasoning with counts into the decision', () => {
    const violations = {
      ...emptyViolations,
      largeFiles: [
        {
          file: 'large.ts',
          actualValue: 2048000,
          limit: 1048576,
          violationType: 'size' as const,
          severity: 'critical' as const,
        },
      ],
      exceedsFileLines: [
        {
          file: 'long.ts',
          actualValue: 600,
          limit: 500,
          violationType: 'lines' as const,
          severity: 'warning' as const,
        },
      ],
    };
    const metrics: PRMetrics = {
      totalAdditions: 50,
      excludedAdditions: 0,
      files: [{ path: 'src/index.ts', size: 1000, lines: 50, additions: 50, deletions: 0 }],
      filesForClassification: ['src/index.ts'],
    };

    const result = decideLabels(metrics, config, violations);
    const decisions = result._unsafeUnwrap();

    const violationReasoning = decisions.reasoning.filter(r => r.category === 'violation');
    expect(violationReasoning.map(r => r.reason)).toEqual([
      '1 file(s) exceed size limit',
      '1 file(s) exceed line limit',
    ]);
  });

  it('should include only files at or above the complexity medium threshold in matchedFiles', () => {
    const metrics: PRMetrics = {
      totalAdditions: 120,
      excludedAdditions: 0,
      files: [{ path: 'src/complex.ts', size: 5000, lines: 150, additions: 120, deletions: 10 }],
      filesForClassification: ['src/complex.ts'],
      complexity: {
        maxComplexity: 15,
        avgComplexity: 10,
        analyzedFiles: 3,
        files: [
          { path: 'src/high.ts', complexity: 15, functions: [] },
          { path: 'src/boundary.ts', complexity: 10, functions: [] },
          { path: 'src/low.ts', complexity: 5, functions: [] },
        ],
        skippedFiles: [],
        syntaxErrorFiles: [],
        truncated: false,
        hasTsconfig: true,
      },
    };

    const result = decideLabels(metrics, config, emptyViolations);
    const decisions = result._unsafeUnwrap();

    const complexityReasoning = decisions.reasoning.find(r => r.category === 'complexity');
    expect(complexityReasoning?.matchedFiles).toEqual(['src/high.ts', 'src/boundary.ts']);
  });

  it('should not remove labels for additive policies or non-matching replace patterns', () => {
    const customConfig = {
      ...DEFAULT_LABELER_CONFIG,
      labels: {
        ...DEFAULT_LABELER_CONFIG.labels,
        namespace_policies: {
          'size/*': 'additive' as const,
          'other/*': 'replace' as const,
        },
      },
    };
    const metrics: PRMetrics = {
      totalAdditions: 50,
      excludedAdditions: 0,
      files: [{ path: 'src/index.ts', size: 1000, lines: 50, additions: 50, deletions: 0 }],
      filesForClassification: ['src/index.ts'],
    };

    const result = decideLabels(metrics, customConfig, emptyViolations);
    const decisions = result._unsafeUnwrap();

    expect(decisions.labelsToAdd).toContain('size/small');
    expect(decisions.labelsToRemove).toEqual([]);
  });
});
