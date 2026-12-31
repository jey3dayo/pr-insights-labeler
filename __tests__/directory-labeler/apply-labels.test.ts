import { getOctokit } from '@actions/github';
import { describe, expect, it, vi } from 'vite-plus/test';

import { applyDirectoryLabels } from '../../src/directory-labeler/label-applicator';
import { createGitHubAPIError, createPermissionError, createRateLimitError } from '../../src/errors/index.js';

vi.mock('@actions/core', () => ({
  info: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
  debug: vi.fn(),
}));

const baseContext = {
  repo: { owner: 'owner', repo: 'repo' },
  issue: { number: 1 },
};

const baseNamespaces = {
  exclusive: ['area'],
  additive: ['scope'],
};

const createOctokit = () => ({
  rest: {
    issues: {
      listLabelsOnIssue: vi.fn(),
      removeLabel: vi.fn(),
      addLabels: vi.fn(),
      createLabel: vi.fn(),
    },
  },
});

describe('directory-labeler/applyDirectoryLabels', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('converts permission errors from listing labels', async () => {
    const octokit = createOctokit();
    const error = new Error('forbidden') as Error & { status?: number };
    error.status = 403;
    octokit.rest.issues.listLabelsOnIssue.mockRejectedValue(error);

    const result = await applyDirectoryLabels(
      octokit as any,
      baseContext,
      [{ label: 'area:ui', reason: '' }],
      baseNamespaces,
    );

    expect(result.isErr()).toBe(true);
    if (result.isErr()) {
      expect(result.error.type).toBe(createPermissionError('issues: read', '').type);
    }
  });

  it('converts rate limit errors when listing labels', async () => {
    const octokit = createOctokit();
    const rateError = { response: { headers: { 'retry-after': '30' } }, status: 429 };
    octokit.rest.issues.listLabelsOnIssue.mockRejectedValue(rateError);

    const result = await applyDirectoryLabels(
      octokit as any,
      baseContext,
      [{ label: 'area:ui', reason: '' }],
      baseNamespaces,
    );

    expect(result.isErr()).toBe(true);
    if (result.isErr()) {
      expect(result.error.type).toBe(createRateLimitError(30).type);
    }
  });

  it('converts other API errors when listing labels', async () => {
    const octokit = createOctokit();
    const apiError = new Error('boom') as Error & { status?: number };
    apiError.status = 500;
    octokit.rest.issues.listLabelsOnIssue.mockRejectedValue(apiError);

    const result = await applyDirectoryLabels(
      octokit as any,
      baseContext,
      [{ label: 'area:ui', reason: '' }],
      baseNamespaces,
    );

    expect(result.isErr()).toBe(true);
    if (result.isErr()) {
      expect(result.error.type).toBe(createGitHubAPIError('', undefined).type);
    }
  });

  it('removes conflicting labels and records failures', async () => {
    const octokit = createOctokit();
    octokit.rest.issues.listLabelsOnIssue.mockResolvedValue({ data: [{ name: 'area:backend' }] });
    const removalError = new Error('cannot remove');
    octokit.rest.issues.removeLabel.mockRejectedValue(removalError);
    octokit.rest.issues.addLabels.mockResolvedValue({});

    const result = await applyDirectoryLabels(
      octokit as any,
      baseContext,
      [{ label: 'area:frontend', reason: '' }],
      baseNamespaces,
    );

    expect(result.isOk()).toBe(true);
    if (result.isOk()) {
      expect(result.value.failed).toHaveLength(1);
      expect(result.value.failed[0].label).toBe('area:backend');
      expect(result.value.applied).toContain('area:frontend');
    }
  });

  it.each([500, 422])('handles bulk add status %i', async status => {
    const octokit = createOctokit();
    const issues = octokit.rest.issues;
    issues.listLabelsOnIssue.mockResolvedValue({ data: [] });
    const failure = Object.assign(new Error('failed'), { status });
    issues.addLabels.mockRejectedValueOnce(failure).mockRejectedValueOnce(failure).mockResolvedValue({});
    issues.createLabel.mockRejectedValue(failure);
    const labels = status === 500 ? ['scope/api', 'scope/ui'] : ['scope/api'];
    const client = getOctokit('test-token');
    Object.assign(client.rest.issues, issues);
    const result = (
      await applyDirectoryLabels(
        client,
        baseContext,
        labels.map(label => ({
          label,
          matchedPattern: 'src/**',
          matchedFiles: ['src/a'],
          priority: 0,
          matchLength: 3,
        })),
        baseNamespaces,
      )
    )._unsafeUnwrap();
    if (status === 500) {
      expect(result.failed.map(item => item.label)).toEqual(labels);
      expect(result.applied).toEqual([]);
    } else {
      expect(result.applied).toEqual(labels);
      expect(result.failed).toEqual([]);
    }
  });
});
