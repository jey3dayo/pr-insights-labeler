import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import {
  parseBoolean,
  parseCommentMode,
  parseExcludePatterns,
  parseSizeThresholds,
} from '../src/parsers/action-input-parsers';

vi.mock('@actions/core');

describe('InputMapper', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('parseBoolean', () => {
    it('should parse true values', () => {
      expect(parseBoolean('true')).toBe(true);
      expect(parseBoolean('TRUE')).toBe(true);
      expect(parseBoolean('True')).toBe(true);
      expect(parseBoolean('1')).toBe(true);
      expect(parseBoolean('yes')).toBe(true);
      expect(parseBoolean('YES')).toBe(true);
      expect(parseBoolean('on')).toBe(true);
      expect(parseBoolean('ON')).toBe(true);
      expect(parseBoolean(' true ')).toBe(true);
    });

    it('should parse false values', () => {
      expect(parseBoolean('false')).toBe(false);
      expect(parseBoolean('FALSE')).toBe(false);
      expect(parseBoolean('0')).toBe(false);
      expect(parseBoolean('no')).toBe(false);
      expect(parseBoolean('off')).toBe(false);
      expect(parseBoolean('anything')).toBe(false);
      expect(parseBoolean('')).toBe(false);
    });
  });

  describe('parseCommentMode', () => {
    it('should parse valid comment modes', () => {
      expect(parseCommentMode('auto')).toBe('auto');
      expect(parseCommentMode('always')).toBe('always');
      expect(parseCommentMode('never')).toBe('never');
      expect(parseCommentMode('AUTO')).toBe('auto');
      expect(parseCommentMode(' always ')).toBe('always');
    });

    it('should default to auto for invalid values', () => {
      expect(parseCommentMode('invalid')).toBe('auto');
      expect(parseCommentMode('')).toBe('auto');
      expect(parseCommentMode('sometimes')).toBe('auto');
    });
  });

  describe('parseExcludePatterns', () => {
    it('should parse comma-separated patterns', () => {
      const result = parseExcludePatterns('*.test.ts,*.spec.ts,*.md');
      expect(result).toEqual(['*.test.ts', '*.spec.ts', '*.md']);
    });

    it('should parse newline-separated patterns', () => {
      const result = parseExcludePatterns('*.test.ts\n*.spec.ts\n*.md');
      expect(result).toEqual(['*.test.ts', '*.spec.ts', '*.md']);
    });

    it('should parse mixed separators', () => {
      const result = parseExcludePatterns('*.test.ts,*.spec.ts\n*.md,*.txt');
      expect(result).toEqual(['*.test.ts', '*.spec.ts', '*.md', '*.txt']);
    });

    it('should trim whitespace', () => {
      const result = parseExcludePatterns('  *.test.ts  ,  *.spec.ts  ');
      expect(result).toEqual(['*.test.ts', '*.spec.ts']);
    });

    it('should filter empty patterns', () => {
      const result = parseExcludePatterns('*.test.ts,,\n\n,*.spec.ts');
      expect(result).toEqual(['*.test.ts', '*.spec.ts']);
    });

    it('should return empty array for empty input', () => {
      expect(parseExcludePatterns('')).toEqual([]);
      expect(parseExcludePatterns('  ')).toEqual([]);
    });
  });

  describe('parseSizeThresholds', () => {
    it('should parse valid JSON thresholds', () => {
      const json = JSON.stringify({ small: 200, medium: 500, large: 1000, xlarge: 3000 });
      const result = parseSizeThresholds(json);
      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value).toEqual({ small: 200, medium: 500, large: 1000, xlarge: 3000 });
      }
    });

    it('should return error for invalid JSON', () => {
      const result = parseSizeThresholds('invalid json');
      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error.type).toBe('ParseError');
      }
    });

    it('should return error when required thresholds are missing', () => {
      const json = JSON.stringify({ small: 100, medium: 500 });
      const result = parseSizeThresholds(json);
      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error.message).toContain('Missing or invalid required size thresholds');
      }
    });

    it('should return error for non-monotonic thresholds', () => {
      const json = JSON.stringify({ small: 500, medium: 200, large: 1000, xlarge: 2000 });
      const result = parseSizeThresholds(json);
      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error.message).toContain('must be less than');
      }
    });
  });

  it('ignores comment lines and deduplicates exclude patterns', () => {
    expect(parseExcludePatterns('src/**, docs/**\n # ignored\nsrc/**')).toEqual(['src/**', 'docs/**']);
  });
  it.each(['null', '{"small":100,"medium":100,"large":500,"xlarge":1000}'])('rejects invalid thresholds %s', json => {
    expect(parseSizeThresholds(json).isErr()).toBe(true);
  });
});
