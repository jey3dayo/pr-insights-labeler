import * as core from '@actions/core';
import * as github from '@actions/github';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

vi.mock('@actions/github');
vi.mock('@actions/core');

import { generateCommentBody } from '../src/comment-manager';
import type { AnalysisResult } from '../src/file-metrics';
import { changeLanguage, initializeI18n, resetI18n } from '../src/i18n';

describe('CommentManager (comment body details)', () => {
  let mockOctokit: any;
  let mockListComments: ReturnType<typeof vi.fn>;
  let mockCreateComment: ReturnType<typeof vi.fn>;
  let mockUpdateComment: ReturnType<typeof vi.fn>;
  let mockDeleteComment: ReturnType<typeof vi.fn>;
  let mockPaginateIterator: ReturnType<typeof vi.fn>;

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
  describe('generateCommentBody', () => {
    it('should include top large files table', () => {
      const analysisResult: AnalysisResult = {
        metrics: {
          totalFiles: 5,
          totalAdditions: 200,
          excludedAdditions: 0,
          filesAnalyzed: [
            {
              path: 'src/file1.ts',
              size: 50000,
              lines: 500,
              additions: 100,
              deletions: 20,
            },
            {
              path: 'src/file2.ts',
              size: 30000,
              lines: 300,
              additions: 50,
              deletions: 10,
            },
            {
              path: 'src/file3.ts',
              size: 20000,
              lines: 200,
              additions: 30,
              deletions: 5,
            },
            {
              path: 'src/file4.ts',
              size: 10000,
              lines: 100,
              additions: 15,
              deletions: 2,
            },
            {
              path: 'src/file5.ts',
              size: 5000,
              lines: 50,
              additions: 5,
              deletions: 1,
            },
          ],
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

      const body = generateCommentBody(analysisResult);

      expect(body).toContain('### 📊 Files by size');
      expect(body).toContain('| File Name | Size | Lines | Changes | Status |');
      expect(body).toContain('src/file1.ts');
      expect(body).toContain('48.8 KB');
      expect(body).toContain('500');
      expect(body).toContain('+100/-20');
      expect(body).toContain('✅ OK');
    });

    const emptyAnalysis: AnalysisResult = {
      metrics: {
        totalFiles: 0,
        totalAdditions: 0,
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

    it('shows a failed check instead of success for a gate failure alone', () => {
      const body = generateCommentBody(emptyAnalysis, [
        { gate: 'fail_on_pr_size', reason: 'PR exceeds budget', logMessage: 'limit exceeded' },
      ]);
      expect(body).toMatch(/^## 🚫/m);
      expect(body).toContain('PR exceeds budget');
    });

    it('lists only the first ten analysis errors and counts the rest', () => {
      const filesWithErrors = Array.from({ length: 12 }, (_, i) => `error-${i}.ts`);
      const body = generateCommentBody({
        ...emptyAnalysis,
        metrics: { ...emptyAnalysis.metrics, totalFiles: 12, filesWithErrors },
      });
      expect(body).toContain('error-9.ts');
      expect(body).not.toContain('error-10.ts');
      expect(body).toContain('2 more');
    });
    it('should handle empty analysis result', () => {
      const analysisResult = emptyAnalysis;
      const body = generateCommentBody(analysisResult);

      expect(body).toContain('✅ PR check: no limit violations detected');
      expect(body).toContain('No files to display');
    });

    it('should show files with errors if present', () => {
      const analysisResult: AnalysisResult = {
        metrics: {
          totalFiles: 3,
          totalAdditions: 50,
          excludedAdditions: 0,
          filesAnalyzed: [],
          filesExcluded: [],
          filesSkippedBinary: [],
          filesSkippedByLimit: [],
          filesWithErrors: ['src/error1.ts', 'src/error2.ts'],
        },
        violations: {
          largeFiles: [],
          exceedsFileLines: [],
          exceedsAdditions: false,
          exceedsFileCount: false,
        },
      };

      const body = generateCommentBody(analysisResult);

      expect(body).toContain('Files with analysis errors: **2**');
      expect(body).toContain('### ⚠️ Analysis Errors');
      expect(body).toContain('Some files could not be analyzed:');
    });
  });
});
