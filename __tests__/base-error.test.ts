import { describe, expect, it } from 'vite-plus/test';

import { BaseError, type ErrorLevel } from '../src/errors/base-error.js';

class TestError extends BaseError {
  constructor(message: string, errorLevel: ErrorLevel = 'warning') {
    super(message, errorLevel);
  }
}

describe('BaseError', () => {
  describe('constructor', () => {
    it('should create BaseError with default warning level', () => {
      const error = new TestError('Test error');

      expect(error).toBeInstanceOf(Error);
      expect(error).toBeInstanceOf(BaseError);
      expect(error.message).toBe('Test error');
      expect(error.name).toBe('TestError');
      expect(error.errorLevel).toBe('warning');
    });

    it('should create BaseError with info level', () => {
      const error = new TestError('Info message', 'info');

      expect(error.errorLevel).toBe('info');
      expect(error.message).toBe('Info message');
    });
  });

  describe('Error instance behavior', () => {
    it('should have proper Error prototype chain', () => {
      const error = new TestError('Test');

      expect(error instanceof Error).toBe(true);
      expect(error instanceof BaseError).toBe(true);
      expect(error instanceof TestError).toBe(true);
    });

    it('should have stack trace', () => {
      const error = new TestError('Test error');

      expect(error.stack).toBeDefined();
      expect(error.stack).toContain('TestError');
      expect(error.stack).toContain('Test error');
    });
  });
});
