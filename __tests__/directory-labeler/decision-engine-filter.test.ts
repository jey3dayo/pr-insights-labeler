import { describe, expect, test } from 'vite-plus/test';

import { filterByMaxLabels, type LabelDecision } from '../../src/directory-labeler/decision-engine.js';

describe('Directory-Based Labeler: Decision Engine', () => {
  describe('filterByMaxLabels', () => {
    test('max_labels以下の場合はすべて選択', () => {
      const decisions: LabelDecision[] = [
        {
          label: 'area:components',
          matchedPattern: 'src/components/**',
          matchedFiles: ['src/components/Button.tsx'],
          priority: 0,
          matchLength: 20,
        },
        {
          label: 'area:utils',
          matchedPattern: 'src/utils/**',
          matchedFiles: ['src/utils/format.ts'],
          priority: 0,
          matchLength: 15,
        },
      ];

      const result = filterByMaxLabels(decisions, 10);

      expect(result.selected).toHaveLength(2);
      expect(result.rejected).toHaveLength(0);
    });

    test('max_labels超過時は優先度順に選択', () => {
      const decisions: LabelDecision[] = [
        {
          label: 'high-priority',
          matchedPattern: 'src/**',
          matchedFiles: ['src/index.ts'],
          priority: 100,
          matchLength: 10,
        },
        {
          label: 'low-priority',
          matchedPattern: 'test/**',
          matchedFiles: ['test/index.test.ts'],
          priority: 10,
          matchLength: 10,
        },
      ];

      const result = filterByMaxLabels(decisions, 1);

      expect(result.selected).toHaveLength(1);
      expect(result.selected[0]?.label).toBe('high-priority');
      expect(result.rejected).toHaveLength(1);
      expect(result.rejected[0]?.label).toBe('low-priority');
      expect(result.rejected[0]?.reason).toContain('max_labels');
    });

    test('priority同点時は最長マッチ優先', () => {
      const decisions: LabelDecision[] = [
        {
          label: 'short-pattern',
          matchedPattern: 'src/**',
          matchedFiles: ['src/index.ts'],
          priority: 10,
          matchLength: 10,
        },
        {
          label: 'long-pattern',
          matchedPattern: 'src/components/**',
          matchedFiles: ['src/components/Button.tsx'],
          priority: 10,
          matchLength: 20,
        },
      ];

      const result = filterByMaxLabels(decisions, 1);

      expect(result.selected).toHaveLength(1);
      expect(result.selected[0]?.label).toBe('long-pattern');
      expect(result.rejected).toHaveLength(1);
      expect(result.rejected[0]?.label).toBe('short-pattern');
    });

    test('優先度とマッチ長が競合する場合は優先度が勝つ', () => {
      const decisions: LabelDecision[] = [
        {
          label: 'long-low',
          matchedPattern: 'a/**',
          matchedFiles: ['a/x.ts'],
          priority: 10,
          matchLength: 30,
        },
        {
          label: 'short-high',
          matchedPattern: 'b/**',
          matchedFiles: ['b/x.ts'],
          priority: 50,
          matchLength: 5,
        },
      ];

      const result = filterByMaxLabels(decisions, 1);

      expect(result.selected.map(d => d.label)).toEqual(['short-high']);
      expect(result.rejected.map(d => d.label)).toEqual(['long-low']);
    });

    test('3件以上の場合は優先度の降順に選択される', () => {
      const decisions: LabelDecision[] = [
        { label: 'p10', matchedPattern: 'a/**', matchedFiles: ['a/x.ts'], priority: 10, matchLength: 10 },
        { label: 'p50', matchedPattern: 'b/**', matchedFiles: ['b/x.ts'], priority: 50, matchLength: 10 },
        { label: 'p30', matchedPattern: 'c/**', matchedFiles: ['c/x.ts'], priority: 30, matchLength: 10 },
      ];

      const result = filterByMaxLabels(decisions, 2);

      expect(result.selected.map(d => d.label)).toEqual(['p50', 'p30']);
      expect(result.rejected.map(d => d.label)).toEqual(['p10']);
    });

    test('max_labels=0は無制限として扱う', () => {
      const decisions: LabelDecision[] = [
        { label: 'label1', matchedPattern: 'p1', matchedFiles: ['f1'], priority: 0, matchLength: 10 },
        { label: 'label2', matchedPattern: 'p2', matchedFiles: ['f2'], priority: 0, matchLength: 10 },
        { label: 'label3', matchedPattern: 'p3', matchedFiles: ['f3'], priority: 0, matchLength: 10 },
      ];

      const result = filterByMaxLabels(decisions, 0);

      expect(result.selected).toHaveLength(3);
      expect(result.rejected).toHaveLength(0);
    });
  });
});
