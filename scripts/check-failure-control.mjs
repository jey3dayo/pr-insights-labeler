import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';

const bundle = fileURLToPath(new URL('../dist/index.js', import.meta.url));
const root = mkdtempSync(join(tmpdir(), 'labeler-failure-control-'));
const unexpected = [];
const server = createServer((request, response) => {
  const url = new URL(request.url, 'http://127.0.0.1');
  const pathname = decodeURIComponent(url.pathname);
  response.setHeader('Content-Type', 'application/json');
  if (request.method === 'GET') {
    if (pathname === '/repos/fixture/labeler/contents/.github/pr-labeler.yml') {
      response.end(JSON.stringify({ content: Buffer.from('runtime:\n  dry_run: true').toString('base64') }));
      return;
    }
    if (pathname === '/repos/fixture/labeler/pulls/1/files') {
      const files = [{ filename: 'example.ts', additions: 3, deletions: 0, status: 'added' }];
      response.end(JSON.stringify(url.searchParams.get('page') === '1' ? files : []));
      return;
    }
    if (pathname === '/repos/fixture/labeler/issues/1/labels') {
      response.end('[]');
      return;
    }
  }
  unexpected.push(`${request.method} ${pathname}`);
  response.statusCode = 404;
  response.end('{}');
});

try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const api = `http://127.0.0.1:${server.address().port}`;
  const event = join(root, 'event.json');
  const summary = join(root, 'summary');
  const output = join(root, 'output');
  writeFileSync(
    event,
    JSON.stringify({ pull_request: { number: 1, base: { sha: 'a'.repeat(40) }, head: { sha: 'b'.repeat(40) } } }),
  );
  writeFileSync(join(root, 'example.ts'), 'export const a = 1;\nexport const b = 2;\nexport const c = 3;\n');
  for (const [threshold, expectedStatus] of [
    ['medium', 0],
    ['small', 1],
  ]) {
    writeFileSync(summary, '');
    writeFileSync(output, '');
    const env = {
      PATH: process.env.PATH,
      GITHUB_API_URL: api,
      GITHUB_REPOSITORY: 'fixture/labeler',
      GITHUB_WORKSPACE: root,
      GITHUB_EVENT_NAME: 'pull_request',
      GITHUB_EVENT_PATH: event,
      GITHUB_STEP_SUMMARY: summary,
      GITHUB_OUTPUT: output,
      INPUT_GITHUB_TOKEN: 'fixture-token',
      INPUT_FILE_SIZE_LIMIT: '100KB',
      INPUT_FILE_LINES_LIMIT: '500',
      INPUT_PR_FILES_LIMIT: '50',
      INPUT_PR_ADDITIONS_LIMIT: '5000',
      INPUT_FILE_SIZE_LIMIT_ENABLED: 'true',
      INPUT_FILE_LINES_LIMIT_ENABLED: 'true',
      INPUT_PR_FILES_LIMIT_ENABLED: 'true',
      INPUT_PR_ADDITIONS_LIMIT_ENABLED: 'true',
      INPUT_SIZE_THRESHOLDS: '{"small":100,"medium":500,"large":1000,"xlarge":3000}',
      INPUT_SIZE_ENABLED: 'true',
      INPUT_CATEGORY_ENABLED: 'false',
      INPUT_RISK_ENABLED: 'false',
      INPUT_ENABLE_DIRECTORY_LABELING: 'false',
      INPUT_ENABLE_SUMMARY: 'true',
      INPUT_FAIL_ON_PR_SIZE: threshold,
    };
    const { status, logs } = await new Promise(resolve => {
      execFile(process.execPath, [bundle], { cwd: root, env, timeout: 15_000 }, (error, stdout, stderr) => {
        resolve({ status: error ? (error.code ?? error.signal ?? 'spawn-error') : 0, logs: stdout + stderr });
      });
    });
    assert.deepEqual(unexpected, []);
    assert.equal(status, expectedStatus, logs);
    assert.match(readFileSync(output, 'utf8'), /pr_additions<<[^\r\n]+\r?\n3\r?\n/);
    assert.equal(readFileSync(summary, 'utf8').includes('`fail_on_pr_size`'), expectedStatus !== 0);
  }
  console.log('The distributed action accepted the below-threshold fixture and failed at the threshold.');
} finally {
  server.close();
  rmSync(root, { recursive: true, force: true });
}
