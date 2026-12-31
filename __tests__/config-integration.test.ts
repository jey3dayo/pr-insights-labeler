import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';

import { buildCompleteConfig } from '../src/config-builder.js';
import { loadEnvironmentConfig } from '../src/environment-loader.js';
import { initializeI18n } from '../src/i18n.js';
import { createMockLabelerConfig, createMockParsedInputs, setupI18nEnvironment } from './__fixtures__/index.js';

describe('Configuration Integration', () => {
  let restoreEnv: () => void;

  beforeEach(() => {
    restoreEnv = setupI18nEnvironment();
  });

  afterEach(() => {
    restoreEnv();
  });

  describe('i18n Integration', () => {
    it('should initialize i18n with resolved language code', () => {
      process.env['LANGUAGE'] = 'ja';

      const parsedInputs = createMockParsedInputs({ language: undefined });
      const labelerConfig = createMockLabelerConfig({ language: undefined });
      const envConfig = loadEnvironmentConfig();

      const config = buildCompleteConfig(parsedInputs, labelerConfig, envConfig);

      const result = initializeI18n(config.language);

      expect(result.isOk()).toBe(true);
      expect(config.language).toBe('ja');
    });
  });
});
