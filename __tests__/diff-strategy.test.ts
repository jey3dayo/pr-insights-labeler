import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

vi.mock('child_process');
vi.mock('util', () => {
  const mockFn = vi.fn();
  return {
    promisify: vi.fn(() => mockFn),
  };
});
vi.mock('@actions/github');
vi.mock('@actions/core');

import { promisify } from 'node:util';

import * as core from '@actions/core';
import * as github from '@actions/github';

import { getDiffFiles } from '../src/diff-strategy';
import { initializeI18n, resetI18n } from '../src/i18n.js';

describe('DiffStrategy', () => {
  let mockExecAsync: ReturnType<typeof vi.fn>;
  let mockListFiles: ReturnType<typeof vi.fn>;
  let mockOctokit: any;

  beforeEach(() => {
    vi.clearAllMocks();

    const originalLang = process.env['LANG'];
    const originalLanguage = process.env['LANGUAGE'];
    delete process.env['LANG'];
    delete process.env['LANGUAGE'];

    resetI18n();
    initializeI18n('en');

    if (originalLang) {
      process.env['LANG'] = originalLang;
    }
    if (originalLanguage) {
      process.env['LANGUAGE'] = originalLanguage;
    }

    mockExecAsync = (promisify as unknown as () => ReturnType<typeof vi.fn>)();

    mockListFiles = vi.fn();
    mockOctokit = {
      rest: {
        pulls: {
          listFiles: mockListFiles,
        },
      },
    };

    vi.mocked(github.getOctokit).mockReturnValue(mockOctokit);

    vi.mocked(core.debug).mockImplementation(() => {});
    vi.mocked(core.info).mockImplementation(() => {});
    vi.mocked(core.warning).mockImplementation(() => {});
    vi.mocked(core.error).mockImplementation(() => {});
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('getDiffFiles', () => {
    const context = {
      owner: 'test-owner',
      repo: 'test-repo',
      pullNumber: 123,
      baseSha: 'base-sha',
      headSha: 'head-sha',
    };

    it('requests NUL-delimited non-deleted changes since the merge base', async () => {
      mockExecAsync.mockResolvedValue({ stdout: '1\t0\tfile.ts\0', stderr: '' });
      await getDiffFiles(context, 'test-token');
      expect(mockExecAsync.mock.calls[0]?.[1]).toEqual(
        expect.arrayContaining(['-z', '--diff-filter=ACMR', `${context.baseSha}...${context.headSha}`]),
      );
    });
    it('ignores partial binary counts and stops at a broken path pair', async () => {
      mockExecAsync.mockResolvedValue({
        stdout: ['1\t2\tok.ts', '-\t1\ta', '1\t-\tb', '0\t0\t', '', 'bad', '2\t1\tafter'].join('\0'),
        stderr: '',
      });
      const result = await getDiffFiles(context, 'test-token');
      expect(result._unsafeUnwrap().files.map(file => file.filename)).toEqual(['ok.ts']);
    });
    it('should use local git strategy when available', async () => {
      const gitOutput = [
        '100\t0\tsrc/file1.ts',
        '50\t10\tsrc/file2.ts',
        '0\t0\t',
        'src/old.md',
        'src/file3.md',
        '',
      ].join('\0');

      mockExecAsync.mockResolvedValue({
        stdout: gitOutput,
        stderr: '',
      });

      const result = await getDiffFiles(context, 'test-token');

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.files).toHaveLength(3);
        expect(result.value.files[0]).toEqual({
          filename: 'src/file1.ts',
          additions: 100,
          deletions: 0,
          status: 'added',
        });
        expect(result.value.files[1]).toEqual({
          filename: 'src/file2.ts',
          additions: 50,
          deletions: 10,
          status: 'modified',
        });
        expect(result.value.files[2]).toEqual({
          filename: 'src/file3.md',
          additions: 0,
          deletions: 0,
          status: 'renamed',
        });
        expect(result.value.strategy).toBe('local-git');
      }
    });

    it('should fallback to GitHub API when local git fails', async () => {
      mockExecAsync.mockRejectedValue(new Error('Command not found'));

      mockListFiles
        .mockResolvedValueOnce({
          data: [
            {
              filename: 'api/file1.ts',
              additions: 200,
              deletions: 50,
              status: 'modified',
            },
            {
              filename: 'api/file2.ts',
              additions: 100,
              deletions: 0,
              status: 'added',
            },
          ],
        })
        .mockResolvedValueOnce({ data: [] });

      const result = await getDiffFiles(context, 'test-token');

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.files).toHaveLength(2);
        expect(result.value.files[0]?.filename).toBe('api/file1.ts');
        expect(result.value.strategy).toBe('github-api');
      }
    });

    it('should handle pagination for GitHub API', async () => {
      const page1 = Array.from({ length: 100 }, (_, i) => ({
        filename: `file${i}.ts`,
        additions: 10,
        deletions: 5,
        status: 'modified' as const,
      }));

      const page2 = Array.from({ length: 50 }, (_, i) => ({
        filename: `file${i + 100}.ts`,
        additions: 20,
        deletions: 10,
        status: 'modified' as const,
      }));

      mockExecAsync.mockRejectedValue(new Error('Command not found'));

      mockListFiles
        .mockResolvedValueOnce({ data: page1 })
        .mockResolvedValueOnce({ data: page2 })
        .mockResolvedValueOnce({ data: [] });

      const result = await getDiffFiles(context, 'test-token');

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.files).toHaveLength(150);
        expect(mockListFiles).toHaveBeenCalledTimes(3);
      }
    });

    it('should count the same changed paths with local git and the GitHub API', async () => {
      mockExecAsync.mockResolvedValueOnce({
        stdout: [
          '-\t-\tassets/logo.png',
          '0\t100\tsrc/trimmed.ts',
          '0\t0\t',
          'src/old.ts',
          'src/renamed.ts',
          '-\t-\t',
          'old.png',
          'new.png',
          '',
        ].join('\0'),
        stderr: '',
      });
      mockExecAsync.mockRejectedValueOnce(new Error('Git not available'));

      const expectedFiles = [
        { filename: 'assets/logo.png', additions: 0, deletions: 0, status: 'modified' },
        { filename: 'src/trimmed.ts', additions: 0, deletions: 100, status: 'modified' },
        { filename: 'src/renamed.ts', additions: 0, deletions: 0, status: 'renamed' },
        { filename: 'new.png', additions: 0, deletions: 0, status: 'renamed' },
      ];
      mockListFiles
        .mockResolvedValueOnce({
          data: [...expectedFiles, { filename: 'src/removed.ts', additions: 0, deletions: 100, status: 'removed' }],
        })
        .mockResolvedValueOnce({ data: [] });

      const local = await getDiffFiles(context, 'test-token');
      const api = await getDiffFiles(context, 'test-token');

      expect(local._unsafeUnwrap()).toEqual({ strategy: 'local-git', files: expectedFiles });
      expect(api._unsafeUnwrap()).toEqual({ strategy: 'github-api', files: expectedFiles });
    });

    it('should return DiffError when both strategies fail', async () => {
      mockExecAsync.mockRejectedValue(new Error('Git command failed'));
      mockListFiles.mockRejectedValue(new Error('API error'));

      const result = await getDiffFiles(context, 'test-token');

      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error.type).toBe('DiffError');
        expect(result.error.message).toContain('Failed to get diff');
      }
    });

    it('should handle empty diff', async () => {
      mockExecAsync.mockResolvedValue({
        stdout: '',
        stderr: '',
      });

      const result = await getDiffFiles(context, 'test-token');

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.files).toHaveLength(0);
        expect(result.value.strategy).toBe('local-git');
      }
    });

    it('should handle malformed git output gracefully', async () => {
      const gitOutput = [
        '100\t0\tsrc/valid.ts',
        'invalid record',
        '50\tsrc/missing-field.ts',
        '\t\t',
        '100\t0\tsrc/another-valid.ts',
        '',
      ].join('\0');

      mockExecAsync.mockResolvedValue({
        stdout: gitOutput,
        stderr: '',
      });

      const result = await getDiffFiles(context, 'test-token');

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.files).toHaveLength(2);
        expect(result.value.files[0]?.filename).toBe('src/valid.ts');
        expect(result.value.files[1]?.filename).toBe('src/another-valid.ts');
      }
    });

    it('preserves literal arrow, braces, tab and newline in changed paths', async () => {
      const regularPath = 'src/{literal => arrow}\t日本語\n.ts  ';
      const binaryPath = 'assets/a => b.png';
      const renamedPath = 'src/ new\tname\n.ts ';
      mockExecAsync.mockResolvedValue({
        stdout: ['1\t0\t' + regularPath, '-\t-\t' + binaryPath, '2\t1\t', 'src/old\tname.ts', renamedPath, ''].join(
          '\0',
        ),
        stderr: '',
      });

      const result = await getDiffFiles(context, 'test-token');

      expect(result._unsafeUnwrap().files).toEqual([
        { filename: regularPath, additions: 1, deletions: 0, status: 'added' },
        { filename: binaryPath, additions: 0, deletions: 0, status: 'modified' },
        { filename: renamedPath, additions: 2, deletions: 1, status: 'modified' },
      ]);
    });

    it('should handle GitHub API with removed files', async () => {
      mockExecAsync.mockRejectedValue(new Error('Git not available'));

      mockListFiles
        .mockResolvedValueOnce({
          data: [
            {
              filename: 'file1.ts',
              additions: 100,
              deletions: 0,
              status: 'added',
            },
            {
              filename: 'file2.ts',
              additions: 0,
              deletions: 100,
              status: 'removed',
            },
            {
              filename: 'file3.ts',
              additions: 50,
              deletions: 10,
              status: 'modified',
            },
          ],
        })
        .mockResolvedValueOnce({ data: [] });

      const result = await getDiffFiles(context, 'test-token');

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.files).toHaveLength(2);
        const filenames = result.value.files.map(f => f.filename);
        expect(filenames).not.toContain('file2.ts');
      }
    });
  });
});

