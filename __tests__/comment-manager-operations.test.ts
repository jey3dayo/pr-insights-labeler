import * as core from '@actions/core';
import * as github from '@actions/github';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

vi.mock('@actions/github');
vi.mock('@actions/core');

import {
  COMMENT_SIGNATURE,
  CommentConfig,
  deleteComment,
  findExistingComment,
  manageComment,
  postComment,
  updateComment,
} from '../src/comment-manager';
import type { AnalysisResult } from '../src/file-metrics';
import { changeLanguage, initializeI18n, resetI18n } from '../src/i18n';

describe('CommentManager (operations)', () => {
  let mockOctokit: any;
  let mockListComments: ReturnType<typeof vi.fn>;
  let mockCreateComment: ReturnType<typeof vi.fn>;
  let mockUpdateComment: ReturnType<typeof vi.fn>;
  let mockDeleteComment: ReturnType<typeof vi.fn>;
  let mockPaginateIterator: ReturnType<typeof vi.fn>;

  const createPaginateIterator = (pages: any[][]) => {
    return (async function* () {
      for (const data of pages) {
        yield { data };
      }
    })();
  };

  beforeEach(() => {
    vi.clearAllMocks();

    vi.setSystemTime(new Date('2025-10-18T15:30:00Z'));

    resetI18n();
    initializeI18n('en');
    changeLanguage('en');

    mockListComments = vi.fn();
    mockCreateComment = vi.fn();
    mockUpdateComment = vi.fn();
    mockDeleteComment = vi.fn();
    mockPaginateIterator = vi.fn();

    mockOctokit = {
      rest: {
        issues: {
          listComments: mockListComments,
          createComment: mockCreateComment,
          updateComment: mockUpdateComment,
          deleteComment: mockDeleteComment,
        },
      },
      paginate: {
        iterator: mockPaginateIterator,
      },
    };

    vi.mocked(github.getOctokit).mockReturnValue(mockOctokit);
    vi.mocked(core.info).mockImplementation(() => {});
    vi.mocked(core.warning).mockImplementation(() => {});
  });

  afterEach(() => {
    vi.resetAllMocks();
    vi.useRealTimers();
  });

  describe('findExistingComment', () => {
    it('should find comment with signature', async () => {
      mockPaginateIterator.mockReturnValue(
        createPaginateIterator([
          [
            { id: 1, body: 'Regular comment' },
            { id: 2, body: `Some content\n${COMMENT_SIGNATURE}`, user: { login: 'github-actions[bot]', type: 'Bot' } },
            { id: 3, body: 'Another comment' },
          ],
        ]),
      );

      const result = await findExistingComment('token', {
        owner: 'owner',
        repo: 'repo',
        pullNumber: 123,
      });

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value).toBe(2);
      }
    });

    it('should ignore a comment with the signature posted by a non-bot user', async () => {
      mockPaginateIterator.mockReturnValue(
        createPaginateIterator([
          [{ id: 2, body: `Some content\n${COMMENT_SIGNATURE}`, user: { login: 'some-user', type: 'User' } }],
        ]),
      );

      const result = await findExistingComment('token', {
        owner: 'owner',
        repo: 'repo',
        pullNumber: 123,
      });

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value).toBeNull();
      }
    });

    it('should return null when no matching comment', async () => {
      mockPaginateIterator.mockReturnValue(
        createPaginateIterator([
          [
            { id: 1, body: 'Regular comment' },
            { id: 2, body: 'Another comment' },
          ],
        ]),
      );

      const result = await findExistingComment('token', {
        owner: 'owner',
        repo: 'repo',
        pullNumber: 123,
      });

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value).toBeNull();
      }
    });

    it('should handle pagination', async () => {
      mockPaginateIterator.mockReturnValue(
        createPaginateIterator([
          Array.from({ length: 100 }, (_, i) => ({
            id: i + 1,
            body: `Comment ${i + 1}`,
          })),
          [
            { id: 101, body: `Match\n${COMMENT_SIGNATURE}`, user: { login: 'github-actions[bot]', type: 'Bot' } },
            { id: 102, body: 'Last comment' },
          ],
        ]),
      );

      const result = await findExistingComment('token', {
        owner: 'owner',
        repo: 'repo',
        pullNumber: 123,
      });

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value).toBe(101);
      }
    });

    it('should return error on API failure', async () => {
      mockPaginateIterator.mockImplementation(() => {
        throw new Error('API error');
      });

      const result = await findExistingComment('token', {
        owner: 'owner',
        repo: 'repo',
        pullNumber: 123,
      });

      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error.type).toBe('GitHubAPIError');
      }
    });
  });

  describe('postComment', () => {
    it('should create new comment', async () => {
      mockCreateComment.mockResolvedValue({
        data: { id: 123, body: 'Test comment' },
      });

      const result = await postComment('Test comment', 'token', {
        owner: 'owner',
        repo: 'repo',
        pullNumber: 123,
      });

      expect(result.isOk()).toBe(true);
      expect(mockCreateComment).toHaveBeenCalledWith({
        owner: 'owner',
        repo: 'repo',
        issue_number: 123,
        body: 'Test comment',
      });
    });

    it('should return error on failure', async () => {
      mockCreateComment.mockRejectedValue(new Error('Permission denied'));

      const result = await postComment('Test', 'token', {
        owner: 'owner',
        repo: 'repo',
        pullNumber: 123,
      });

      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error.type).toBe('GitHubAPIError');
      }
    });
  });

  describe('updateComment', () => {
    it('should update existing comment', async () => {
      mockUpdateComment.mockResolvedValue({
        data: { id: 123, body: 'Updated' },
      });

      const result = await updateComment(123, 'Updated', 'token', {
        owner: 'owner',
        repo: 'repo',
        pullNumber: 123,
      });

      expect(result.isOk()).toBe(true);
      expect(mockUpdateComment).toHaveBeenCalledWith({
        owner: 'owner',
        repo: 'repo',
        comment_id: 123,
        body: 'Updated',
      });
    });
  });

  describe('deleteComment', () => {
    it('should delete comment', async () => {
      mockDeleteComment.mockResolvedValue({});

      const result = await deleteComment(123, 'token', {
        owner: 'owner',
        repo: 'repo',
        pullNumber: 123,
      });

      expect(result.isOk()).toBe(true);
      expect(mockDeleteComment).toHaveBeenCalledWith({
        owner: 'owner',
        repo: 'repo',
        comment_id: 123,
      });
    });
  });

  describe('manageComment', () => {
    const cleanAnalysis: AnalysisResult = {
      metrics: {
        totalFiles: 1,
        totalAdditions: 10,
        excludedAdditions: 0,
        filesAnalyzed: [],
        filesExcluded: [],
        filesSkippedBinary: [],
        filesSkippedByLimit: [],
        filesWithErrors: [],
      },
      violations: {
        largeFiles: [],
        exceedsFileLines: [],
        exceedsAdditions: false,
        exceedsFileCount: false,
      },
    };

    const context = { owner: 'owner', repo: 'repo', pullNumber: 123 };

    it('skips a clean PR with no previous comment', async () => {
      mockPaginateIterator.mockReturnValue(createPaginateIterator([[]]));
      const result = await manageComment(cleanAnalysis, { commentMode: 'auto' }, 'token', context);
      expect(result._unsafeUnwrap().action).toBe('skipped');
      expect(mockCreateComment).not.toHaveBeenCalled();
      expect(mockDeleteComment).not.toHaveBeenCalled();
    });

    it('posts a gate failure in auto mode without metrics violations', async () => {
      mockPaginateIterator.mockReturnValue(createPaginateIterator([[]]));
      mockCreateComment.mockResolvedValue({ data: { id: 456 } });
      const result = await manageComment(
        cleanAnalysis,
        {
          commentMode: 'auto',
          gateFailures: [{ gate: 'fail_on_pr_size', reason: 'PR exceeds budget', logMessage: 'limit exceeded' }],
        },
        'token',
        context,
      );
      expect(result._unsafeUnwrap().action).toBe('created');
      expect(mockCreateComment).toHaveBeenCalledWith(
        expect.objectContaining({ body: expect.stringContaining('PR exceeds budget') }),
      );
    });

    it.each(['always', 'auto'] as const)('propagates existing comment API failures in %s mode', async commentMode => {
      mockPaginateIterator.mockReturnValue(
        createPaginateIterator([
          [{ id: 789, body: COMMENT_SIGNATURE, user: { login: 'github-actions[bot]', type: 'Bot' } }],
        ]),
      );
      const operation = commentMode === 'always' ? mockUpdateComment : mockDeleteComment;
      operation.mockRejectedValue(new Error('access denied'));
      const result = await manageComment(cleanAnalysis, { commentMode }, 'token', context);
      expect(operation).toHaveBeenCalled();
      expect(result._unsafeUnwrapErr().type).toBe('GitHubAPIError');
    });
    it('should create comment when mode is always', async () => {
      const config: CommentConfig = {
        commentMode: 'always',
      };

      const analysisResult = cleanAnalysis;
      mockPaginateIterator.mockReturnValue(createPaginateIterator([[]]));
      mockCreateComment.mockResolvedValue({ data: { id: 123 } });

      const result = await manageComment(analysisResult, config, 'token', {
        owner: 'owner',
        repo: 'repo',
        pullNumber: 123,
      });

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.action).toBe('created');
        expect(result.value.commentId).toBe(123);
      }
    });

    it('should update existing comment when mode is always', async () => {
      const config: CommentConfig = {
        commentMode: 'always',
      };

      const analysisResult: AnalysisResult = {
        metrics: {
          totalFiles: 1,
          totalAdditions: 10,
          excludedAdditions: 0,
          filesAnalyzed: [],
          filesExcluded: [],
          filesSkippedBinary: [],
          filesSkippedByLimit: [],
          filesWithErrors: [],
        },
        violations: {
          largeFiles: [],
          exceedsFileLines: [],
          exceedsAdditions: false,
          exceedsFileCount: false,
        },
      };

      mockPaginateIterator.mockReturnValue(
        createPaginateIterator([
          [{ id: 456, body: `Old\n${COMMENT_SIGNATURE}`, user: { login: 'github-actions[bot]', type: 'Bot' } }],
        ]),
      );
      mockUpdateComment.mockResolvedValue({ data: { id: 456 } });

      const result = await manageComment(analysisResult, config, 'token', {
        owner: 'owner',
        repo: 'repo',
        pullNumber: 123,
      });

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.action).toBe('updated');
        expect(result.value.commentId).toBe(456);
      }
    });

    it('should create comment only on violations when mode is auto', async () => {
      const config: CommentConfig = {
        commentMode: 'auto',
      };

      const withViolations: AnalysisResult = {
        metrics: {
          totalFiles: 1,
          totalAdditions: 1000,
          excludedAdditions: 0,
          filesAnalyzed: [],
          filesExcluded: [],
          filesSkippedBinary: [],
          filesSkippedByLimit: [],
          filesWithErrors: [],
        },
        violations: {
          largeFiles: [],
          exceedsFileLines: [],
          exceedsAdditions: true,
          exceedsFileCount: false,
        },
      };

      mockPaginateIterator.mockReturnValueOnce(createPaginateIterator([[]]));
      mockCreateComment.mockResolvedValue({ data: { id: 789 } });

      let result = await manageComment(withViolations, config, 'token', {
        owner: 'owner',
        repo: 'repo',
        pullNumber: 123,
      });

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.action).toBe('created');
      }

      const noViolations: AnalysisResult = {
        ...withViolations,
        violations: {
          largeFiles: [],
          exceedsFileLines: [],
          exceedsAdditions: false,
          exceedsFileCount: false,
        },
      };

      mockPaginateIterator.mockReturnValueOnce(
        createPaginateIterator([
          [{ id: 789, body: `Old\n${COMMENT_SIGNATURE}`, user: { login: 'github-actions[bot]', type: 'Bot' } }],
        ]),
      );
      mockDeleteComment.mockResolvedValue({});

      result = await manageComment(noViolations, config, 'token', {
        owner: 'owner',
        repo: 'repo',
        pullNumber: 123,
      });

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.action).toBe('deleted');
        expect(result.value.commentId).toBe(789);
      }
    });

    it('should never create comment when mode is never', async () => {
      const config: CommentConfig = {
        commentMode: 'never',
      };

      const analysisResult: AnalysisResult = {
        metrics: {
          totalFiles: 1,
          totalAdditions: 1000,
          excludedAdditions: 0,
          filesAnalyzed: [],
          filesExcluded: [],
          filesSkippedBinary: [],
          filesSkippedByLimit: [],
          filesWithErrors: [],
        },
        violations: {
          largeFiles: [],
          exceedsFileLines: [],
          exceedsAdditions: true,
          exceedsFileCount: false,
        },
      };

      mockPaginateIterator.mockReturnValue(
        createPaginateIterator([
          [{ id: 999, body: `Old\n${COMMENT_SIGNATURE}`, user: { login: 'github-actions[bot]', type: 'Bot' } }],
        ]),
      );
      mockDeleteComment.mockResolvedValue({});

      const result = await manageComment(analysisResult, config, 'token', {
        owner: 'owner',
        repo: 'repo',
        pullNumber: 123,
      });

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.action).toBe('deleted');
      }
      expect(mockCreateComment).not.toHaveBeenCalled();
    });
  });
});
