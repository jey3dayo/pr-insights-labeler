import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, test } from 'vite-plus/test';

import { loadDirectoryLabelerConfig } from '../../src/directory-labeler/config-loader.js';
import { decideLabelsForFiles } from '../../src/directory-labeler/decision-engine.js';
import { applyDirectoryLabels } from '../../src/directory-labeler/label-applicator.js';
import { DEFAULT_NAMESPACES } from '../../src/directory-labeler/types.js';
import { createMockOctokit, type MockOctokit } from './mock-octokit';

describe('Directory-Based Labeler: Integration Tests', () => {
  let tempDir: string;
  let configPath: string;
  let mockOctokit: MockOctokit;
  const context = {
    repo: { owner: 'test-owner', repo: 'test-repo' },
    issue: { number: 123 },
  };

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dir-labeler-integration-'));
    configPath = path.join(tempDir, 'directory-labeler.yml');

    mockOctokit = createMockOctokit();
  });

  afterEach(() => {
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  test('シナリオ3: 競合（相互排他）- exclusive名前空間で既存ラベルを削除', async () => {
    const config = `
version: 1
rules:
  - label: "size:M"
    include:
      - "**/*"
namespaces:
  exclusive:
    - "size"
  additive:
    - "meta"
`;
    fs.writeFileSync(configPath, config, 'utf-8');

    const configResult = loadDirectoryLabelerConfig(configPath);
    expect(configResult.isOk()).toBe(true);

    if (configResult.isOk()) {
      const files = ['src/large-file.ts'];
      const decisionsResult = decideLabelsForFiles(files, configResult.value);

      expect(decisionsResult.isOk()).toBe(true);
      if (decisionsResult.isOk()) {
        mockOctokit.rest.issues.listLabelsOnIssue.mockResolvedValue({
          data: [{ name: 'size:S' }],
        });
        mockOctokit.rest.issues.removeLabel.mockResolvedValue({ data: {} });
        mockOctokit.rest.issues.addLabels.mockResolvedValue({ data: [] });

        const applyResult = await applyDirectoryLabels(
          mockOctokit as never,
          context,
          decisionsResult.value,
          configResult.value.namespaces || DEFAULT_NAMESPACES,
        );

        expect(applyResult.isOk()).toBe(true);
        if (applyResult.isOk()) {
          expect(applyResult.value.removed).toContain('size:S');
          expect(applyResult.value.applied).toContain('size:M');
        }
      }
    }
  });

  test('シナリオ7: 既存ラベル重複（冪等性）', async () => {
    const config = `
version: 1
rules:
  - label: "area:components"
    include:
      - "src/components/**"
`;
    fs.writeFileSync(configPath, config, 'utf-8');

    const configResult = loadDirectoryLabelerConfig(configPath);
    expect(configResult.isOk()).toBe(true);

    if (configResult.isOk()) {
      const files = ['src/components/Button.tsx'];
      const decisionsResult = decideLabelsForFiles(files, configResult.value);

      expect(decisionsResult.isOk()).toBe(true);
      if (decisionsResult.isOk()) {
        mockOctokit.rest.issues.listLabelsOnIssue.mockResolvedValue({
          data: [{ name: 'area:components' }],
        });

        const applyResult = await applyDirectoryLabels(
          mockOctokit as never,
          context,
          decisionsResult.value,
          DEFAULT_NAMESPACES,
        );

        expect(applyResult.isOk()).toBe(true);
        if (applyResult.isOk()) {
          expect(applyResult.value.skipped).toContain('area:components');
          expect(applyResult.value.applied).toHaveLength(0);
        }

        expect(mockOctokit.rest.issues.addLabels).not.toHaveBeenCalled();
      }
    }
  });

  test('エンドツーエンド: Config読み込み → ラベル決定 → ラベル適用', async () => {
    const config = `
version: 1
options:
  dot: true
  nocase: false
rules:
  - label: "area:frontend"
    include:
      - "src/components/**"
      - "src/pages/**"
    priority: 20
  - label: "area:backend"
    include:
      - "src/api/**"
      - "src/services/**"
    priority: 20
  - label: "area:tests"
    include:
      - "**/__tests__/**"
      - "**/*.test.ts"
    exclude:
      - "**/__snapshots__/**"
    priority: 10
namespaces:
  exclusive:
    - "area"
  additive:
    - "meta"
`;
    fs.writeFileSync(configPath, config, 'utf-8');

    const configResult = loadDirectoryLabelerConfig(configPath);
    expect(configResult.isOk()).toBe(true);

    if (configResult.isOk()) {
      const files = ['src/components/Button.tsx', 'src/api/handler.ts', 'src/components/__tests__/Button.test.tsx'];
      const decisionsResult = decideLabelsForFiles(files, configResult.value);

      expect(decisionsResult.isOk()).toBe(true);
      if (decisionsResult.isOk()) {
        const decisions = decisionsResult.value;
        expect(decisions.length).toBeGreaterThan(0);

        const labels = decisions.map(d => d.label);
        expect(labels).toContain('area:frontend');
        expect(labels).toContain('area:backend');

        mockOctokit.rest.issues.listLabelsOnIssue.mockResolvedValue({
          data: [],
        });
        mockOctokit.rest.issues.addLabels.mockResolvedValue({ data: [] });

        const applyResult = await applyDirectoryLabels(
          mockOctokit as never,
          context,
          decisions,
          configResult.value.namespaces || DEFAULT_NAMESPACES,
        );

        expect(applyResult.isOk()).toBe(true);
        if (applyResult.isOk()) {
          expect(applyResult.value.applied.length).toBeGreaterThan(0);
        }
      }
    }
  });
});
