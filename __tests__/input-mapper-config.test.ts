import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ActionInputs } from '../src/actions-io';
import { mapActionInputsToConfig } from '../src/input-mapper';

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

describe('InputMapper (config mapping)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('mapActionInputsToConfig', () => {
    it('should map all inputs to config with defaults', () => {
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
        ...getDefaultPRLabelerInputs(),
        large_files_label: 'auto/large-files',
        too_many_files_label: 'auto/too-many-files',
        skip_draft_pr: 'true',
        comment_on_pr: 'auto',
        enable_summary: 'true',
        additional_exclude_patterns: '*.test.ts,*.spec.ts',
        ...getDefaultDirectoryLabelingInputs(),
      };

      const result = mapActionInputsToConfig(inputs);
      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        const config = result.value;
        expect(config.fileSizeLimit).toBe(102400);
        expect(config.fileSizeLimitEnabled).toBe(true);
        expect(config.fileLinesLimit).toBe(500);
        expect(config.fileLinesLimitEnabled).toBe(true);
        expect(config.prAdditionsLimit).toBe(5000);
        expect(config.prAdditionsLimitEnabled).toBe(true);
        expect(config.prFilesLimit).toBe(50);
        expect(config.sizeEnabled).toBe(true);
        expect(config.sizeThresholds.small).toBe(200);
        expect(config.sizeThresholds.medium).toBe(500);
        expect(config.sizeThresholds.large).toBe(1000);
        expect(config.sizeThresholds.xlarge).toBe(3000);
        expect(config.complexityEnabled).toBe(false);
        expect(config.categoryEnabled).toBe(true);
        expect(config.riskEnabled).toBe(true);
        expect(config.largeFilesLabel).toBe('auto/large-files');
        expect(config.tooManyFilesLabel).toBe('auto/too-many-files');
        expect(config.skipDraftPr).toBe(true);
        expect(config.commentOnPr).toBe('auto');
        expect(config.additionalExcludePatterns).toEqual(['*.test.ts', '*.spec.ts']);
        expect(config.githubToken).toBe('test-token');
      }
    });

    it('should handle invalid file size limit', () => {
      const inputs: ActionInputs = {
        github_token: 'test-token',
        file_size_limit: 'invalid',
        file_lines_limit: '500',
        file_lines_limit_enabled: 'true',
        pr_additions_limit: '5000',
        pr_files_limit: '50',
        pr_files_limit_enabled: 'true',
        ...getDefaultPRLabelerInputs(),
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
      }
    });

    it('should handle invalid size thresholds', () => {
      const inputs: ActionInputs = {
        github_token: 'test-token',
        file_size_limit: '100KB',
        file_lines_limit: '500',
        file_lines_limit_enabled: 'true',
        pr_additions_limit: '5000',
        pr_files_limit: '50',
        pr_files_limit_enabled: 'true',
        size_enabled: 'true',
        size_thresholds: 'invalid json',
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
      }
    });

    it('should handle non-numeric limits', () => {
      const inputs: ActionInputs = {
        github_token: 'test-token',
        file_size_limit: '100KB',
        file_lines_limit: 'not-a-number',
        file_lines_limit_enabled: 'true',
        pr_additions_limit: '5000',
        pr_files_limit: '50',
        pr_files_limit_enabled: 'true',
        ...getDefaultPRLabelerInputs(),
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
        expect(result.error.type).toBe('ConfigurationError');
        if (result.error.type === 'ConfigurationError') {
          expect(result.error.field).toBe('file_lines_limit');
        }
      }
    });
  });

  describe('complexity default values', () => {
    it('should use false as default for complexity_enabled', () => {
      const inputs: ActionInputs = {
        github_token: 'test-token',
        file_size_limit: '100KB',
        file_lines_limit: '500',
        file_lines_limit_enabled: 'true',
        pr_additions_limit: '5000',
        pr_files_limit: '50',
        pr_files_limit_enabled: 'true',
        size_enabled: 'true',
        size_thresholds: '{"small": 200, "medium": 500, "large": 1000, "xlarge": 3000}',
        complexity_enabled: 'false',
        complexity_thresholds: '{"medium": 15, "high": 30}',
        category_enabled: 'true',
        risk_enabled: 'true',
        large_files_label: 'auto/large-files',
        too_many_files_label: 'auto/too-many-files',
        too_many_lines_label: 'auto/too-many-lines',
        excessive_changes_label: 'auto/excessive-changes',
        skip_draft_pr: 'true',
        comment_on_pr: 'auto',
        enable_summary: 'true',
        additional_exclude_patterns: '',
        ...getDefaultDirectoryLabelingInputs(),
        ...getDefaultPRLabelerInputs(),
        language: 'en',
      };

      const result = mapActionInputsToConfig(inputs);
      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.complexityEnabled).toBe(false);
      }
    });

    it('should use {medium: 15, high: 30} as default thresholds', () => {
      const inputs: ActionInputs = {
        github_token: 'test-token',
        file_size_limit: '100KB',
        file_lines_limit: '500',
        file_lines_limit_enabled: 'true',
        pr_additions_limit: '5000',
        pr_files_limit: '50',
        pr_files_limit_enabled: 'true',
        size_enabled: 'true',
        size_thresholds: '{"small": 200, "medium": 500, "large": 1000, "xlarge": 3000}',
        complexity_enabled: 'false',
        complexity_thresholds: '{"medium": 15, "high": 30}',
        category_enabled: 'true',
        risk_enabled: 'true',
        large_files_label: 'auto/large-files',
        too_many_files_label: 'auto/too-many-files',
        too_many_lines_label: 'auto/too-many-lines',
        excessive_changes_label: 'auto/excessive-changes',
        skip_draft_pr: 'true',
        comment_on_pr: 'auto',
        enable_summary: 'true',
        additional_exclude_patterns: '',
        ...getDefaultDirectoryLabelingInputs(),
        ...getDefaultPRLabelerInputs(),
        language: 'en',
      };

      const result = mapActionInputsToConfig(inputs);
      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.complexityThresholdsV2).toEqual({ medium: 15, high: 30 });
      }
    });
  });
});
