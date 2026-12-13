import type { LabelerConfig } from '../types/config.js';
import { DEFAULT_CATEGORIES } from './categories.js';

export const DEFAULT_LABELER_CONFIG: LabelerConfig = {
  size: {
    enabled: true,
    thresholds: {
      small: 200,
      medium: 500,
      large: 1000,
      xlarge: 3000,
    },
  },
  categoryLabeling: {
    enabled: true,
  },
  categories: DEFAULT_CATEGORIES,
  risk: {
    enabled: true,
    high_if_no_tests_for_core: true,
    core_paths: ['src/**'],
    config_files: ['.github/workflows/**', 'package.json', 'tsconfig.json'],
    use_ci_status: true,
  },
  exclude: {
    additional: [],
  },
  labels: {
    create_missing: true,
    namespace_policies: {
      'size/*': 'replace',
      'category/*': 'additive',
      'risk/*': 'replace',
    },
  },
  runtime: {
    fail_on_error: false,
    dry_run: false,
  },
};
