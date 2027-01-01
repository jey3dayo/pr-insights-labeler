import * as github from '@actions/github';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

vi.mock('@actions/github');

import { applyLabels, getCurrentLabels } from '../src/label-applicator';
import type { LabelDecisions } from '../src/labeler-types';
import { DEFAULT_LABELER_CONFIG } from '../src/labeler-types';
import type { PRContext } from '../src/types';

const mockContext: PRContext = {
  owner: 'test-owner',
  repo: 'test-repo',
  pullNumber: 1,
};

describe('Label Applicator', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
    vi.clearAllMocks();
  });
  describe('getCurrentLabels', () => {
    it('should get current labels from PR', async () => {
      const mockListLabels = vi.fn().mockResolvedValue({
        data: [{ name: 'size/medium' }, { name: 'category/tests' }],
      });

      const mockOctokit = {
        rest: {
          issues: {
            listLabelsOnIssue: mockListLabels,
          },
        },
      };

      const result = await getCurrentLabels(mockOctokit as any, mockContext);
      expect(result.isOk()).toBe(true);
      const labels = result._unsafeUnwrap();
      expect(labels).toEqual(['size/medium', 'category/tests']);
    });

    it('should return error on API failure', async () => {
      const mockListLabels = vi.fn().mockRejectedValue(new Error('API Error'));

      const mockOctokit = {
        rest: {
          issues: {
            listLabelsOnIssue: mockListLabels,
          },
        },
      };

      const result = await getCurrentLabels(mockOctokit as any, mockContext);
      expect(result.isErr()).toBe(true);
      const error = result._unsafeUnwrapErr();
      expect(error.type).toBe('GitHubAPIError');
    });
  });

  describe('applyLabels', () => {
    it('should add labels when none exist', async () => {
      const mockListLabels = vi.fn().mockResolvedValue({ data: [] });
      const mockAddLabels = vi.fn().mockResolvedValue({});

      const mockOctokit = {
        rest: {
          issues: {
            listLabelsOnIssue: mockListLabels,
            addLabels: mockAddLabels,
          },
        },
      };

      vi.mocked(github.getOctokit).mockReturnValue(mockOctokit as any);

      const decisions: LabelDecisions = {
        labelsToAdd: ['size/small', 'category/tests'],
        labelsToRemove: [],
        reasoning: [],
      };

      const result = await applyLabels('token', mockContext, decisions, DEFAULT_LABELER_CONFIG.labels);
      expect(result.isOk()).toBe(true);

      const update = result._unsafeUnwrap();
      expect(update.added).toEqual(['size/small', 'category/tests']);
      expect(update.removed).toEqual([]);
      expect(mockAddLabels).toHaveBeenCalledWith({
        owner: 'test-owner',
        repo: 'test-repo',
        issue_number: 1,
        labels: ['size/small', 'category/tests'],
      });
    });

    it.each(['success', 'missing', '429', '403'])('replaces size labels after %s', async scenario => {
      const mockListLabels = vi.fn().mockResolvedValue({
        data: [{ name: 'size/medium' }, { name: 'category/tests' }],
      });
      const mockAddLabels = vi.fn().mockResolvedValue({});
      const mockRemoveLabel = vi.fn().mockResolvedValue({});

      const mockOctokit = {
        rest: {
          issues: {
            listLabelsOnIssue: mockListLabels,
            addLabels: mockAddLabels,
            removeLabel: mockRemoveLabel,
          },
        },
      };

      vi.mocked(github.getOctokit).mockReturnValue(mockOctokit as any);

      const decisions: LabelDecisions = {
        labelsToAdd: ['size/large'],
        labelsToRemove: ['size/*'],
        reasoning: [],
      };

      if (scenario === 'missing') {
        mockRemoveLabel.mockRejectedValueOnce({ status: 404 });
      }
      if (scenario === '429' || scenario === '403') {
        mockAddLabels.mockRejectedValueOnce(Object.assign(new Error('rate limit'), { status: Number(scenario) }));
      }
      const result = await applyLabels('token', mockContext, decisions, DEFAULT_LABELER_CONFIG.labels);
      expect(result.isOk()).toBe(true);

      const update = result._unsafeUnwrap();
      expect(scenario === 'missing' ? update.skipped : update.removed).toContain('size/medium');
      expect(mockAddLabels).toHaveBeenCalledTimes(scenario === '429' || scenario === '403' ? 2 : 1);
      expect(update.added).toContain('size/large');
    });

    it('should be idempotent (no changes when labels already match)', async () => {
      const mockListLabels = vi.fn().mockResolvedValue({
        data: [{ name: 'size/small' }, { name: 'category/tests' }],
      });
      const mockAddLabels = vi.fn();
      const mockRemoveLabel = vi.fn();

      const mockOctokit = {
        rest: {
          issues: {
            listLabelsOnIssue: mockListLabels,
            addLabels: mockAddLabels,
            removeLabel: mockRemoveLabel,
          },
        },
      };

      vi.mocked(github.getOctokit).mockReturnValue(mockOctokit as any);

      const decisions: LabelDecisions = {
        labelsToAdd: ['size/small', 'category/tests'],
        labelsToRemove: [],
        reasoning: [],
      };

      const result = await applyLabels('token', mockContext, decisions, DEFAULT_LABELER_CONFIG.labels);
      expect(result.isOk()).toBe(true);

      const update = result._unsafeUnwrap();
      expect(update.added).toEqual([]);
      expect(update.removed).toEqual([]);
      expect(mockAddLabels).not.toHaveBeenCalled();
      expect(mockRemoveLabel).not.toHaveBeenCalled();
    });

    it.each([403, 500])('returns API failure %i', async status => {
      const mockListLabels = vi.fn().mockResolvedValue({ data: [] });
      const mockAddLabels = vi.fn().mockRejectedValue({ status, message: 'failure' });

      const mockOctokit = {
        rest: {
          issues: {
            listLabelsOnIssue: mockListLabels,
            addLabels: mockAddLabels,
          },
        },
      };

      vi.mocked(github.getOctokit).mockReturnValue(mockOctokit as any);

      const decisions: LabelDecisions = {
        labelsToAdd: ['size/small'],
        labelsToRemove: [],
        reasoning: [],
      };

      const result = await applyLabels('token', mockContext, decisions, DEFAULT_LABELER_CONFIG.labels);
      expect(result.isErr()).toBe(true);

      const error = result._unsafeUnwrapErr();
      expect(error.type).toBe('GitHubAPIError');
      expect(error.status).toBe(status);
    });

    it('should handle additive policy for category labels', async () => {
      const mockListLabels = vi.fn().mockResolvedValue({
        data: [{ name: 'category/tests' }],
      });
      const mockAddLabels = vi.fn().mockResolvedValue({});

      const mockOctokit = {
        rest: {
          issues: {
            listLabelsOnIssue: mockListLabels,
            addLabels: mockAddLabels,
          },
        },
      };

      vi.mocked(github.getOctokit).mockReturnValue(mockOctokit as any);

      const decisions: LabelDecisions = {
        labelsToAdd: ['category/tests', 'category/ci-cd'],
        labelsToRemove: [],
        reasoning: [],
      };

      const result = await applyLabels('token', mockContext, decisions, DEFAULT_LABELER_CONFIG.labels);
      expect(result.isOk()).toBe(true);

      const update = result._unsafeUnwrap();
      expect(update.added).toEqual(['category/ci-cd']);
      expect(mockAddLabels).toHaveBeenCalledWith({
        owner: 'test-owner',
        repo: 'test-repo',
        issue_number: 1,
        labels: ['category/ci-cd'],
      });
    });

    it('should remove auto/* labels when violations are resolved', async () => {
      const mockListLabels = vi.fn().mockResolvedValue({
        data: [{ name: 'size/L' }, { name: 'auto/too-many-lines' }],
      });
      const mockAddLabels = vi.fn().mockResolvedValue({});
      const mockRemoveLabel = vi.fn().mockResolvedValue({});

      const mockOctokit = {
        rest: {
          issues: {
            listLabelsOnIssue: mockListLabels,
            addLabels: mockAddLabels,
            removeLabel: mockRemoveLabel,
          },
        },
      };

      vi.mocked(github.getOctokit).mockReturnValue(mockOctokit as any);

      const decisions: LabelDecisions = {
        labelsToAdd: ['size/M'],
        labelsToRemove: [],
        reasoning: [],
      };

      const result = await applyLabels('token', mockContext, decisions, DEFAULT_LABELER_CONFIG.labels);
      expect(result.isOk()).toBe(true);

      const update = result._unsafeUnwrap();
      expect(update.removed).toContain('auto/too-many-lines');
      expect(update.removed).toContain('size/L');
      expect(update.added).toContain('size/M');
    });

    it('should remove a custom-named violation label when the violation is resolved', async () => {
      const mockListLabels = vi.fn().mockResolvedValue({
        data: [{ name: 'quality/large-files' }, { name: 'wip' }],
      });
      const mockAddLabels = vi.fn().mockResolvedValue({});
      const mockRemoveLabel = vi.fn().mockResolvedValue({});

      const mockOctokit = {
        rest: {
          issues: {
            listLabelsOnIssue: mockListLabels,
            addLabels: mockAddLabels,
            removeLabel: mockRemoveLabel,
          },
        },
      };

      vi.mocked(github.getOctokit).mockReturnValue(mockOctokit as any);

      const decisions: LabelDecisions = {
        labelsToAdd: [],
        labelsToRemove: [],
        reasoning: [],
      };

      const result = await applyLabels('token', mockContext, decisions, DEFAULT_LABELER_CONFIG.labels, [
        'quality/large-files',
      ]);
      expect(result.isOk()).toBe(true);

      const update = result._unsafeUnwrap();
      expect(update.removed).toContain('quality/large-files');
      expect(update.removed).not.toContain('wip');
      expect(mockRemoveLabel).toHaveBeenCalledTimes(1);
    });

    it('should apply only existing labels when create_missing is false', async () => {
      const mockListLabels = vi.fn().mockResolvedValue({ data: [] });
      const mockAddLabels = vi.fn().mockResolvedValue({});
      const mockListRepoLabels = vi.fn().mockResolvedValue({
        data: [{ name: 'size/small' }],
      });

      const mockOctokit = {
        rest: {
          issues: {
            listLabelsOnIssue: mockListLabels,
            addLabels: mockAddLabels,
            listLabelsForRepo: mockListRepoLabels,
          },
        },
      };

      vi.mocked(github.getOctokit).mockReturnValue(mockOctokit as any);

      const decisions: LabelDecisions = {
        labelsToAdd: ['size/small', 'category/missing'],
        labelsToRemove: [],
        reasoning: [],
      };

      const result = await applyLabels('token', mockContext, decisions, {
        ...DEFAULT_LABELER_CONFIG.labels,
        create_missing: false,
      });
      expect(result.isOk()).toBe(true);

      const update = result._unsafeUnwrap();
      expect(update.added).toEqual(['size/small']);
      expect(update.skipped).toContain('category/missing');
      expect(mockListRepoLabels).toHaveBeenCalledWith({
        owner: 'test-owner',
        repo: 'test-repo',
        per_page: 100,
        page: 1,
      });
      expect(mockAddLabels).toHaveBeenCalledWith({
        owner: 'test-owner',
        repo: 'test-repo',
        issue_number: 1,
        labels: ['size/small'],
      });
    });

    it('should not call addLabels when every label is missing and create_missing is false', async () => {
      const mockListLabels = vi.fn().mockResolvedValue({ data: [] });
      const mockAddLabels = vi.fn().mockResolvedValue({});
      const mockListRepoLabels = vi.fn().mockResolvedValue({ data: [] });

      const mockOctokit = {
        rest: {
          issues: {
            listLabelsOnIssue: mockListLabels,
            addLabels: mockAddLabels,
            listLabelsForRepo: mockListRepoLabels,
          },
        },
      };

      vi.mocked(github.getOctokit).mockReturnValue(mockOctokit as any);

      const decisions: LabelDecisions = {
        labelsToAdd: ['size/small', 'category/missing'],
        labelsToRemove: [],
        reasoning: [],
      };

      const result = await applyLabels('token', mockContext, decisions, {
        ...DEFAULT_LABELER_CONFIG.labels,
        create_missing: false,
      });
      expect(result.isOk()).toBe(true);

      const update = result._unsafeUnwrap();
      expect(update.added).toEqual([]);
      expect(update.skipped).toEqual(['size/small', 'category/missing']);
      expect(mockAddLabels).not.toHaveBeenCalled();
    });

    it('should pass all labels to addLabels without listing repository labels when create_missing is true', async () => {
      const mockListLabels = vi.fn().mockResolvedValue({ data: [] });
      const mockAddLabels = vi.fn().mockResolvedValue({});
      const mockListRepoLabels = vi.fn().mockResolvedValue({ data: [] });

      const mockOctokit = {
        rest: {
          issues: {
            listLabelsOnIssue: mockListLabels,
            addLabels: mockAddLabels,
            listLabelsForRepo: mockListRepoLabels,
          },
        },
      };

      vi.mocked(github.getOctokit).mockReturnValue(mockOctokit as any);

      const decisions: LabelDecisions = {
        labelsToAdd: ['size/small', 'category/missing'],
        labelsToRemove: [],
        reasoning: [],
      };

      const result = await applyLabels('token', mockContext, decisions, {
        ...DEFAULT_LABELER_CONFIG.labels,
        create_missing: true,
      });
      expect(result.isOk()).toBe(true);

      const update = result._unsafeUnwrap();
      expect(update.added).toEqual(['size/small', 'category/missing']);
      expect(mockListRepoLabels).not.toHaveBeenCalled();
      expect(mockAddLabels).toHaveBeenCalledWith({
        owner: 'test-owner',
        repo: 'test-repo',
        issue_number: 1,
        labels: ['size/small', 'category/missing'],
      });
    });

    it('should not remove a custom-named violation label while the violation is still active', async () => {
      const mockListLabels = vi.fn().mockResolvedValue({
        data: [{ name: 'quality/large-files' }],
      });
      const mockAddLabels = vi.fn().mockResolvedValue({});
      const mockRemoveLabel = vi.fn().mockResolvedValue({});

      const mockOctokit = {
        rest: {
          issues: {
            listLabelsOnIssue: mockListLabels,
            addLabels: mockAddLabels,
            removeLabel: mockRemoveLabel,
          },
        },
      };

      vi.mocked(github.getOctokit).mockReturnValue(mockOctokit as any);

      const decisions: LabelDecisions = {
        labelsToAdd: ['quality/large-files'],
        labelsToRemove: [],
        reasoning: [],
      };

      const result = await applyLabels('token', mockContext, decisions, DEFAULT_LABELER_CONFIG.labels, [
        'quality/large-files',
      ]);
      expect(result.isOk()).toBe(true);

      const update = result._unsafeUnwrap();
      expect(update.removed).not.toContain('quality/large-files');
      expect(mockRemoveLabel).not.toHaveBeenCalled();
    });
  });
});
