import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import * as core from '@actions/core';
import * as github from '@actions/github';
import { okAsync } from 'neverthrow';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COMMENT_SIGNATURE } from '../src/comment-manager';
import { run } from '../src/index';
import type { ComplexityMetrics } from '../src/labeler-types';

const FAKE_COMPLEXITY_METRICS: ComplexityMetrics = {
  maxComplexity: 5,
  avgComplexity: 5,
  analyzedFiles: 1,
  files: [{ path: 'src/file.ts', complexity: 5, functions: [] }],
  skippedFiles: [],
  syntaxErrorFiles: [],
  truncated: false,
  hasTsconfig: false,
};

vi.mock('../src/complexity-analyzer', () => ({
  createComplexityAnalyzer: () => ({
    analyzeFile: vi.fn(),
    analyzeFiles: vi.fn(() => okAsync(FAKE_COMPLEXITY_METRICS)),
  }),
}));

const mockOctokit = {
  paginate: { iterator: vi.fn() },
  rest: {
    pulls: {
      listFiles: vi.fn(),
      get: vi.fn(),
    },
    issues: {
      addLabels: vi.fn(),
      removeLabel: vi.fn(),
      createLabel: vi.fn(),
      listLabelsOnIssue: vi.fn(),
      createComment: vi.fn(),
      updateComment: vi.fn(),
      deleteComment: vi.fn(),
      listComments: vi.fn(),
    },
    repos: {
      getContent: vi.fn().mockRejectedValue({ status: 404, message: 'Not Found' }),
    },
  },
};

function mockListFilesSinglePage(data: unknown[]): void {
  mockOctokit.rest.pulls.listFiles.mockImplementation(async ({ page }: { page: number }) =>
    page === 1 ? { data } : { data: [] },
  );
}

vi.mock('@actions/github', () => ({
  context: {
    repo: { owner: 'test-owner', repo: 'test-repo' },
    issue: { number: 1 },
    payload: {
      pull_request: {
        number: 1,
        base: { sha: 'base-sha' },
        head: { sha: 'head-sha' },
        draft: false,
      },
    },
  },
  getOctokit: vi.fn(() => mockOctokit),
}));

const FIXTURE_FILENAMES = ['small.ts', 'large.ts', 'file.ts', 'feature.ts'];

