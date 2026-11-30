import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ActionInputs } from '../src/actions-io';
import { mapActionInputsToConfig } from '../src/input-mapper';
import {
  parseBoolean,
  parseCommentMode,
  parseExcludePatterns,
  parseSizeThresholds,
} from '../src/parsers/action-input-parsers';

vi.mock('@actions/core');

const getDefaultDirectoryLabelingInputs = () => ({
  file_size_limit_enabled: 'true',
  pr_additions_limit_enabled: 'true',
  enable_directory_labeling: 'false',
  directory_labeler_config_path: '.github/directory-labeler.yml',
  auto_create_labels: 'false',
  label_color: 'cccccc',
  label_description: '',
  max_labels: '10',
  use_default_excludes: 'true',
});

const getDefaultPRLabelerInputs = () => ({
  size_enabled: 'true',
  size_thresholds: '{"small": 200, "medium": 500, "large": 1000, "xlarge": 3000}',
  complexity_enabled: 'false',
  complexity_thresholds: '{"medium": 15, "high": 30}',
  category_enabled: 'true',
  risk_enabled: 'true',
  file_size_limit_enabled: 'true',
  pr_additions_limit_enabled: 'true',
  pr_files_limit_enabled: 'true',
  fail_on_large_files: '',
  fail_on_too_many_files: '',
  fail_on_pr_size: '',
});

