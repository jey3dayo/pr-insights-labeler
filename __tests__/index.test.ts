import { errAsync, okAsync } from 'neverthrow';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { logErrorI18n, logInfoI18n, logWarningI18n, setFailed } from '../src/actions-io';
import { createGitHubAPIError } from '../src/errors/index.js';
import { run } from '../src/index';
import { writeSummary } from '../src/summary/summary-writer';
import { analyzePullRequest, applyLabelsStage, finalizeAction, initializeAction } from '../src/workflow/pipeline';

vi.mock('../src/actions-io', () => ({
  logInfoI18n: vi.fn(),
  logWarningI18n: vi.fn(),
  logErrorI18n: vi.fn(),
  setFailed: vi.fn(),
}));
vi.mock('../src/workflow/pipeline', () => ({
  initializeAction: vi.fn(),
  analyzePullRequest: vi.fn(),
  applyLabelsStage: vi.fn(),
  finalizeAction: vi.fn(),
}));
vi.mock('../src/summary/summary-writer', () => ({
  writeSummary: vi.fn(),
}));
vi.mock('../src/i18n.js', () => ({
  t: vi.fn((_ns: string, key: string) => key),
}));

describe('PR Insights Labeler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(initializeAction).mockReset();
    vi.mocked(analyzePullRequest).mockReset();
    vi.mocked(applyLabelsStage).mockReset();
    vi.mocked(finalizeAction).mockReset();
    vi.mocked(writeSummary).mockReset();
    vi.mocked(logInfoI18n).mockReset();
    vi.mocked(logWarningI18n).mockReset();
    vi.mocked(logErrorI18n).mockReset();
    vi.mocked(setFailed).mockReset();
  });
  describe('run()', () => {
    const baseContext = {
      token: 'token',
      prContext: {
        owner: 'owner',
        repo: 'repo',
        pullNumber: 1,
        baseSha: 'base',
        headSha: 'head',
        isDraft: true,
      },
      config: { enableSummary: true },
      labelerConfig: { runtime: { dry_run: false } },
      skipDraft: true,
    } as any;

    it('skips draft analysis without writing a disabled summary', async () => {
      vi.mocked(initializeAction).mockReturnValue(okAsync({ ...baseContext, config: { enableSummary: false } }));
      await run();
      expect(writeSummary).not.toHaveBeenCalled();
      expect(analyzePullRequest).not.toHaveBeenCalled();
      expect(setFailed).not.toHaveBeenCalled();
    });
    it('marks draft summaries as dry runs', async () => {
      vi.mocked(initializeAction).mockReturnValue(
        okAsync({ ...baseContext, labelerConfig: { runtime: { dry_run: true } } }),
      );
      vi.mocked(writeSummary).mockReturnValue(okAsync(undefined));
      await run();
      expect(writeSummary).toHaveBeenCalledWith(expect.stringContaining('dryRun.notice'));
    });
    it('stops before labeling when analysis fails', async () => {
      vi.mocked(initializeAction).mockReturnValue(okAsync({ ...baseContext, skipDraft: false }));
      vi.mocked(analyzePullRequest).mockReturnValue(errAsync(createGitHubAPIError('analysis failed', 500)));
      await run();
      expect(setFailed).toHaveBeenCalledWith(expect.stringContaining('GitHubAPIError'));
      expect(applyLabelsStage).not.toHaveBeenCalled();
      expect(finalizeAction).not.toHaveBeenCalled();
    });
    it('skips draft PR and writes summary', async () => {
      vi.mocked(initializeAction).mockReturnValue(okAsync({ ...baseContext }));
      vi.mocked(writeSummary).mockReturnValue(okAsync(undefined));

      await run();

      expect(writeSummary).toHaveBeenCalled();
      expect(logInfoI18n).toHaveBeenCalledWith('draft.summaryWritten');
      expect(analyzePullRequest).not.toHaveBeenCalled();
    });

    it('logs warning when summary write fails', async () => {
      vi.mocked(initializeAction).mockReturnValue(okAsync({ ...baseContext }));
      vi.mocked(writeSummary).mockReturnValue(errAsync(new Error('summary failed')));

      await run();

      expect(logWarningI18n).toHaveBeenCalledWith('draft.summaryWriteFailed', { message: 'summary failed' });
      expect(logInfoI18n).toHaveBeenCalledWith('completion.skippedDraft');
    });

    it('executes pipeline for active PRs', async () => {
      const context = { ...baseContext, skipDraft: false, config: { enableSummary: false } };
      const artifacts = {
        files: [],
        analysis: {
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
        },
        hasViolations: false,
      } as any;

      vi.mocked(initializeAction).mockReturnValue(okAsync(context));
      vi.mocked(analyzePullRequest).mockReturnValue(okAsync(artifacts));
      vi.mocked(applyLabelsStage).mockReturnValue(okAsync(undefined));
      vi.mocked(finalizeAction).mockReturnValue(okAsync(undefined));

      await run();

      expect(analyzePullRequest).toHaveBeenCalledWith(context);
      expect(applyLabelsStage).toHaveBeenCalledWith(context, artifacts);
      expect(finalizeAction).toHaveBeenCalledWith(context, artifacts);
    });

    it('formats unexpected errors with type information', async () => {
      vi.mocked(initializeAction).mockReturnValue(errAsync({ type: 'UnexpectedError', message: 'boom' } as any));

      await run();

      expect(logErrorI18n).toHaveBeenCalledWith('completion.failed', { message: '[UnexpectedError] boom' });
      expect(setFailed).toHaveBeenCalledWith('[UnexpectedError] boom');
    });

    it('formats GitHub API errors with status', async () => {
      vi.mocked(initializeAction).mockReturnValue(
        errAsync({ type: 'GitHubAPIError', message: 'GitHub API error: failure', status: 500 } as any),
      );

      await run();

      expect(logErrorI18n).toHaveBeenCalledWith('completion.failed', {
        message: '[GitHubAPIError (status 500)] GitHub API error: failure',
      });
      expect(setFailed).toHaveBeenCalledWith('[GitHubAPIError (status 500)] GitHub API error: failure');
    });
  });
});
