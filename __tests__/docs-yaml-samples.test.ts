import { globSync, readFileSync } from 'node:fs';

import * as core from '@actions/core';
import { load } from 'js-yaml';
import { expect, it, vi } from 'vite-plus/test';

import { parseYamlConfig } from '../src/config-loader';
import { parseDirectoryLabelerConfigContent } from '../src/directory-labeler/config-loader';

const files = ['README.md', 'README.ja.md', ...globSync('docs/{en,ja}/**/*.md')];

const samples = files.flatMap(file => {
  const markdown = readFileSync(file, 'utf8');
  const fences = markdown.matchAll(/^ *```ya?ml *\r?\n([\s\S]*?)^ *``` *\r?$/gm);
  return Array.from(fences).flatMap(match => {
    const yaml = match[1] ?? '';
    const first = yaml.replace(/^ *#.*$/gm, '').trimStart();
    const inputExample = file === 'docs/ja/API.md' && match.index < markdown.indexOf('### 🌐 多言語設定パラメータ');
    const priorityFragment = file.endsWith('/advanced-usage.md') && /^rules:/.test(first) && !/^version:/m.test(yaml);
    const exampleData = file === 'docs/en/configuration.md' && /^(?:files:|size_thresholds:)/.test(first);
    if (inputExample || exampleData || priorityFragment || yaml.trimStart().startsWith('# ❌ エラー')) {
      return [];
    }

    const location = file + ':' + markdown.slice(0, match.index).split('\n').length;
    const workflow = /^(?:- |name:|on:|permissions:|jobs:)/.test(first);
    const directory = /^(?:version|rules):/m.test(yaml);
    return [{ location, yaml, workflow, directory }];
  });
});

it.each(samples.filter(sample => sample.workflow))('workflow syntax at $location', ({ yaml }) => {
  expect(() => load(yaml)).not.toThrow();
});

it.each(samples.filter(sample => !sample.workflow))('configuration at $location', async ({ yaml, directory }) => {
  vi.mocked(core.warning).mockClear();
  const result = directory ? parseDirectoryLabelerConfigContent(yaml) : await parseYamlConfig(yaml);
  expect(result.isOk(), result.isErr() ? result.error.message : undefined).toBe(true);
  expect(core.warning).not.toHaveBeenCalled();
});
