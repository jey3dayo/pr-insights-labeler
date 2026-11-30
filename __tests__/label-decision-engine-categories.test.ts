import { describe, expect, it } from 'vitest';

import { decideCategoryLabels, decideCategoryLabelsWithFiles, decideLabels } from '../src/label-decision-engine';
import { DEFAULT_LABELER_CONFIG, type PRMetrics } from '../src/labeler-types';
import { ciCdCategory, defaultCategories, docsCategory, testCategory } from './__fixtures__/index.js';

describe('Label Decision Engine (categories)', () => {
  const emptyViolations = {
    largeFiles: [],
    exceedsFileLines: [],
    exceedsAdditions: false,
    exceedsFileCount: false,
  };

  describe('decideCategoryLabels - New Categories', () => {
    const categories = defaultCategories;

    describe('category/feature', () => {
      it('should apply category/feature for feature files', () => {
        const files = ['src/features/auth.ts'];
        const result = decideCategoryLabels(files, categories);
        expect(result).toContain('category/feature');
      });

      it('should apply category/feature for component files', () => {
        const files = ['src/components/Button.tsx'];
        const result = decideCategoryLabels(files, categories);
        expect(result).toContain('category/feature');
      });

      it('should not apply category/feature for test files', () => {
        const files = ['src/components/Button.test.tsx'];
        const result = decideCategoryLabels(files, categories);
        expect(result).not.toContain('category/feature');
        expect(result).toContain('category/tests');
      });
    });

    describe('category/infrastructure', () => {
      it('should apply category/ci-cd (not infrastructure) for GitHub workflows', () => {
        const files = ['.github/workflows/ci.yml'];
        const result = decideCategoryLabels(files, categories);
        expect(result).toContain('category/ci-cd');
        expect(result).not.toContain('category/infrastructure');
      });

      it('should apply category/infrastructure for Dockerfile', () => {
        const files = ['Dockerfile'];
        const result = decideCategoryLabels(files, categories);
        expect(result).toContain('category/infrastructure');
      });

      it('should apply category/infrastructure for terraform files', () => {
        const files = ['terraform/main.tf'];
        const result = decideCategoryLabels(files, categories);
        expect(result).toContain('category/infrastructure');
      });

      it('should apply category/infrastructure for k8s files', () => {
        const files = ['k8s/deployment.yaml'];
        const result = decideCategoryLabels(files, categories);
        expect(result).toContain('category/infrastructure');
      });
    });

    describe('category/security', () => {
      it('should apply category/security for auth middleware', () => {
        const files = ['src/lib/auth/middleware.ts'];
        const result = decideCategoryLabels(files, categories);
        expect(result).toContain('category/security');
      });

      it('should apply category/security for JWT utils', () => {
        const files = ['src/utils/jwt.ts'];
        const result = decideCategoryLabels(files, categories);
        expect(result).toContain('category/security');
      });

      it('should apply category/security for .env files', () => {
        const files = ['.env.local'];
        const result = decideCategoryLabels(files, categories);
        expect(result).toContain('category/security');
      });

      it('should apply category/security for secrets directory', () => {
        const files = ['secrets/api-keys.json'];
        const result = decideCategoryLabels(files, categories);
        expect(result).toContain('category/security');
      });
    });

    describe('Multiple categories integration', () => {
      it('should apply multiple categories when multiple patterns match', () => {
        const files = ['src/features/auth.ts', '.github/workflows/ci.yml', 'src/utils/jwt.ts', 'docs/README.md'];
        const result = decideCategoryLabels(files, categories);
        expect(result).toContain('category/feature');
        expect(result).toContain('category/ci-cd');
        expect(result).toContain('category/security');
        expect(result).toContain('category/documentation');
        expect(result).not.toContain('category/infrastructure');
        expect(result.length).toBeGreaterThanOrEqual(4);
      });

      it('should preserve existing category labels behavior', () => {
        const files = [
          '__tests__/foo.test.ts',
          '.github/workflows/ci.yml',
          'docs/README.md',
          'package.json',
          'tsconfig.json',
          '.kiro/specs/feature.md',
        ];
        const result = decideCategoryLabels(files, categories);
        expect(result).toContain('category/tests');
        expect(result).toContain('category/ci-cd');
        expect(result).toContain('category/documentation');
        expect(result).toContain('category/dependencies');
        expect(result).toContain('category/config');
        expect(result).toContain('category/spec');
      });

      it('should follow additive policy - categories do not conflict', () => {
        const files = ['src/features/profile.ts', '.github/workflows/deploy.yml'];
        const result = decideCategoryLabels(files, categories);
        expect(result).toContain('category/feature');
        expect(result).toContain('category/ci-cd');
        expect(result).not.toContain('category/infrastructure');
        expect(result.length).toBe(2);
      });
    });
  });

  describe('decideCategoryLabelsWithFiles', () => {
    const categories = [testCategory, ciCdCategory, docsCategory];

    it('should return empty array for no matches', () => {
      const files = ['src/index.ts', 'src/utils.ts'];
      expect(decideCategoryLabelsWithFiles(files, categories)).toEqual([]);
    });

    it('should return single category label with matched files', () => {
      const files = ['__tests__/foo.test.ts', '__tests__/bar.test.ts'];
      const result = decideCategoryLabelsWithFiles(files, categories);
      expect(result).toHaveLength(1);
      expect(result[0]?.label).toBe('category/tests');
      expect(result[0]?.matchedFiles).toEqual(['__tests__/foo.test.ts', '__tests__/bar.test.ts']);
    });

    it('should return multiple category labels with matched files', () => {
      const files = ['__tests__/foo.test.ts', 'docs/README.md', '.github/workflows/ci.yml', 'src/index.ts'];
      const result = decideCategoryLabelsWithFiles(files, categories);

      expect(result).toHaveLength(3);

      const testsResult = result.find(r => r.label === 'category/tests');
      expect(testsResult?.matchedFiles).toEqual(['__tests__/foo.test.ts']);

      const ciCdResult = result.find(r => r.label === 'category/ci-cd');
      expect(ciCdResult?.matchedFiles).toEqual(['.github/workflows/ci.yml']);

      const docsResult = result.find(r => r.label === 'category/documentation');
      expect(docsResult?.matchedFiles).toEqual(['docs/README.md']);
    });

    it('should match glob patterns correctly', () => {
      const files = ['src/components/Button.test.ts', 'src/utils/format.test.ts'];
      const result = decideCategoryLabelsWithFiles(files, categories);

      expect(result).toHaveLength(1);
      expect(result[0]?.label).toBe('category/tests');
      expect(result[0]?.matchedFiles).toEqual(['src/components/Button.test.ts', 'src/utils/format.test.ts']);
    });

    it('should respect exclude patterns', () => {
      const categoriesWithExclude = [
        {
          label: 'category/source',
          patterns: ['src/**/*.ts'],
          exclude: ['**/*.test.ts'],
        },
      ];

      const files = ['src/index.ts', 'src/utils.test.ts', 'src/components/Button.ts'];
      const result = decideCategoryLabelsWithFiles(files, categoriesWithExclude);

      expect(result).toHaveLength(1);
      expect(result[0]?.label).toBe('category/source');
      expect(result[0]?.matchedFiles).toEqual(['src/index.ts', 'src/components/Button.ts']);
      expect(result[0]?.matchedFiles).not.toContain('src/utils.test.ts');
    });

    it('should handle multiple files matching the same category', () => {
      const files = ['docs/README.md', 'docs/guide.md', 'docs/api/index.md'];
      const result = decideCategoryLabelsWithFiles(files, categories);

      expect(result).toHaveLength(1);
      expect(result[0]?.label).toBe('category/documentation');
      expect(result[0]?.matchedFiles).toEqual(['docs/README.md', 'docs/guide.md', 'docs/api/index.md']);
    });
  });

  describe('decideLabels - matchedFiles validation', () => {
    const config = DEFAULT_LABELER_CONFIG;

    it('should include matchedFiles for size label', () => {
      const metrics: PRMetrics = {
        totalAdditions: 250,
        excludedAdditions: 0,
        files: [
          { path: 'src/file1.ts', size: 5000, lines: 150, additions: 150, deletions: 20 },
          { path: 'src/file2.ts', size: 3000, lines: 80, additions: 100, deletions: 10 },
        ],
        filesForClassification: ['src/file1.ts', 'src/file2.ts'],
      };

      const result = decideLabels(metrics, config, emptyViolations);
      const decisions = result._unsafeUnwrap();

      const sizeReasoning = decisions.reasoning.find(r => r.category === 'size');
      expect(sizeReasoning).toBeDefined();
      expect(sizeReasoning?.matchedFiles).toEqual(['src/file1.ts', 'src/file2.ts']);
    });

    it('should include matchedFiles for complexity label', () => {
      const metrics: PRMetrics = {
        totalAdditions: 120,
        excludedAdditions: 0,
        files: [{ path: 'src/complex.ts', size: 5000, lines: 150, additions: 120, deletions: 10 }],
        filesForClassification: ['src/complex.ts'],
        complexity: {
          maxComplexity: 25,
          avgComplexity: 25,
          analyzedFiles: 1,
          files: [{ path: 'src/complex.ts', complexity: 25, functions: [] }],
          skippedFiles: [],
          syntaxErrorFiles: [],
          truncated: false,
          hasTsconfig: true,
        },
      };

      const result = decideLabels(metrics, config, emptyViolations);
      const decisions = result._unsafeUnwrap();

      const complexityReasoning = decisions.reasoning.find(r => r.category === 'complexity');
      expect(complexityReasoning).toBeDefined();
      expect(complexityReasoning?.matchedFiles).toContain('src/complex.ts');
    });

    it('should include matchedFiles for category labels', () => {
      const metrics: PRMetrics = {
        totalAdditions: 100,
        excludedAdditions: 0,
        files: [{ path: '__tests__/test.test.ts', size: 3000, lines: 80, additions: 100, deletions: 10 }],
        filesForClassification: ['__tests__/test.test.ts', 'docs/README.md'],
      };

      const result = decideLabels(metrics, config, emptyViolations);
      const decisions = result._unsafeUnwrap();

      const categoryReasoning = decisions.reasoning.filter(r => r.category === 'category');
      expect(categoryReasoning.length).toBeGreaterThan(0);

      const testsReasoning = categoryReasoning.find(r => r.label === 'category/tests');
      expect(testsReasoning?.matchedFiles).toEqual(['__tests__/test.test.ts']);

      const docsReasoning = categoryReasoning.find(r => r.label === 'category/documentation');
      expect(docsReasoning?.matchedFiles).toEqual(['docs/README.md']);
    });

    it('should include matchedFiles for risk label', () => {
      const metrics: PRMetrics = {
        totalAdditions: 100,
        excludedAdditions: 0,
        files: [
          { path: 'src/core.ts', size: 5000, lines: 150, additions: 80, deletions: 10 },
          { path: 'package.json', size: 2000, lines: 50, additions: 20, deletions: 5 },
        ],
        filesForClassification: ['src/core.ts', 'package.json'],
      };

      const result = decideLabels(metrics, config, emptyViolations);
      const decisions = result._unsafeUnwrap();

      const riskReasoning = decisions.reasoning.find(r => r.category === 'risk');
      expect(riskReasoning).toBeDefined();
      expect(riskReasoning?.matchedFiles).toContain('src/core.ts');
      expect(riskReasoning?.matchedFiles).toContain('package.json');
    });

    it('should apply custom violation label names passed through decideLabels', () => {
      const metrics: PRMetrics = {
        totalAdditions: 100,
        excludedAdditions: 0,
        files: [{ path: 'large.ts', size: 5000, lines: 150, additions: 100, deletions: 10 }],
        filesForClassification: ['large.ts'],
      };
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
        exceedsFileCount: true,
      };

      const result = decideLabels(metrics, config, violations, undefined, {
        largeFiles: 'custom/large-files',
        tooManyFiles: 'custom/too-many-files',
      });
      const decisions = result._unsafeUnwrap();

      expect(decisions.labelsToAdd).toContain('custom/large-files');
      expect(decisions.labelsToAdd).toContain('custom/too-many-files');
      expect(decisions.labelsToAdd).not.toContain('auto/large-files');
      expect(decisions.labelsToAdd).not.toContain('auto/too-many-files');
    });

    it('should fall back to auto/* violation labels when custom names are not passed', () => {
      const metrics: PRMetrics = {
        totalAdditions: 100,
        excludedAdditions: 0,
        files: [{ path: 'large.ts', size: 5000, lines: 150, additions: 100, deletions: 10 }],
        filesForClassification: ['large.ts'],
      };
      const violations = {
        ...emptyViolations,
        exceedsFileCount: true,
      };

      const result = decideLabels(metrics, config, violations);
      const decisions = result._unsafeUnwrap();

      expect(decisions.labelsToAdd).toContain('auto/too-many-files');
    });
  });
});
