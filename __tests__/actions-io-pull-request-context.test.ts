import * as core from '@actions/core';
import * as github from '@actions/github';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { getPullRequestContext } from '../src/actions-io';

const pullsGet = vi.fn();

vi.mock('@actions/core');
vi.mock('@actions/github', () => ({
  context: { eventName: '', payload: {}, repo: { owner: 'octo', repo: 'repo' } },
  getOctokit: vi.fn(() => ({ rest: { pulls: { get: pullsGet } } })),
}));

function setEvent(eventName: string, payload: Record<string, unknown>): void {
  Object.assign(github.context, { eventName, payload });
}

describe('getPullRequestContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(core.getInput).mockReturnValue('');
    pullsGet.mockResolvedValue({
      data: { number: 42, base: { sha: 'api-base' }, head: { sha: 'api-head' }, draft: true },
    });
  });

  it('reads the PR from the event payload and never from pr_number on pull_request events', async () => {
    setEvent('pull_request', {
      pull_request: { number: 7, base: { sha: 'event-base' }, head: { sha: 'event-head' }, draft: false },
    });
    vi.mocked(core.getInput).mockReturnValue('42');

    await expect(getPullRequestContext('token')).resolves.toEqual({
      owner: 'octo',
      repo: 'repo',
      pullNumber: 7,
      baseSha: 'event-base',
      headSha: 'event-head',
      isDraft: false,
    });
    expect(pullsGet).not.toHaveBeenCalled();
  });

  it('fetches the PR named by pr_number on workflow_dispatch', async () => {
    setEvent('workflow_dispatch', { inputs: { pr_number: '42' } });
    vi.mocked(core.getInput).mockReturnValue('42');

    await expect(getPullRequestContext('token')).resolves.toEqual({
      owner: 'octo',
      repo: 'repo',
      pullNumber: 42,
      baseSha: 'api-base',
      headSha: 'api-head',
      isDraft: true,
    });
    expect(github.getOctokit).toHaveBeenCalledWith('token');
    expect(pullsGet).toHaveBeenCalledWith({ owner: 'octo', repo: 'repo', pull_number: 42 });
  });

  it('fails on workflow_dispatch without pr_number', async () => {
    setEvent('workflow_dispatch', {});

    await expect(getPullRequestContext('token')).rejects.toThrow(/context of a pull request/);
    expect(pullsGet).not.toHaveBeenCalled();
  });

  it('rejects a pr_number that is not a positive integer', async () => {
    setEvent('workflow_dispatch', {});
    vi.mocked(core.getInput).mockReturnValue('12abc');

    await expect(getPullRequestContext('token')).rejects.toThrow(/pr_number must be a positive integer/);
    expect(pullsGet).not.toHaveBeenCalled();
  });

  it('ignores pr_number on events other than workflow_dispatch that carry no PR payload', async () => {
    setEvent('push', {});
    vi.mocked(core.getInput).mockReturnValue('42');

    await expect(getPullRequestContext('token')).rejects.toThrow(/context of a pull request/);
    expect(pullsGet).not.toHaveBeenCalled();
  });
});
