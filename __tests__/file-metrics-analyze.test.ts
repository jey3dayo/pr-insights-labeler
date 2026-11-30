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

describe('FileMetrics (analyzeFiles)', () => {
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

    it('should analyze files and calculate metrics', async () => {
      const files: DiffFile[] = [
        { filename: 'src/index.ts', additions: 100, deletions: 20, status: 'modified' },
        { filename: 'src/utils.ts', additions: 50, deletions: 10, status: 'modified' },
        { filename: 'src/new.ts', additions: 200, deletions: 0, status: 'added' },
      ];

      vi.mocked(fs.stat).mockImplementation(path => {
        const sizes: Record<string, number> = {
          'src/index.ts': 5000,
          'src/utils.ts': 3000,
          'src/new.ts': 8000,
        };
        return Promise.resolve(createMockStats(sizes[path as string] || 1000));
      });

      mockExecAsync.mockImplementation((command: string, args?: readonly string[]) => {
        if (command === 'wc' && args?.[0] === '-l') {
          const lines: Record<string, string> = {
            'src/index.ts': '     200 src/index.ts',
            'src/utils.ts': '     150 src/utils.ts',
            'src/new.ts': '     300 src/new.ts',
          };
          const file = args[1] || '';
          return Promise.resolve({
            stdout: lines[file] || '     100 unknown',
            stderr: '',
          });
        }
        return Promise.reject(new Error('Unknown command'));
      });

      const result = await analyzeFiles(files, config, 'token', context);

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.metrics.totalFiles).toBe(3);
        expect(result.value.metrics.totalAdditions).toBe(350);
        expect(result.value.metrics.filesAnalyzed).toHaveLength(3);
        expect(result.value.metrics.filesExcluded).toHaveLength(0);
        expect(result.value.metrics.filesSkippedBinary).toHaveLength(0);
      }
    });

    it('should exclude files matching patterns', async () => {
      const files: DiffFile[] = [
        { filename: 'src/index.ts', additions: 100, deletions: 20, status: 'modified' },
        { filename: 'package-lock.json', additions: 500, deletions: 100, status: 'modified' },
        { filename: 'node_modules/lib/index.js', additions: 200, deletions: 0, status: 'added' },
      ];

      vi.mocked(fs.stat).mockResolvedValue(createMockStats(1000));

      mockExecAsync.mockResolvedValue({
        stdout: '     100 file',
        stderr: '',
      });

      const result = await analyzeFiles(files, config, 'token', context);

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.metrics.totalFiles).toBe(3);
        expect(result.value.metrics.filesAnalyzed).toHaveLength(1);
        expect(result.value.metrics.filesExcluded).toHaveLength(2);
        expect(result.value.metrics.filesExcluded).toContain('package-lock.json');
        expect(result.value.metrics.filesExcluded).toContain('node_modules/lib/index.js');
      }
    });

    it('should not apply default exclude patterns when useDefaultExcludes is false', async () => {
      const files: DiffFile[] = [
        { filename: 'src/index.ts', additions: 100, deletions: 20, status: 'modified' },
        { filename: 'package-lock.json', additions: 500, deletions: 100, status: 'modified' },
      ];

      vi.mocked(fs.stat).mockResolvedValue(createMockStats(1000));

      mockExecAsync.mockResolvedValue({
        stdout: '     100 file',
        stderr: '',
      });

      const result = await analyzeFiles(
        files,
        { ...config, excludePatterns: [], useDefaultExcludes: false },
        'token',
        context,
      );

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.metrics.filesExcluded).toHaveLength(0);
        expect(result.value.metrics.filesAnalyzed).toHaveLength(2);
      }
    });

    it('should exclude fixed-name housekeeping files (CHANGELOG.md) by default but include them when useDefaultExcludes is false', async () => {
      const files: DiffFile[] = [
        { filename: 'src/index.ts', additions: 100, deletions: 20, status: 'modified' },
        { filename: 'CHANGELOG.md', additions: 500, deletions: 100, status: 'modified' },
      ];

      vi.mocked(fs.stat).mockResolvedValue(createMockStats(1000));

      mockExecAsync.mockResolvedValue({
        stdout: '     100 file',
        stderr: '',
      });

      const excludedResult = await analyzeFiles(files, { ...config, excludePatterns: [] }, 'token', context);

      expect(excludedResult.isOk()).toBe(true);
      if (excludedResult.isOk()) {
        expect(excludedResult.value.metrics.filesExcluded).toContain('CHANGELOG.md');
        expect(excludedResult.value.metrics.filesAnalyzed).toHaveLength(1);
      }

      const includedResult = await analyzeFiles(
        files,
        { ...config, excludePatterns: [], useDefaultExcludes: false },
        'token',
        context,
      );

      expect(includedResult.isOk()).toBe(true);
      if (includedResult.isOk()) {
        expect(includedResult.value.metrics.filesExcluded).not.toContain('CHANGELOG.md');
        expect(includedResult.value.metrics.filesAnalyzed).toHaveLength(2);
      }
    });

    it('should apply default exclude patterns when useDefaultExcludes is omitted', async () => {
      const files: DiffFile[] = [
        { filename: 'src/index.ts', additions: 100, deletions: 20, status: 'modified' },
        { filename: 'package-lock.json', additions: 500, deletions: 100, status: 'modified' },
      ];

      vi.mocked(fs.stat).mockResolvedValue(createMockStats(1000));

      mockExecAsync.mockResolvedValue({
        stdout: '     100 file',
        stderr: '',
      });

      const result = await analyzeFiles(files, { ...config, excludePatterns: [] }, 'token', context);

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.metrics.filesExcluded).toContain('package-lock.json');
        expect(result.value.metrics.filesAnalyzed).toHaveLength(1);
      }
    });

    it('should skip binary files', async () => {
      const files: DiffFile[] = [
        { filename: 'src/index.ts', additions: 100, deletions: 20, status: 'modified' },
        { filename: 'assets/logo.png', additions: 0, deletions: 0, status: 'added' },
        { filename: 'fonts/icon.woff', additions: 0, deletions: 0, status: 'added' },
      ];

      vi.mocked(fs.stat).mockResolvedValue(createMockStats(1000));

      mockExecAsync.mockResolvedValue({
        stdout: '     100 file',
        stderr: '',
      });

      const result = await analyzeFiles(files, config, 'token', context);

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.metrics.filesAnalyzed).toHaveLength(1);
        expect(result.value.metrics.filesSkippedBinary).toHaveLength(2);
        expect(result.value.metrics.filesSkippedBinary).toContain('assets/logo.png');
        expect(result.value.metrics.filesSkippedBinary).toContain('fonts/icon.woff');
      }
    });

    it('should detect violations', async () => {
      const files: DiffFile[] = [
        { filename: 'src/large.ts', additions: 1000, deletions: 0, status: 'added' },
        { filename: 'src/normal.ts', additions: 100, deletions: 20, status: 'modified' },
      ];

      vi.mocked(fs.stat).mockImplementation(path => {
        const sizes: Record<string, number> = {
          'src/large.ts': 2000000,
          'src/normal.ts': 5000,
        };
        return Promise.resolve(createMockStats(sizes[path as string] || 1000));
      });

      mockExecAsync.mockImplementation((command: string, args?: readonly string[]) => {
        if (command === 'wc' && args?.[0] === '-l') {
          if (args[1] === 'src/large.ts') {
            return Promise.resolve({
              stdout: '     2000 src/large.ts',
              stderr: '',
            });
          }
          return Promise.resolve({
            stdout: '     100 file',
            stderr: '',
          });
        }
        return Promise.reject(new Error('Unknown command'));
      });

      const smallConfig = {
        ...config,
        fileSizeLimit: 1000000,
        fileLineLimit: 1000,
        fileLineLimitEnabled: true,
        fileCountLimitEnabled: true,
        maxAddedLines: 500,
      };

      const result = await analyzeFiles(files, smallConfig, 'token', context);

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.violations.largeFiles).toHaveLength(1);
        expect(result.value.violations.largeFiles[0]?.file).toBe('src/large.ts');
        expect(result.value.violations.exceedsFileLines).toHaveLength(1);
        expect(result.value.violations.exceedsAdditions).toBe(true);
        expect(result.value.violations.exceedsFileCount).toBe(false);
      }
    });
  });
});
