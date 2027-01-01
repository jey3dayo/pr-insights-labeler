import { createReadStream, promises as fs } from 'node:fs';

import * as github from '@actions/github';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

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

vi.mock('node:child_process');

vi.mock('node:util', () => ({
  promisify: () => mockExecAsync,
}));

vi.mock('@actions/github');
vi.mock('@actions/core');

import { getFileLineCount, getFileSize, isBinaryFile } from '../src/file-metrics';

const streamOfChunks = (chunks: (string | Buffer)[]) =>
  ({
    [Symbol.asyncIterator]: async function* () {
      for (const chunk of chunks) {
        yield Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      }
    },
  }) as any;

const mockScanContent = (content: string | Buffer) => {
  vi.mocked(createReadStream).mockImplementation((() => streamOfChunks([content])) as any);
};

describe('FileMetrics', () => {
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

  describe('getFileSize', () => {
    it('should get file size using fs.stat (preferred)', async () => {
      vi.mocked(fs.stat).mockResolvedValue(createMockStats(1024));

      const result = await getFileSize('src/test.ts', 'token', {
        owner: 'owner',
        repo: 'repo',
      });

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value).toBe(1024);
      }
      expect(fs.stat).toHaveBeenCalledWith('src/test.ts');
    });

    it('uses git size when the local path is a directory', async () => {
      vi.mocked(fs.stat).mockResolvedValue({ ...createMockStats(4096), isFile: () => false, isDirectory: () => true });
      mockExecAsync.mockResolvedValue({ stdout: '100644 blob abc123    2048\tsrc/test.ts', stderr: '' });
      expect((await getFileSize('src/test.ts', 'token', { owner: 'owner', repo: 'repo' }))._unsafeUnwrap()).toBe(2048);
    });
    it('should fallback to git ls-tree when fs.stat fails', async () => {
      vi.mocked(fs.stat).mockRejectedValue(new Error('File not found'));
      mockExecAsync.mockResolvedValue({
        stdout: '100644 blob abc123    2048\tsrc/test.ts',
        stderr: '',
      });

      const result = await getFileSize('src/test.ts', 'token', {
        owner: 'owner',
        repo: 'repo',
      });

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value).toBe(2048);
      }
    });

    it('should resolve local probes against workspaceRoot when provided', async () => {
      vi.mocked(fs.stat).mockResolvedValue(createMockStats(4096));

      const result = await getFileSize('src/test.ts', 'token', {
        owner: 'owner',
        repo: 'repo',
        workspaceRoot: '/workspace',
      });

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value).toBe(4096);
      }
      expect(fs.stat).toHaveBeenCalledWith('/workspace/src/test.ts');
    });

    it('should fallback to GitHub API when both fs and git fail', async () => {
      vi.mocked(fs.stat).mockRejectedValue(new Error('File not found'));
      mockExecAsync.mockRejectedValue(new Error('Not a git repo'));
      mockOctokit.rest.repos.getContent.mockResolvedValue({
        data: {
          type: 'file',
          size: 3072,
        },
      });

      const result = await getFileSize('src/test.ts', 'token', {
        owner: 'owner',
        repo: 'repo',
      });

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value).toBe(3072);
      }
    });

    it('should return FileAnalysisError when all methods fail', async () => {
      vi.mocked(fs.stat).mockRejectedValue(new Error('File not found'));
      mockExecAsync.mockRejectedValue(new Error('Not a git repo'));
      mockOctokit.rest.repos.getContent.mockRejectedValue(new Error('API error'));

      const result = await getFileSize('src/test.ts', 'token', {
        owner: 'owner',
        repo: 'repo',
      });

      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error.type).toBe('FileAnalysisError');
        expect(result.error.file).toBe('src/test.ts');
      }
    });
  });

  describe('getFileLineCount', () => {
    it('should count newline characters in a single scan (wc semantics)', async () => {
      mockScanContent('x\n'.repeat(150));

      const result = await getFileLineCount('src/test.ts');

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.lines).toBe(150);
        expect(result.value.isCapped).toBe(false);
      }
      expect(createReadStream).toHaveBeenCalledWith('src/test.ts');
    });

    it('should resolve the scan target against workspaceRoot when provided', async () => {
      mockScanContent('x\n'.repeat(42));

      const result = await getFileLineCount('src/test.ts', undefined, '/workspace');

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.lines).toBe(42);
      }
      expect(createReadStream).toHaveBeenCalledWith('/workspace/src/test.ts');
    });

    it('should not count a final line without a trailing newline', async () => {
      vi.mocked(createReadStream).mockImplementation((() => streamOfChunks(['line1\nli', 'ne2'])) as any);

      const result = await getFileLineCount('src/test.ts');

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.lines).toBe(1);
        expect(result.value.isCapped).toBe(false);
      }
    });

    it('should cap only when the count exceeds maxLines', async () => {
      mockScanContent('x\n'.repeat(100));

      const atLimit = await getFileLineCount('src/test.ts', 100);
      expect(atLimit.isOk()).toBe(true);
      if (atLimit.isOk()) {
        expect(atLimit.value.lines).toBe(100);
        expect(atLimit.value.isCapped).toBe(false);
      }

      mockScanContent('x\n'.repeat(101));

      const overLimit = await getFileLineCount('src/test.ts', 100);
      expect(overLimit.isOk()).toBe(true);
      if (overLimit.isOk()) {
        expect(overLimit.value.lines).toBe(100);
        expect(overLimit.value.isCapped).toBe(true);
      }
    });

    it('should handle large files with streaming (early termination)', async () => {
      mockScanContent('x\n'.repeat(100000));

      const result = await getFileLineCount('src/large.ts', 50000);

      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.lines).toBe(50000);
        expect(result.value.isCapped).toBe(true);
      }
    });

    it('should handle streaming errors gracefully', async () => {
      vi.mocked(createReadStream).mockImplementation(() => {
        throw new Error('Permission denied');
      });

      const result = await getFileLineCount('src/test.ts');

      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error.type).toBe('FileAnalysisError');
        expect(result.error.file).toBe('src/test.ts');
        expect(result.error.message).toContain('Failed to count lines');
      }
    });
  });

  describe('isBinaryFile', () => {
    it.each([
      [3, false],
      [4, true],
    ])('classifies %i non-printable bytes out of ten', async (count, expected) => {
      mockScanContent(Buffer.concat([Buffer.alloc(count, 1), Buffer.alloc(10 - count, 65)]));
      expect(await isBinaryFile('sample.xyz')).toBe(expected);
    });
    it('should identify binary files by extension', async () => {
      expect(await isBinaryFile('image.jpg')).toBe(true);
      expect(await isBinaryFile('app.exe')).toBe(true);
      expect(await isBinaryFile('data.bin')).toBe(true);
      expect(await isBinaryFile('archive.zip')).toBe(true);
      expect(await isBinaryFile('font.woff')).toBe(true);
      expect(await isBinaryFile('video.mp4')).toBe(true);
    });

    it('should identify text files by extension', async () => {
      mockScanContent('plain text content\n');

      expect(await isBinaryFile('index.ts')).toBe(false);
      expect(await isBinaryFile('README.md')).toBe(false);
      expect(await isBinaryFile('config.json')).toBe(false);
      expect(await isBinaryFile('style.css')).toBe(false);
      expect(await isBinaryFile('script.py')).toBe(false);
    });

    it('should use content detection for unknown extensions', async () => {
      mockScanContent(Buffer.from([0x00, 0x01, 0x02, 0xff]));
      expect(await isBinaryFile('unknown.xyz')).toBe(true);

      mockScanContent('This is text content');
      expect(await isBinaryFile('unknown.xyz')).toBe(false);
    });

    it('should handle files without extensions', async () => {
      mockScanContent('#!/bin/bash\necho "hello"');
      expect(await isBinaryFile('Makefile')).toBe(false);

      mockScanContent(Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01, 0x01, 0x00, 0x00, 0x00]));
      expect(await isBinaryFile('binary')).toBe(true);
    });

    it('should handle read errors gracefully', async () => {
      vi.mocked(createReadStream).mockImplementation(() => {
        throw new Error('File not found');
      });
      expect(await isBinaryFile('unknown.xyz')).toBe(false);
    });
  });
});
