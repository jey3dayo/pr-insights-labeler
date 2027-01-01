import { beforeEach, describe, expect, it } from 'vite-plus/test';

import type { FileAnalysisError, GitHubAPIError } from '../src/errors';
import {
  createCacheError,
  createFileSystemError,
  createGitHubAPIError,
  isError,
  isErrorWithMessage,
  isErrorWithTypeAndMessage,
  isObject,
  isString,
} from '../src/errors';
import { initializeI18n, resetI18n } from '../src/i18n.js';

describe('Error Factory Functions', () => {
  beforeEach(() => {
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
  });

  describe('createGitHubAPIError', () => {
    it('should create GitHubAPIError with status', () => {
      const error = createGitHubAPIError('API rate limit exceeded', 403);

      expect(error.type).toBe('GitHubAPIError');
      expect(error.status).toBe(403);
      expect(error.message).toBe('GitHub API error: API rate limit exceeded');
    });

    it('should create GitHubAPIError without status', () => {
      const error = createGitHubAPIError('Network error');

      expect(error.type).toBe('GitHubAPIError');
      expect(error.status).toBeUndefined();
      expect(error.message).toBe('GitHub API error: Network error');
    });
  });

  describe('createCacheError', () => {
    it('should create CacheError with key and details', () => {
      const error = createCacheError('file:123:size', 'Cache miss');

      expect(error.type).toBe('CacheError');
      expect(error.key).toBe('file:123:size');
      expect(error.message).toBe('Cache error: Cache miss');
    });
  });

  describe('createFileSystemError', () => {
    it('should create FileSystemError with path and operation', () => {
      const error = createFileSystemError('/src/missing.ts', 'notFound');

      expect(error.type).toBe('FileSystemError');
      expect(error.path).toBe('/src/missing.ts');
      expect(error.message).toBe('File not found: /src/missing.ts');
    });

    it('should create FileSystemError with custom message', () => {
      const error = createFileSystemError('/src/file.ts', undefined, 'Permission denied');

      expect(error.type).toBe('FileSystemError');
      expect(error.path).toBe('/src/file.ts');
      expect(error.message).toBe('Permission denied');
    });
  });
});

describe('Type Guards', () => {
  describe('isObject', () => {
    it('should return true for objects', () => {
      expect(isObject({})).toBe(true);
      expect(isObject({ key: 'value' })).toBe(true);
      expect(isObject([])).toBe(false);
      expect(isObject(new Date())).toBe(true);
    });

    it('should return false for null', () => {
      expect(isObject(null)).toBe(false);
    });

    it('should return false for primitives', () => {
      expect(isObject(undefined)).toBe(false);
      expect(isObject('string')).toBe(false);
      expect(isObject(123)).toBe(false);
      expect(isObject(true)).toBe(false);
    });
  });

  describe('isError', () => {
    it('should return true for Error instances', () => {
      expect(isError(new Error('test'))).toBe(true);
      expect(isError(new TypeError('test'))).toBe(true);
      expect(isError(new RangeError('test'))).toBe(true);
    });
  });

  describe('isErrorWithMessage', () => {
    it('should return true for objects with string message property', () => {
      expect(isErrorWithMessage({ message: 'error' })).toBe(true);
      expect(isErrorWithMessage({ message: 'error', other: 123 })).toBe(true);
      expect(isErrorWithMessage(new Error('test'))).toBe(true);
    });

    it('should return false for objects without message property', () => {
      expect(isErrorWithMessage({})).toBe(false);
      expect(isErrorWithMessage({ msg: 'error' })).toBe(false);
    });

    it('should return false for objects with non-string message', () => {
      expect(isErrorWithMessage({ message: 123 })).toBe(false);
      expect(isErrorWithMessage({ message: null })).toBe(false);
      expect(isErrorWithMessage({ message: undefined })).toBe(false);
    });

    it('should return false for non-objects', () => {
      expect(isErrorWithMessage(null)).toBe(false);
      expect(isErrorWithMessage(undefined)).toBe(false);
      expect(isErrorWithMessage('error')).toBe(false);
      expect(isErrorWithMessage(123)).toBe(false);
    });
  });

  describe('isString', () => {
    it('should return true for strings', () => {
      expect(isString('')).toBe(true);
      expect(isString('hello')).toBe(true);
      expect(isString('123')).toBe(true);
    });
  });

  describe('isErrorWithTypeAndMessage', () => {
    it('should return true for objects with type and message properties', () => {
      expect(isErrorWithTypeAndMessage({ type: 'Error', message: 'error' })).toBe(true);
      expect(isErrorWithTypeAndMessage({ type: 'CustomError', message: 'error', other: 123 })).toBe(true);
    });

    it('should return false for objects missing type property', () => {
      expect(isErrorWithTypeAndMessage({ message: 'error' })).toBe(false);
    });

    it('should return false for objects missing message property', () => {
      expect(isErrorWithTypeAndMessage({ type: 'Error' })).toBe(false);
    });

    it('should return false for objects with non-string type', () => {
      expect(isErrorWithTypeAndMessage({ type: 123, message: 'error' })).toBe(false);
      expect(isErrorWithTypeAndMessage({ type: null, message: 'error' })).toBe(false);
    });

    it('should return false for objects with non-string message', () => {
      expect(isErrorWithTypeAndMessage({ type: 'Error', message: 123 })).toBe(false);
      expect(isErrorWithTypeAndMessage({ type: 'Error', message: null })).toBe(false);
    });

    it('should return false for non-objects', () => {
      expect(isErrorWithTypeAndMessage(null)).toBe(false);
      expect(isErrorWithTypeAndMessage(undefined)).toBe(false);
      expect(isErrorWithTypeAndMessage('error')).toBe(false);
      expect(isErrorWithTypeAndMessage(123)).toBe(false);
    });

    it('should work with AppError types', () => {
      const fileError: FileAnalysisError = {
        type: 'FileAnalysisError',
        file: 'test.ts',
        message: 'Analysis failed',
      };
      expect(isErrorWithTypeAndMessage(fileError)).toBe(true);

      const gitHubError: GitHubAPIError = {
        type: 'GitHubAPIError',
        message: 'API error',
      };
      expect(isErrorWithTypeAndMessage(gitHubError)).toBe(true);
    });
  });
});
