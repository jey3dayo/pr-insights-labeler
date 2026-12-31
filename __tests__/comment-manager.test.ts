import * as core from '@actions/core';
import * as github from '@actions/github';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

vi.mock('@actions/github');
vi.mock('@actions/core');

import { COMMENT_SIGNATURE, generateCommentBody } from '../src/comment-manager';
import type { AnalysisResult } from '../src/file-metrics';
import { changeLanguage, initializeI18n, resetI18n } from '../src/i18n';

describe('CommentManager', () => {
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
    describe('i18n support', () => {
      it('distinguishes a long file from excessive PR additions in Japanese', () => {
        changeLanguage('ja');
        const body = generateCommentBody({
          metrics: {
            totalFiles: 2,
            totalAdditions: 181,
            excludedAdditions: 227,
            filesAnalyzed: [{ path: 'src/parser.ts', size: 12000, lines: 501, additions: 181, deletions: 0 }],
            filesExcluded: ['package-lock.json'],
            filesSkippedBinary: [],
            filesSkippedByLimit: [],
            filesWithErrors: [],
          },
          violations: {
            largeFiles: [],
            exceedsFileLines: [
              { file: 'src/parser.ts', actualValue: 501, limit: 500, violationType: 'lines', severity: 'warning' },
            ],
            exceedsAdditions: false,
            exceedsFileCount: false,
          },
        });

        expect(body).toContain('行数上限を超えたファイル：1件');
        expect(body).toContain('判定対象の追加行数: **181**');
        expect(body).toContain('判定対象外の追加行数（除外設定・解析エラー）: **227**');
        expect(body).toContain('解析済みファイル数: **1**');
        expect(body).toContain('別ファイル');
        expect(body).not.toContain('別のPR');
        expect(body).not.toContain('auto/excessive-changes');

        changeLanguage('en');
      });
    });

    it('should generate success message when no violations', () => {
      const analysisResult: AnalysisResult = {
        metrics: {
          totalFiles: 5,
          totalAdditions: 100,
          excludedAdditions: 0,
          filesAnalyzed: [],
          filesExcluded: ['package-lock.json'],
          filesSkippedBinary: ['image.png'],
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

      expect(body).toContain('✅ PR check: no limit violations detected');
      expect(body).toContain('Additions counted toward the limit: **100**');
      expect(body).toContain('Files analyzed: **0**');
      expect(body).toContain('Files matching exclusion patterns: **1**');
      expect(body).toContain('Binary files skipped: **1**');
      expect(body).toContain(COMMENT_SIGNATURE);
    });

    it('should generate warning message with violations', () => {
      const analysisResult: AnalysisResult = {
        metrics: {
          totalFiles: 10,
          totalAdditions: 1500,
          excludedAdditions: 0,
          filesAnalyzed: [
            {
              path: 'src/large.ts',
              size: 2000000,
              lines: 2000,
              additions: 1000,
              deletions: 0,
            },
            {
              path: 'src/normal.ts',
              size: 5000,
              lines: 100,
              additions: 50,
              deletions: 10,
            },
          ],
          filesExcluded: [],
          filesSkippedBinary: [],
          filesSkippedByLimit: [],
          filesWithErrors: [],
        },
        violations: {
          largeFiles: [
            {
              file: 'src/large.ts',
              actualValue: 2000000,
              limit: 1000000,
              violationType: 'size',
              severity: 'critical',
            },
          ],
          exceedsFileLines: [
            {
              file: 'src/large.ts',
              actualValue: 2000,
              limit: 1000,
              violationType: 'lines',
              severity: 'warning',
            },
          ],
          exceedsAdditions: true,
          exceedsFileCount: false,
        },
      };

      const body = generateCommentBody(analysisResult);

      expect(body).toContain('📊 PR check: limits exceeded');
      expect(body).toMatch(/auto\/too-many-lines[\s\S]*### 📈 Change breakdown/);
      expect(body).toContain('Counted additions exceed the limit');
      expect(body).not.toContain('### 🚫 Large Files Detected');
      expect(body).not.toContain('### ⚠️ Files Exceed Line Limit');
      expect(body).toContain('### 📊 Files by size');
      expect(body).toContain('| File Name | Size | Lines | Changes | Status |');
      expect(body).toContain(COMMENT_SIGNATURE);
    });
  });
});