describe('DiffStrategy (mutation audit survivors)', () => {
  let mockExecAsync: ReturnType<typeof vi.fn>;
  let mockListFiles: ReturnType<typeof vi.fn>;

  const context = {
    owner: 'test-owner',
    repo: 'test-repo',
    pullNumber: 123,
    baseSha: 'base-sha',
    headSha: 'head-sha',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    resetI18n();
    initializeI18n('en');
    mockExecAsync = (promisify as unknown as () => ReturnType<typeof vi.fn>)();
    mockListFiles = vi.fn();
    const mockOctokit = { rest: { pulls: { listFiles: mockListFiles } } };
    vi.mocked(github.getOctokit).mockReturnValue(mockOctokit as never);
    vi.mocked(core.debug).mockImplementation(() => {});
    vi.mocked(core.info).mockImplementation(() => {});
    vi.mocked(core.warning).mockImplementation(() => {});
    vi.mocked(core.error).mockImplementation(() => {});
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it('should reject lines where only one of additions or deletions is not a number', async () => {
    mockExecAsync.mockResolvedValue({
      stdout: 'abc\t5\tsrc/bad-additions.ts\0' + '5\txyz\tsrc/bad-deletions.ts\0' + '10\t5\tsrc/good.ts\0',
      stderr: '',
    });

    const result = await getDiffFiles(context, 'test-token');

    expect(result.isOk()).toBe(true);
    if (result.isOk()) {
      expect(result.value.files.map(f => f.filename)).toEqual(['src/good.ts']);
    }
  });

  it('should request pages in increasing order when paginating the GitHub API', async () => {
    mockExecAsync.mockRejectedValue(new Error('Command not found'));

    const requestedPages: number[] = [];
    mockListFiles.mockImplementation((args: { page: number }) => {
      requestedPages.push(args.page);
      if (args.page === 1) {
        return Promise.resolve({
          data: Array.from({ length: 100 }, (_, i) => ({
            filename: `file${i}.ts`,
            additions: 10,
            deletions: 5,
            status: 'modified' as const,
          })),
        });
      }
      if (args.page === 2) {
        return Promise.resolve({
          data: [{ filename: 'file100.ts', additions: 1, deletions: 0, status: 'modified' as const }],
        });
      }
      return Promise.resolve({ data: [] });
    });

    const result = await getDiffFiles(context, 'test-token');

    expect(result.isOk()).toBe(true);
    if (result.isOk()) {
      expect(result.value.files).toHaveLength(101);
    }
    expect(requestedPages).toEqual([1, 2, 3]);
  });

  it('should stop paginating after 100 full pages (safety limit)', async () => {
    mockExecAsync.mockRejectedValue(new Error('Command not found'));

    mockListFiles.mockImplementation(() =>
      Promise.resolve({
        data: Array.from({ length: 100 }, (_, i) => ({
          filename: `file${i}.ts`,
          additions: 10,
          deletions: 5,
          status: 'modified' as const,
        })),
      }),
    );

    const result = await getDiffFiles(context, 'test-token');

    expect(result.isOk()).toBe(true);
    expect(mockListFiles).toHaveBeenCalledTimes(100);
    if (result.isOk()) {
      expect(result.value.files).toHaveLength(10000);
    }
  });
});