describe('Integration Tests', () => {
  let summaryFile: string;
  let fixtureDir: string;
  let inputOverrides: Record<string, string>;

  beforeEach(() => {
    vi.clearAllMocks();
    inputOverrides = {};

    fixtureDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-insights-labeler-integration-'));
    fs.mkdirSync(path.join(fixtureDir, 'src'), { recursive: true });
    const fixtureContent = 'export function sample(): number {\n  return 1;\n}\n';
    for (const name of FIXTURE_FILENAMES) {
      fs.writeFileSync(path.join(fixtureDir, 'src', name), fixtureContent);
    }
    process.env['GITHUB_WORKSPACE'] = fixtureDir;

    vi.mocked(github.context).payload.pull_request = {
      number: 1,
      base: { sha: 'base-sha' },
      head: { sha: 'head-sha' },
      draft: false,
    };

    summaryFile = `/tmp/summary-${Date.now()}.md`;
    process.env['GITHUB_STEP_SUMMARY'] = summaryFile;
    process.env['GITHUB_TOKEN'] = 'mock-token';

    fs.writeFileSync(summaryFile, '');

    vi.spyOn(core, 'getInput').mockImplementation((name: string) => {
      const inputs: Record<string, string> = {
        github_token: 'mock-token',
        file_size_limit: '100KB',
        file_size_limit_enabled: 'true',
        file_lines_limit: '500',
        file_lines_limit_enabled: 'true',
        pr_additions_limit: '5000',
        pr_additions_limit_enabled: 'true',
        pr_files_limit: '50',
        pr_files_limit_enabled: 'true',
        apply_size_labels: 'true',
        size_label_thresholds:
          '{"S": {"additions": 100, "files": 10}, "M": {"additions": 500, "files": 30}, "L": {"additions": 1000, "files": 50}}',
        size_enabled: 'true',
        size_thresholds: '{"small": 200, "medium": 500, "large": 1000, "xlarge": 3000}',
        complexity_enabled: 'true',
        complexity_thresholds: '{"medium": 10, "high": 20}',
        category_enabled: 'true',
        risk_enabled: 'true',
        enable_directory_labeling: 'false',
        directory_labeler_config_path: '.github/directory-labeler.yml',
        auto_create_labels: 'false',
        label_color: 'cccccc',
        label_description: '',
        max_labels: '10',
        use_default_excludes: 'true',
        large_files_label: 'auto/large-files',
        too_many_files_label: 'auto/too-many-files',
        skip_draft_pr: 'true',
        comment_on_pr: 'auto',
        additional_exclude_patterns: '',
        enable_summary: 'true',
      };
      return inputOverrides[name] ?? inputs[name] ?? '';
    });

    vi.spyOn(core, 'setOutput').mockImplementation(() => {});
    vi.spyOn(core, 'setFailed').mockImplementation(() => {});
    vi.spyOn(core, 'info').mockImplementation(() => {});
    vi.spyOn(core, 'warning').mockImplementation(() => {});
    vi.spyOn(core, 'debug').mockImplementation(() => {});
  });

  afterEach(() => {
    if (fs.existsSync(summaryFile)) {
      fs.unlinkSync(summaryFile);
    }

    delete process.env['GITHUB_WORKSPACE'];
    fs.rmSync(fixtureDir, { recursive: true, force: true });
  });

  describe('Basic Integration', () => {
    it('should run successfully with small PR', async () => {
      mockListFilesSinglePage([
        {
          filename: 'src/small.ts',
          additions: 50,
          deletions: 10,
          changes: 60,
          status: 'modified',
        },
      ]);

      mockOctokit.rest.issues.listLabelsOnIssue.mockResolvedValue({
        data: [],
      });

      inputOverrides = { comment_on_pr: 'always' };
      mockOctokit.paginate.iterator.mockReturnValueOnce([{ data: [] }]);
      mockOctokit.rest.issues.createComment.mockResolvedValueOnce({ data: { id: 7 } });

      await run();

      expect(core.setFailed).not.toHaveBeenCalled();

      expect(mockOctokit.rest.issues.addLabels).toHaveBeenCalled();
      expect(mockOctokit.rest.issues.createComment).toHaveBeenCalled();
    }, 30000);

    it('should handle Draft PR correctly', async () => {
      vi.mocked(github.context).payload.pull_request = {
        number: 1,
        base: { sha: 'base-sha' },
        head: { sha: 'head-sha' },
        draft: true,
      };

      await run();

      expect(mockOctokit.rest.pulls.listFiles).not.toHaveBeenCalled();

      expect(core.setFailed).not.toHaveBeenCalled();
    });
  });

  describe('Dry run', () => {
    afterEach(() => {
      vi.unstubAllEnvs();
      vi.restoreAllMocks();
      mockOctokit.rest.issues.addLabels.mockReset();
      mockOctokit.paginate.iterator.mockReset();
    });

    it.each([
      { directory: 'configured', mode: 'always', existing: false, language: 'en', dryRunYaml: 'true' },
      { directory: 'missing', mode: 'always', existing: true, language: 'ja', dryRunYaml: 'true' },
      { directory: 'disabled', mode: 'auto', existing: true, language: 'en', dryRunYaml: 'true' },
      {
        directory: 'configured',
        mode: 'always',
        existing: true,
        language: 'en',
        dryRunYaml: '"true"',
        otherYaml: '\nrisk:\n  use_ci_status: "yes"',
      },
      {
        directory: 'configured',
        mode: 'always',
        existing: false,
        language: 'en',
        dryRunYaml: '"false"',
        otherYaml: '\nsize:\n  thresholds:\n    small: -1',
      },
    ])(
      'previews labels without writes ($directory, $mode, existing comment: $existing, dry_run: $dryRunYaml)',
      async ({ directory, mode, existing, language, dryRunYaml, otherYaml = '' }) => {
        vi.stubEnv('GITHUB_EVENT_NAME', 'pull_request');
        const configPath = path.join(fixtureDir, 'directory-labeler.yml');
        if (directory === 'configured') {
          fs.writeFileSync(configPath, 'version: 1\nrules:\n  - label: area:auth\n    include: ["src/**"]\n');
        }
        inputOverrides = {
          comment_on_pr: mode,
          directory_labeler_config_path: configPath,
          enable_directory_labeling: String(directory !== 'disabled'),
          category_enabled: 'false',
          language,
        };
        mockOctokit.rest.repos.getContent.mockResolvedValueOnce({
          data: { content: Buffer.from(`runtime:\n  dry_run: ${dryRunYaml}${otherYaml}`).toString('base64') },
        });
        fs.writeFileSync(path.join(fixtureDir, 'src/auth.ts'), 'export const value = 1;');
        mockListFilesSinglePage([
          { filename: 'src/auth.ts', additions: 50, deletions: 0, changes: 50, status: 'modified' },
          { filename: 'src/auth.test.ts', additions: 10, deletions: 0, changes: 10, status: 'modified' },
        ]);
        const issues = mockOctokit.rest.issues;
        issues.listLabelsOnIssue.mockResolvedValue({
          data: ['area:old', 'size/large', 'risk/high', 'complexity/high'].map(name => ({ name })),
        });
        issues.addLabels.mockRejectedValue({ status: 422 });
        const botComment = { id: 7, body: COMMENT_SIGNATURE, user: { type: 'Bot' } };
        mockOctokit.paginate.iterator.mockReturnValue([{ data: existing ? [botComment] : [] }]);
        const summary = vi.spyOn(core.summary, 'addRaw');

        await run();

        expect(core.setFailed).not.toHaveBeenCalled();
        for (const write of [
          issues.addLabels,
          issues.removeLabel,
          issues.createLabel,
          issues.createComment,
          issues.updateComment,
          issues.deleteComment,
        ]) {
          expect.soft(write).not.toHaveBeenCalled();
        }
        const markdown = summary.mock.calls.flat().join('');
        expect(markdown).toContain(language === 'ja' ? 'ドライラン' : 'Dry run');
        expect(markdown).not.toContain('Applied Labels');
        expect(markdown).toContain('size/small');
        expect(markdown).not.toContain('category/security');
        expect(markdown).toContain(language === 'ja' ? '追加行数 (50)' : 'additions (50)');
        if (directory === 'configured') {
          expect(markdown).toContain('area:auth');
          expect(markdown).toContain('src/**');
        }
      },
    );
  });

  describe('Violation Detection', () => {
    beforeEach(() => {
      vi.spyOn(core.summary, 'addRaw');
      mockOctokit.paginate.iterator.mockReturnValue([{ data: [] }]);
      mockOctokit.rest.issues.listLabelsOnIssue.mockResolvedValue({ data: [] });
      mockOctokit.rest.issues.addLabels.mockResolvedValue({ data: [] });
      mockOctokit.rest.issues.createComment.mockResolvedValue({ data: { id: 7 } });
    });

    afterEach(() => {
      vi.mocked(core.summary.addRaw).mockRestore();
      mockOctokit.paginate.iterator.mockReset();
      mockOctokit.rest.issues.createComment.mockReset();
    });

    it.each([
      { threshold: 'medium', dryRun: false, language: 'en', failed: true },
      { threshold: 'large', dryRun: false, language: 'en', failed: false },
      { threshold: 'medium', dryRun: true, language: 'ja', failed: true },
    ])(
      'reports a PR size gate only when it fails ($threshold, dry run: $dryRun)',
      async ({ threshold, dryRun, language, failed }) => {
        inputOverrides = { fail_on_pr_size: threshold, language, comment_on_pr: dryRun ? 'always' : 'auto' };
        if (dryRun) {
          mockOctokit.rest.repos.getContent.mockResolvedValueOnce({
            data: { content: Buffer.from('runtime:\n  dry_run: true').toString('base64') },
          });
        }
        mockListFilesSinglePage([
          { filename: 'src/small.ts', additions: 200, deletions: 0, changes: 200, status: 'modified' },
        ]);
        const issues = mockOctokit.rest.issues;

        await run();

        expect(core.setOutput).toHaveBeenCalledWith('has_violations', 'false');
        const markdown = vi.mocked(core.summary.addRaw).mock.calls.flat().join('');
        const reason =
          language === 'ja'
            ? '`fail_on_pr_size` — PRサイズカテゴリは medium（失敗の閾値は medium 以上）です。'
            : '`fail_on_pr_size` — PR size category is medium (failure threshold: medium or larger).';
        if (failed) {
          expect(core.setFailed).toHaveBeenCalled();
          expect(markdown).toContain(reason);
        } else {
          expect(core.setFailed).not.toHaveBeenCalled();
          expect(markdown).not.toContain('`fail_on_pr_size`');
        }

        if (dryRun || !failed) {
          expect(issues.createComment).not.toHaveBeenCalled();
          expect(issues.updateComment).not.toHaveBeenCalled();
          expect(issues.deleteComment).not.toHaveBeenCalled();
        } else {
          expect(issues.createComment).toHaveBeenCalledWith(
            expect.objectContaining({ body: expect.stringContaining(reason) }),
          );
        }
      },
    );

    it('reports analysis violations without a failure reason when the gate is disabled', async () => {
      inputOverrides = { pr_additions_limit: '500', language: 'en' };
      mockListFilesSinglePage([
        {
          filename: 'src/large.ts',
          additions: 2000,
          deletions: 100,
          changes: 2100,
          status: 'modified',
        },
      ]);

      await run();

      expect(core.setFailed).not.toHaveBeenCalled();
      expect(core.setOutput).toHaveBeenCalledWith('has_violations', 'true');
      expect(mockOctokit.rest.issues.createComment).toHaveBeenCalledWith(
        expect.objectContaining({ body: expect.not.stringContaining('Quality Gate Failures') }),
      );
      expect(vi.mocked(core.summary.addRaw).mock.calls.flat().join('')).not.toContain('Quality Gate Failures');
    });

    it('reports measured values and limits for failed gates', async () => {
      inputOverrides = {
        language: 'en',
        fail_on_large_files: 'true',
        fail_on_too_many_files: 'true',
        fail_on_pr_size: 'large',
        file_size_limit: '20B',
        file_lines_limit: '1',
        pr_files_limit: '1',
        pr_additions_limit: '100',
      };
      mockListFilesSinglePage([
        { filename: 'src/small.ts', additions: 75, deletions: 0, changes: 75, status: 'modified' },
        { filename: 'src/large.ts', additions: 75, deletions: 0, changes: 75, status: 'modified' },
      ]);

      await run();

      expect(core.setFailed).toHaveBeenCalled();
      expect(core.setOutput).toHaveBeenCalledWith('has_violations', 'true');
      const markdown = vi.mocked(core.summary.addRaw).mock.calls.flat().join('');
      for (const reason of [
        '`fail_on_large_files` — A file measures 49 bytes (limit: 20).',
        '`fail_on_large_files` — A file has at least 2 lines (limit: 1).',
        '`fail_on_too_many_files` — Changed file count is 2 (limit: 1).',
        '`fail_on_pr_size` — Added line count is 150 (limit: 100).',
      ]) {
        expect(markdown).toContain(reason);
        expect(mockOctokit.rest.issues.createComment).toHaveBeenCalledWith(
          expect.objectContaining({ body: expect.stringContaining(reason) }),
        );
      }
    });
  });

  describe('Label Management', () => {
    it.each([
      {
        name: 'both evaluations return no label',
        risk: true,
        complexity: true,
        filename: 'src/file.ts',
        removed: ['complexity/high', 'complexity/medium', 'risk/high', 'risk/medium'],
      },
      {
        name: 'only risk is enabled',
        risk: true,
        complexity: false,
        filename: 'src/file.ts',
        removed: ['risk/high', 'risk/medium'],
      },
      {
        name: 'only complexity is enabled and no files qualify',
        risk: false,
        complexity: true,
        filename: 'docs/guide.md',
        removed: ['complexity/high', 'complexity/medium'],
      },
      {
        name: 'the only file eligible for complexity analysis could not be read',
        risk: false,
        complexity: true,
        filename: 'src/missing.ts',
        removed: [],
      },
    ])('removes only the expected stale labels when $name', async ({ risk, complexity, filename, removed }) => {
      inputOverrides = { risk_enabled: String(risk), complexity_enabled: String(complexity) };
      const issues = mockOctokit.rest.issues;
      issues.listLabelsOnIssue.mockResolvedValue({
        data: [
          'complexity/high',
          'complexity/medium',
          'risk/high',
          'risk/medium',
          'complexity/high-priority',
          'risk/high-priority',
          'category/feature',
          'size/small',
        ].map(name => ({ name })),
      });
      mockListFilesSinglePage([
        { filename, additions: 50, deletions: 0, changes: 50, status: 'modified' },
        { filename: 'src/file.test.ts', additions: 10, deletions: 0, changes: 10, status: 'modified' },
      ]);

      await run();

      expect(core.setFailed).not.toHaveBeenCalled();
      expect(issues.removeLabel.mock.calls.map(([params]) => params.name).sort()).toEqual(removed);
    });

    it('keeps complexity labels when the file count limit skips all eligible files', async () => {
      inputOverrides = { pr_files_limit: '1', risk_enabled: 'false' };
      fs.writeFileSync(path.join(fixtureDir, 'guide.md'), '# Guide\n');
      const issues = mockOctokit.rest.issues;
      issues.listLabelsOnIssue.mockResolvedValue({
        data: ['complexity/high', 'complexity/medium'].map(name => ({ name })),
      });
      mockListFilesSinglePage([
        { filename: 'guide.md', additions: 1, deletions: 0, changes: 1, status: 'added' },
        { filename: 'src/file.ts', additions: 50, deletions: 0, changes: 50, status: 'modified' },
      ]);

      await run();

      expect(core.setFailed).not.toHaveBeenCalled();
      expect(issues.removeLabel).not.toHaveBeenCalled();
    });

    it('removes stale configured and default violation labels while preserving unrelated auto labels', async () => {
      inputOverrides = {
        large_files_label: 'quality/large-files',
        too_many_files_label: 'auto/custom-file-count',
        too_many_lines_label: 'quality/too-many-lines',
        excessive_changes_label: 'quality/excessive-changes',
      };
      const staleLabels = [
        ...Object.values(inputOverrides),
        'auto/large-files',
        'auto/too-many-files',
        'auto/too-many-lines',
        'auto/excessive-changes',
      ];
      const issues = mockOctokit.rest.issues;
      issues.listLabelsOnIssue.mockResolvedValue({
        data: [...staleLabels, 'auto/my-label'].map(name => ({ name })),
      });
      mockListFilesSinglePage([
        { filename: 'src/small.ts', additions: 50, deletions: 0, changes: 50, status: 'modified' },
      ]);

      await run();

      expect(core.setFailed).not.toHaveBeenCalled();
      expect(issues.removeLabel.mock.calls.map(([params]) => params.name).sort()).toEqual(staleLabels.sort());
    });

    it('should not duplicate labels', async () => {
      mockListFilesSinglePage([
        {
          filename: 'src/file.ts',
          additions: 100,
          deletions: 0,
          changes: 100,
          status: 'modified',
        },
      ]);

      mockOctokit.rest.issues.listLabelsOnIssue.mockResolvedValue({
        data: [{ name: 'size:S' }, { name: 'auto/excessive-changes' }],
      });

      mockOctokit.rest.issues.listComments.mockResolvedValue({
        data: [],
      });

      await run();

      const calls = mockOctokit.rest.issues.addLabels.mock.calls;
      if (calls.length > 0 && calls[0]?.[0]) {
        const addedLabels = calls[0][0].labels;
        expect(addedLabels).not.toContain('size:S');
      }
    });
  });

  describe('Output Variables', () => {
    it('should complete without errors', async () => {
      mockListFilesSinglePage([
        {
          filename: 'src/file.ts',
          additions: 150,
          deletions: 50,
          changes: 200,
          status: 'modified',
        },
      ]);

      mockOctokit.rest.issues.listLabelsOnIssue.mockResolvedValue({
        data: [],
      });

      mockOctokit.rest.issues.listComments.mockResolvedValue({
        data: [],
      });

      mockOctokit.rest.issues.addLabels.mockResolvedValue({ data: [] });

      await run();

      expect(core.setFailed).not.toHaveBeenCalled();
    });
  });

  describe('Selective Label Enabling Integration', () => {
    beforeEach(() => {
      vi.spyOn(core, 'getInput').mockImplementation((name: string) => {
        const inputs: Record<string, string> = {
          github_token: 'mock-token',
          file_size_limit: '100KB',
          file_size_limit_enabled: 'true',
          file_lines_limit: '500',
          file_lines_limit_enabled: 'true',
          pr_additions_limit: '5000',
          pr_additions_limit_enabled: 'true',
          pr_files_limit: '50',
          pr_files_limit_enabled: 'true',
          large_files_label: 'auto/large-files',
          too_many_files_label: 'auto/too-many-files',
          skip_draft_pr: 'true',
          comment_on_pr: 'auto',
          additional_exclude_patterns: '',
          enable_summary: 'true',
          size_enabled: 'true',
          size_thresholds: '{"small": 200, "medium": 500, "large": 1000, "xlarge": 3000}',
          complexity_enabled: 'true',
          complexity_thresholds: '{"medium": 10, "high": 20}',
          category_enabled: 'true',
          risk_enabled: 'true',
          enable_directory_labeling: 'false',
          directory_labeler_config_path: '.github/directory-labeler.yml',
          auto_create_labels: 'false',
          label_color: 'cccccc',
          label_description: '',
          max_labels: '10',
          use_default_excludes: 'true',
        };
        return inputs[name] || '';
      });
    });

    it('should work with all label types enabled', async () => {
      mockListFilesSinglePage([
        {
          filename: 'src/feature.ts',
          additions: 150,
          deletions: 50,
          changes: 200,
          status: 'modified',
        },
      ]);

      mockOctokit.rest.issues.listLabelsOnIssue.mockResolvedValue({
        data: [],
      });

      mockOctokit.rest.issues.listComments.mockResolvedValue({
        data: [],
      });

      mockOctokit.rest.issues.addLabels.mockResolvedValue({ data: [] });

      await run();

      expect(core.setFailed).not.toHaveBeenCalled();
    });

    it('should skip size labels when size_enabled=false', async () => {
      vi.spyOn(core, 'getInput').mockImplementation((name: string) => {
        const inputs: Record<string, string> = {
          github_token: 'mock-token',
          file_size_limit: '100KB',
          file_size_limit_enabled: 'true',
          file_lines_limit: '500',
          file_lines_limit_enabled: 'true',
          pr_additions_limit: '5000',
          pr_additions_limit_enabled: 'true',
          pr_files_limit: '50',
          pr_files_limit_enabled: 'true',
          large_files_label: 'auto/large-files',
          too_many_files_label: 'auto/too-many-files',
          skip_draft_pr: 'true',
          comment_on_pr: 'auto',
          additional_exclude_patterns: '',
          enable_summary: 'true',
          size_enabled: 'false',
          size_thresholds: '{"small": 200, "medium": 500, "large": 1000, "xlarge": 3000}',
          complexity_enabled: 'true',
          complexity_thresholds: '{"medium": 10, "high": 20}',
          category_enabled: 'true',
          risk_enabled: 'true',
          enable_directory_labeling: 'false',
          directory_labeler_config_path: '.github/directory-labeler.yml',
          auto_create_labels: 'false',
          label_color: 'cccccc',
          label_description: '',
          max_labels: '10',
          use_default_excludes: 'true',
        };
        return inputs[name] || '';
      });

      mockListFilesSinglePage([
        {
          filename: 'src/feature.ts',
          additions: 150,
          deletions: 50,
          changes: 200,
          status: 'modified',
        },
      ]);

      mockOctokit.rest.issues.listLabelsOnIssue.mockResolvedValue({
        data: [],
      });

      mockOctokit.rest.issues.listComments.mockResolvedValue({
        data: [],
      });

      mockOctokit.rest.issues.addLabels.mockResolvedValue({ data: [] });

      await run();

      expect(core.setFailed).not.toHaveBeenCalled();

      const calls = mockOctokit.rest.issues.addLabels.mock.calls;
      if (calls.length > 0 && calls[0]?.[0]) {
        const addedLabels = calls[0][0].labels as string[];
        const sizeLabels = addedLabels.filter(label => label.startsWith('size/'));
        expect(sizeLabels.length).toBe(0);
      }
    });
  });

  describe('Complexity Label Flow', () => {
    it('should carry the mocked complexity metrics through to the applied labels', async () => {
      vi.spyOn(core, 'getInput').mockImplementation((name: string) => {
        const inputs: Record<string, string> = {
          github_token: 'mock-token',
          file_size_limit: '100KB',
          file_size_limit_enabled: 'true',
          file_lines_limit: '500',
          file_lines_limit_enabled: 'true',
          pr_additions_limit: '5000',
          pr_additions_limit_enabled: 'true',
          pr_files_limit: '50',
          pr_files_limit_enabled: 'true',
          apply_size_labels: 'true',
          size_label_thresholds:
            '{"S": {"additions": 100, "files": 10}, "M": {"additions": 500, "files": 30}, "L": {"additions": 1000, "files": 50}}',
          size_enabled: 'true',
          size_thresholds: '{"small": 200, "medium": 500, "large": 1000, "xlarge": 3000}',
          complexity_enabled: 'true',
          complexity_thresholds: '{"medium": 2, "high": 5}',
          category_enabled: 'true',
          risk_enabled: 'true',
          enable_directory_labeling: 'false',
          directory_labeler_config_path: '.github/directory-labeler.yml',
          auto_create_labels: 'false',
          label_color: 'cccccc',
          label_description: '',
          max_labels: '10',
          use_default_excludes: 'true',
          large_files_label: 'auto/large-files',
          too_many_files_label: 'auto/too-many-files',
          skip_draft_pr: 'true',
          comment_on_pr: 'auto',
          additional_exclude_patterns: '',
          enable_summary: 'true',
        };
        return inputs[name] || '';
      });

      mockListFilesSinglePage([
        {
          filename: 'src/file.ts',
          additions: 50,
          deletions: 10,
          changes: 60,
          status: 'modified',
        },
      ]);

      mockOctokit.rest.repos.getContent.mockRejectedValue({ status: 404, message: 'Not Found' });
      mockOctokit.rest.issues.listLabelsOnIssue.mockResolvedValue({ data: [] });
      mockOctokit.rest.issues.listComments.mockResolvedValue({ data: [] });
      mockOctokit.rest.issues.addLabels.mockResolvedValue({ data: [] });

      await run();

      expect(core.setFailed).not.toHaveBeenCalled();

      const allAddedLabels: string[] = mockOctokit.rest.issues.addLabels.mock.calls.flatMap(
        call => call[0]?.labels ?? [],
      );
      expect(allAddedLabels).toContain('complexity/high');

      expect(core.warning).not.toHaveBeenCalledWith(expect.stringContaining('Failed to analyze file'));
    });
  });
});