describe('InputMapper', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('parseBoolean', () => {
    it('should parse true values', () => {
      expect(parseBoolean('true')).toBe(true);
      expect(parseBoolean('TRUE')).toBe(true);
      expect(parseBoolean('True')).toBe(true);
      expect(parseBoolean('1')).toBe(true);
      expect(parseBoolean('yes')).toBe(true);
      expect(parseBoolean('YES')).toBe(true);
      expect(parseBoolean('on')).toBe(true);
      expect(parseBoolean('ON')).toBe(true);
      expect(parseBoolean(' true ')).toBe(true);
    });

    it('should parse false values', () => {
      expect(parseBoolean('false')).toBe(false);
      expect(parseBoolean('FALSE')).toBe(false);
      expect(parseBoolean('0')).toBe(false);
      expect(parseBoolean('no')).toBe(false);
      expect(parseBoolean('off')).toBe(false);
      expect(parseBoolean('anything')).toBe(false);
      expect(parseBoolean('')).toBe(false);
    });
  });

  describe('parseCommentMode', () => {
    it('should parse valid comment modes', () => {
      expect(parseCommentMode('auto')).toBe('auto');
      expect(parseCommentMode('always')).toBe('always');
      expect(parseCommentMode('never')).toBe('never');
      expect(parseCommentMode('AUTO')).toBe('auto');
      expect(parseCommentMode(' always ')).toBe('always');
    });

    it('should default to auto for invalid values', () => {
      expect(parseCommentMode('invalid')).toBe('auto');
      expect(parseCommentMode('')).toBe('auto');
      expect(parseCommentMode('sometimes')).toBe('auto');
    });
  });

  describe('parseExcludePatterns', () => {
    it('should parse comma-separated patterns', () => {
      const result = parseExcludePatterns('*.test.ts,*.spec.ts,*.md');
      expect(result).toEqual(['*.test.ts', '*.spec.ts', '*.md']);
    });

    it('should parse newline-separated patterns', () => {
      const result = parseExcludePatterns('*.test.ts\n*.spec.ts\n*.md');
      expect(result).toEqual(['*.test.ts', '*.spec.ts', '*.md']);
    });

    it('should parse mixed separators', () => {
      const result = parseExcludePatterns('*.test.ts,*.spec.ts\n*.md,*.txt');
      expect(result).toEqual(['*.test.ts', '*.spec.ts', '*.md', '*.txt']);
    });

    it('should trim whitespace', () => {
      const result = parseExcludePatterns('  *.test.ts  ,  *.spec.ts  ');
      expect(result).toEqual(['*.test.ts', '*.spec.ts']);
    });

    it('should filter empty patterns', () => {
      const result = parseExcludePatterns('*.test.ts,,\n\n,*.spec.ts');
      expect(result).toEqual(['*.test.ts', '*.spec.ts']);
    });

    it('should return empty array for empty input', () => {
      expect(parseExcludePatterns('')).toEqual([]);
      expect(parseExcludePatterns('  ')).toEqual([]);
    });
  });

  describe('parseSizeThresholds', () => {
    it('should parse valid JSON thresholds', () => {
      const json = JSON.stringify({ small: 200, medium: 500, large: 1000, xlarge: 3000 });
      const result = parseSizeThresholds(json);
      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value).toEqual({ small: 200, medium: 500, large: 1000, xlarge: 3000 });
      }
    });

    it('should return error for invalid JSON', () => {
      const result = parseSizeThresholds('invalid json');
      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error.type).toBe('ParseError');
      }
    });

    it('should return error when required thresholds are missing', () => {
      const json = JSON.stringify({ small: 100, medium: 500 });
      const result = parseSizeThresholds(json);
      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error.message).toContain('Missing or invalid required size thresholds');
      }
    });

    it('should return error for non-monotonic thresholds', () => {
      const json = JSON.stringify({ small: 500, medium: 200, large: 1000, xlarge: 2000 });
      const result = parseSizeThresholds(json);
      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error.message).toContain('must be less than');
      }
    });
  });

  describe('mapActionInputsToConfig - size thresholds', () => {
    it('should return error for invalid JSON', () => {
      const inputs: ActionInputs = {
        github_token: 'test-token',
        file_size_limit: '100KB',
        file_size_limit_enabled: 'true',
        file_lines_limit: '500',
        file_lines_limit_enabled: 'true',
        pr_additions_limit: '5000',
        pr_additions_limit_enabled: 'true',
        pr_files_limit: '50',
        pr_files_limit_enabled: 'true',
        size_enabled: 'true',
        size_thresholds: 'invalid-json',
        complexity_enabled: 'true',
        complexity_thresholds: '{"medium": 10, "high": 20}',
        category_enabled: 'true',
        risk_enabled: 'true',
        large_files_label: 'auto/large-files',
        too_many_files_label: 'auto/too-many-files',
        skip_draft_pr: 'true',
        comment_on_pr: 'auto',
        enable_summary: 'true',
        additional_exclude_patterns: '',
        ...getDefaultDirectoryLabelingInputs(),
      };

      const result = mapActionInputsToConfig(inputs);
      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error.type).toBe('ParseError');
        expect(result.error.message).toContain('size thresholds');
      }
    });

    it('should return error for negative threshold values', () => {
      const inputs: ActionInputs = {
        github_token: 'test-token',
        file_size_limit: '100KB',
        file_size_limit_enabled: 'true',
        file_lines_limit: '500',
        file_lines_limit_enabled: 'true',
        pr_additions_limit: '5000',
        pr_additions_limit_enabled: 'true',
        pr_files_limit: '50',
        pr_files_limit_enabled: 'true',
        size_enabled: 'true',
        size_thresholds: '{"small": -100, "medium": 500, "large": 1000, "xlarge": 3000}',
        complexity_enabled: 'true',
        complexity_thresholds: '{"medium": 10, "high": 20}',
        category_enabled: 'true',
        risk_enabled: 'true',
        large_files_label: 'auto/large-files',
        too_many_files_label: 'auto/too-many-files',
        skip_draft_pr: 'true',
        comment_on_pr: 'auto',
        enable_summary: 'true',
        additional_exclude_patterns: '',
        ...getDefaultDirectoryLabelingInputs(),
      };

      const result = mapActionInputsToConfig(inputs);
      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error.type).toBe('ParseError');
        expect(result.error.message).toContain('must be non-negative');
      }
    });

    it('should return error for incorrect threshold order', () => {
      const inputs: ActionInputs = {
        github_token: 'test-token',
        file_size_limit: '100KB',
        file_size_limit_enabled: 'true',
        file_lines_limit: '500',
        file_lines_limit_enabled: 'true',
        pr_additions_limit: '5000',
        pr_additions_limit_enabled: 'true',
        pr_files_limit: '50',
        pr_files_limit_enabled: 'true',
        size_enabled: 'true',
        size_thresholds: '{"small": 1000, "medium": 500, "large": 100, "xlarge": 3000}',
        complexity_enabled: 'true',
        complexity_thresholds: '{"medium": 10, "high": 20}',
        category_enabled: 'true',
        risk_enabled: 'true',
        large_files_label: 'auto/large-files',
        too_many_files_label: 'auto/too-many-files',
        skip_draft_pr: 'true',
        comment_on_pr: 'auto',
        enable_summary: 'true',
        additional_exclude_patterns: '',
        ...getDefaultDirectoryLabelingInputs(),
      };

      const result = mapActionInputsToConfig(inputs);
      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error.type).toBe('ParseError');
        expect(result.error.message).toContain('must be less than');
      }
    });
  });

  describe('parseComplexityThresholdsV2', () => {
    it('should return error for invalid JSON', () => {
      const inputs: ActionInputs = {
        github_token: 'test-token',
        file_size_limit: '100KB',
        file_size_limit_enabled: 'true',
        file_lines_limit: '500',
        file_lines_limit_enabled: 'true',
        pr_additions_limit: '5000',
        pr_additions_limit_enabled: 'true',
        pr_files_limit: '50',
        pr_files_limit_enabled: 'true',
        size_enabled: 'true',
        size_thresholds: '{"small": 200, "medium": 500, "large": 1000, "xlarge": 3000}',
        complexity_enabled: 'true',
        complexity_thresholds: 'invalid-json',
        category_enabled: 'true',
        risk_enabled: 'true',
        large_files_label: 'auto/large-files',
        too_many_files_label: 'auto/too-many-files',
        skip_draft_pr: 'true',
        comment_on_pr: 'auto',
        enable_summary: 'true',
        additional_exclude_patterns: '',
        ...getDefaultDirectoryLabelingInputs(),
      };

      const result = mapActionInputsToConfig(inputs);
      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error.type).toBe('ParseError');
        expect(result.error.message).toContain('complexity thresholds');
      }
    });

    it('should return error for negative threshold values', () => {
      const inputs: ActionInputs = {
        github_token: 'test-token',
        file_size_limit: '100KB',
        file_size_limit_enabled: 'true',
        file_lines_limit: '500',
        file_lines_limit_enabled: 'true',
        pr_additions_limit: '5000',
        pr_additions_limit_enabled: 'true',
        pr_files_limit: '50',
        pr_files_limit_enabled: 'true',
        size_enabled: 'true',
        size_thresholds: '{"small": 200, "medium": 500, "large": 1000, "xlarge": 3000}',
        complexity_enabled: 'true',
        complexity_thresholds: '{"medium": -10, "high": 20}',
        category_enabled: 'true',
        risk_enabled: 'true',
        large_files_label: 'auto/large-files',
        too_many_files_label: 'auto/too-many-files',
        skip_draft_pr: 'true',
        comment_on_pr: 'auto',
        enable_summary: 'true',
        additional_exclude_patterns: '',
        ...getDefaultDirectoryLabelingInputs(),
      };

      const result = mapActionInputsToConfig(inputs);
      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error.type).toBe('ParseError');
        expect(result.error.message).toContain('must be non-negative');
      }
    });

    it('should return error for incorrect threshold order', () => {
      const inputs: ActionInputs = {
        github_token: 'test-token',
        file_size_limit: '100KB',
        file_size_limit_enabled: 'true',
        file_lines_limit: '500',
        file_lines_limit_enabled: 'true',
        pr_additions_limit: '5000',
        pr_additions_limit_enabled: 'true',
        pr_files_limit: '50',
        pr_files_limit_enabled: 'true',
        size_enabled: 'true',
        size_thresholds: '{"small": 200, "medium": 500, "large": 1000, "xlarge": 3000}',
        complexity_enabled: 'true',
        complexity_thresholds: '{"medium": 20, "high": 10}',
        category_enabled: 'true',
        risk_enabled: 'true',
        large_files_label: 'auto/large-files',
        too_many_files_label: 'auto/too-many-files',
        skip_draft_pr: 'true',
        comment_on_pr: 'auto',
        enable_summary: 'true',
        additional_exclude_patterns: '',
        ...getDefaultDirectoryLabelingInputs(),
      };

      const result = mapActionInputsToConfig(inputs);
      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error.type).toBe('ParseError');
        expect(result.error.message).toContain('must be less than');
      }
    });
  });
});
