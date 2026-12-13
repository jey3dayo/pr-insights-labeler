import type { FileMetrics, PRMetrics } from '../../src/labeler-types.js';

export const smallTsFile: FileMetrics = {
  path: 'src/utils/helper.ts',
  size: 3000,
  lines: 80,
  additions: 50,
  deletions: 10,
};

export const mediumTestFile: FileMetrics = {
  path: '__tests__/feature.test.ts',
  size: 5000,
  lines: 150,
  additions: 100,
  deletions: 20,
};

export const largeDocFile: FileMetrics = {
  path: 'docs/architecture.md',
  size: 10000,
  lines: 300,
  additions: 200,
  deletions: 50,
};

export const configFile: FileMetrics = {
  path: '.github/workflows/ci.yml',
  size: 1500,
  lines: 50,
  additions: 20,
  deletions: 5,
};

export const smallPRMetrics: PRMetrics = {
  totalAdditions: 150,
  excludedAdditions: 0,
  files: [smallTsFile, mediumTestFile],
};

export const mediumPRMetrics: PRMetrics = {
  totalAdditions: 350,
  excludedAdditions: 0,
  files: [smallTsFile, mediumTestFile, largeDocFile],
};

export const largePRMetrics: PRMetrics = {
  totalAdditions: 750,
  excludedAdditions: 0,
  files: [smallTsFile, mediumTestFile, largeDocFile, { ...largeDocFile, path: 'docs/api.md', additions: 400 }],
};

export const xlargePRMetrics: PRMetrics = {
  totalAdditions: 2000,
  excludedAdditions: 0,
  files: [
    smallTsFile,
    mediumTestFile,
    largeDocFile,
    { ...largeDocFile, path: 'docs/api.md', additions: 800 },
    { ...largeDocFile, path: 'docs/guide.md', additions: 750 },
  ],
};

export const xxlargePRMetrics: PRMetrics = {
  totalAdditions: 5000,
  excludedAdditions: 0,
  files: [
    smallTsFile,
    mediumTestFile,
    largeDocFile,
    { ...largeDocFile, path: 'docs/api.md', additions: 1500 },
    { ...largeDocFile, path: 'docs/guide.md', additions: 1500 },
    { ...largeDocFile, path: 'docs/tutorial.md', additions: 1500 },
  ],
};

export const defaultPRMetrics: PRMetrics = mediumPRMetrics;

export const createMockFileMetrics = (overrides?: Partial<FileMetrics>): FileMetrics => ({
  ...smallTsFile,
  ...overrides,
});

export const createMockPRMetrics = (overrides?: Partial<PRMetrics>): PRMetrics => ({
  ...defaultPRMetrics,
  ...overrides,
});

export const createPRBySize = (size: 'small' | 'medium' | 'large' | 'xlarge' | 'xxlarge'): PRMetrics => {
  switch (size) {
    case 'small':
      return smallPRMetrics;
    case 'medium':
      return mediumPRMetrics;
    case 'large':
      return largePRMetrics;
    case 'xlarge':
      return xlargePRMetrics;
    case 'xxlarge':
      return xxlargePRMetrics;
  }
};
