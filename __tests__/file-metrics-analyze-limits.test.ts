import { promises as fs } from 'node:fs';

import * as github from '@actions/github';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { mockExecAsync } = vi.hoisted(() => {
  return {
    mockExecAsync: vi.fn(),
  };
});

vi.mock('node:fs', () => ({
  promises: {
    stat: vi.fn(),
    readFile: vi.fn(),
    access: vi.fn(),
  },
  createReadStream: vi.fn(),
}));

vi.mock('node:readline', () => ({
  createInterface: vi.fn(),
}));

vi.mock('node:child_process');

vi.mock('node:util', () => ({
  promisify: () => mockExecAsync,
}));

vi.mock('@actions/github');
vi.mock('@actions/core');

import type { DiffFile } from '../src/diff-strategy';
import { analyzeFiles } from '../src/file-metrics';

describe('FileMetrics (analyzeFiles limits)', () => {
  let mockOctokit: any;

  const createMockStats = (size: number): any => ({
    size,
    isFile: () => true,
    isDirectory: () => false,
    isBlockDevice: () => false,
    isCharacterDevice: () => false,
    isSymbolicLink: () => false,
    isFIFO: () => false,
    isSocket: () => false,
    mode: 0o644,
    nlink: 1,
    uid: 1000,
    gid: 1000,
    rdev: 0,
    blksize: 4096,
    ino: 123456,
    blocks: Math.ceil(size / 512),
    atime: new Date(),
    mtime: new Date(),
    ctime: new Date(),
    birthtime: new Date(),
    atimeMs: Date.now(),
    mtimeMs: Date.now(),
    ctimeMs: Date.now(),
    birthtimeMs: Date.now(),
    dev: 123,
  });

  beforeEach(() => {
    vi.clearAllMocks();

    mockOctokit = {
      rest: {
        repos: {
          getContent: vi.fn(),
        },
      },
    };
    vi.mocked(github.getOctokit).mockReturnValue(mockOctokit);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('analyzeFiles', () => {
    const config = {
      fileSizeLimit: 1000000,
      fileSizeLimitEnabled: true,
      fileLineLimit: 1000,
      fileLineLimitEnabled: true,
      prAdditionsLimitEnabled: true,
      fileCountLimitEnabled: true,
      maxAddedLines: 5000,
      maxFileCount: 100,
      excludePatterns: ['*.lock', 'node_modules/**'],
    };

    const context = {
      owner: 'owner',
      repo: 'repo',
    };

    it('should skip file size violations when disabled', async () => {
      const files: DiffFile[] = [{ filename: 'src/huge.ts', additions: 10, deletions: 0, status: 'modified' }];

      vi.mocked(fs.stat).mockResolvedValue(createMockStats(5_000_000));

      mockExecAsync.mockResolvedValue({
        stdout: '     100 src/huge.ts',
        stderr: '',
      });

      const disabledConfig = {
        ...config,
        fileSizeLimit: 100000,
        fileSizeLimitEnabled: false,
      };

      const result = await analyzeFiles(files, disabledConfig, 'token', context);

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.violations.largeFiles).toHaveLength(0);
      }
    });

    it('should skip additions violations when disabled', async () => {
      const files: DiffFile[] = [
        { filename: 'src/changes.ts', additions: 1200, deletions: 10, status: 'modified' },
        { filename: 'src/more.ts', additions: 900, deletions: 5, status: 'modified' },
      ];

      vi.mocked(fs.stat).mockResolvedValue(createMockStats(10_000));
      mockExecAsync.mockImplementation((command: string, args?: readonly string[]) => {
        if (command === 'wc' && args?.[0] === '-l') {
          return Promise.resolve({
            stdout: `     50 ${args[1]}`,
            stderr: '',
          });
        }
        return Promise.reject(new Error('Unknown command'));
      });

      const disabledConfig = {
        ...config,
        maxAddedLines: 1000,
        prAdditionsLimitEnabled: false,
      };

      const result = await analyzeFiles(files, disabledConfig, 'token', context);

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.violations.exceedsAdditions).toBe(false);
      }
    });

    it('should skip line count violations when disabled', async () => {
      const files: DiffFile[] = [{ filename: 'src/long.ts', additions: 10, deletions: 0, status: 'modified' }];

      vi.mocked(fs.stat).mockResolvedValue(createMockStats(1000));

      mockExecAsync.mockImplementation((command: string, args?: readonly string[]) => {
        if (command === 'wc' && args?.[0] === '-l') {
          return Promise.resolve({
            stdout: '     2000 src/long.ts',
            stderr: '',
          });
        }
        return Promise.reject(new Error('Unknown command'));
      });

      const disabledConfig = {
        ...config,
        fileLineLimit: 500,
        fileLineLimitEnabled: false,
      };

      const result = await analyzeFiles(files, disabledConfig, 'token', context);

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.violations.exceedsFileLines).toHaveLength(0);
      }
    });

    it('should handle analysis errors gracefully', async () => {
      const files: DiffFile[] = [
        { filename: 'src/error.ts', additions: 100, deletions: 20, status: 'modified' },
        { filename: 'src/ok.ts', additions: 50, deletions: 10, status: 'modified' },
      ];

      vi.mocked(fs.stat).mockImplementation(path => {
        if (path === 'src/error.ts') {
          return Promise.reject(new Error('Permission denied'));
        }
        return Promise.resolve(createMockStats(1000));
      });

      mockExecAsync.mockImplementation((command: string, args?: readonly string[]) => {
        if (command === 'wc' && args?.[0] === '-l') {
          if (args[1] === 'src/error.ts') {
            return Promise.reject(new Error('File not found'));
          }
          return Promise.resolve({
            stdout: '     100 file',
            stderr: '',
          });
        }
        return Promise.reject(new Error('Unknown command'));
      });

      const result = await analyzeFiles(files, config, 'token', context);

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.metrics.filesAnalyzed).toHaveLength(1);
        expect(result.value.metrics.filesWithErrors).toHaveLength(1);
        expect(result.value.metrics.filesWithErrors).toContain('src/error.ts');
        expect(result.value.metrics.excludedAdditions).toBe(100);
        expect(result.value.metrics.totalAdditions).toBe(50);
      }
    });

    it('should handle empty file list', async () => {
      const result = await analyzeFiles([], config, 'token', context);

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.metrics.totalFiles).toBe(0);
        expect(result.value.metrics.filesAnalyzed).toHaveLength(0);
        expect(result.value.violations.largeFiles).toHaveLength(0);
        expect(result.value.violations.exceedsAdditions).toBe(false);
      }
    });

    it('should enforce max file count limit', async () => {
      const manyFiles: DiffFile[] = Array.from({ length: 150 }, (_, i) => ({
        filename: `src/file${i}.ts`,
        additions: 10,
        deletions: 5,
        status: 'modified' as const,
      }));

      vi.mocked(fs.stat).mockResolvedValue(createMockStats(1000));

      mockExecAsync.mockResolvedValue({
        stdout: '     100 file',
        stderr: '',
      });

      const result = await analyzeFiles(manyFiles, config, 'token', context);

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.violations.exceedsFileCount).toBe(true);
        expect(result.value.metrics.filesAnalyzed.length).toBeLessThanOrEqual(100);
        expect(result.value.metrics.filesSkippedByLimit).toHaveLength(50);
        expect(result.value.metrics.filesSkippedByLimit).toContain('src/file149.ts');
        expect(result.value.metrics.totalAdditions).toBe(1500);
      }
    });

    it('should route excluded files in the truncated tail to excludedAdditions, not totalAdditions', async () => {
      const manyFiles: DiffFile[] = Array.from({ length: 150 }, (_, i) => ({
        filename: i === 149 ? 'pnpm-lock.lock' : `src/file${i}.ts`,
        additions: 10,
        deletions: 5,
        status: 'modified' as const,
      }));

      vi.mocked(fs.stat).mockResolvedValue(createMockStats(1000));

      mockExecAsync.mockResolvedValue({
        stdout: '     100 file',
        stderr: '',
      });

      const result = await analyzeFiles(manyFiles, config, 'token', context);

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.metrics.totalAdditions).toBe(1490);
        expect(result.value.metrics.excludedAdditions).toBe(10);
        expect(result.value.metrics.filesExcluded).toContain('pnpm-lock.lock');
        expect(result.value.metrics.filesSkippedByLimit).not.toContain('pnpm-lock.lock');
        expect(result.value.metrics.filesSkippedByLimit).toHaveLength(49);
      }
    });

    it('should leave filesSkippedByLimit empty when file count is within the limit', async () => {
      const files: DiffFile[] = [
        { filename: 'src/a.ts', additions: 10, deletions: 0, status: 'modified' },
        { filename: 'src/b.ts', additions: 20, deletions: 0, status: 'modified' },
      ];

      vi.mocked(fs.stat).mockResolvedValue(createMockStats(1000));

      mockExecAsync.mockResolvedValue({
        stdout: '     10 file',
        stderr: '',
      });

      const result = await analyzeFiles(files, config, 'token', context);

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.metrics.filesSkippedByLimit).toHaveLength(0);
        expect(result.value.metrics.totalAdditions).toBe(30);
      }
    });

    it('should skip file count violations when disabled', async () => {
      const manyFiles: DiffFile[] = Array.from({ length: 120 }, (_, i) => ({
        filename: `src/file${i}.ts`,
        additions: 5,
        deletions: 1,
        status: 'modified' as const,
      }));

      vi.mocked(fs.stat).mockResolvedValue(createMockStats(1000));

      mockExecAsync.mockResolvedValue({
        stdout: '     10 file',
        stderr: '',
      });

      const result = await analyzeFiles(manyFiles, { ...config, fileCountLimitEnabled: false }, 'token', context);

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.violations.exceedsFileCount).toBe(false);
        expect(result.value.metrics.filesAnalyzed.length).toBe(120);
      }
    });
  });
});
