# 📘 API仕様書

**対象**: 開発者
**タグ**: `category/api`, `audience/developer`, `environment/development`

**言語**: 日本語のみ（メンテナー向け）

PR Insights Labeler のエラー型、ファクトリー関数、翻訳キーを扱うメンテナー向けの仕様書です。

## ワークフローの設定と運用

<a name="-inputs"></a><a name="基本制限パラメータ"></a><a name="file_size_limit"></a><a name="file_size_limit_enabled"></a><a name="file_lines_limit"></a><a name="file_lines_limit_enabled"></a><a name="pr_additions_limit"></a><a name="pr_additions_limit_enabled"></a><a name="pr_files_limit"></a><a name="pr_files_limit_enabled"></a>
<a name="ラベル設定パラメータ"></a><a name="size_enabled"></a><a name="size_thresholds"></a><a name="large_files_label"></a><a name="too_many_files_label"></a><a name="too_many_lines_label"></a><a name="excessive_changes_label"></a>
<a name="動作設定パラメータ"></a><a name="pr_number"></a><a name="skip_draft_pr"></a><a name="comment_on_pr"></a><a name="fail_on_large_files"></a><a name="-fail_on_too_many_files"></a><a name="-fail_on_pr_size"></a><a name="enable_summary"></a>
<a name="除外設定パラメータ"></a><a name="additional_exclude_patterns"></a><a name="認証パラメータ"></a><a name="github_token"></a><a name="-多言語設定パラメータ"></a><a name="language設定ファイル-githubpr-labeleryml"></a>

- [入力パラメータ](../en/configuration.md#input-parameters)：[制限値](../en/configuration.md#basic-limits)、[ラベル](../en/configuration.md#label-settings)、[動作](../en/configuration.md#action-settings)、[除外](../en/configuration.md#exclusion-settings)、[言語](../en/configuration.md#language-decision-priority)
- <a name="display_nameカテゴリ設定の多言語表示名"></a>[カテゴリの表示名 `display_name`](../en/categories.md#display_name)
- <a name="-outputs"></a><a name="large_files"></a><a name="pr_additions"></a><a name="pr_files"></a><a name="exceeds_file_size"></a><a name="exceeds_file_lines"></a><a name="exceeds_additions"></a><a name="exceeds_file_count"></a><a name="has_violations"></a>[出力変数と `large_files` の構造](../en/configuration.md#output-variables)
- <a name="-使用例とベストプラクティス"></a><a name="基本的な使用パターン"></a><a name="1-シンプル設定推奨"></a><a name="動作"></a><a name="2-カスタム制限"></a><a name="3-厳格モード"></a><a name="4-summary-出力のみ"></a>[基本設定と運用例](../en/advanced-usage.md)・[厳格モード](../en/advanced-usage.md#strict-mode)・[サマリー専用モード](../en/advanced-usage.md#summary-only-mode)
- <a name="高度な使用パターン"></a><a name="1-slack-通知との連携"></a><a name="2-条件付きマージブロック"></a><a name="3-カスタム除外パターンモノレポ対応"></a>[Slack 通知とマージ制御](../en/advanced-usage.md#notifications-and-merge-checks)・[モノレポの除外設定](../en/advanced-usage.md#monorepo-exclusions)
- <a name="4-フォークからの-prセキュリティ考慮"></a><a name="️-セキュリティとベストプラクティス"></a><a name="トークンの取り扱い"></a><a name="権限の最小化"></a><a name="-セキュリティとベストプラクティス"></a>[フォーク PR と権限](../en/advanced-usage.md#fork-pr-handling)
- <a name="エラーハンドリング"></a><a name="パフォーマンス"></a>[エラーや警告の切り分け](../en/troubleshooting.md#diagnose-a-run)（[日本語](troubleshooting.md#実行ログの切り分け)）

<a name="-エラーパターンと対処法"></a>

## エラー型

[`AppError`](../../src/errors/types.ts) は `type` で判別する共用体です。分岐には翻訳によって変わる `message` ではなく `type` を使います。

<a name="configurationerror"></a><a name="よくあるエラー"></a><a name="parseerror"></a><a name="よくあるエラー-1"></a><a name="githubapierror"></a><a name="よくあるエラー-2"></a><a name="fileanalysiserror"></a><a name="よくあるエラー-3"></a>

| 型                   | 保持する情報                    | ファクトリー                                          |
| -------------------- | ------------------------------- | ----------------------------------------------------- |
| `ConfigurationError` | 不正な設定の `field` と `value` | [createConfigurationError](#createconfigurationerror) |
| `ParseError`         | 解析対象の `input`              | [createParseError](#createparseerror)                 |
| `GitHubAPIError`     | API の `status`（任意）         | [createGitHubAPIError](#creategithubapierror)         |
| `FileAnalysisError`  | 解析に失敗した `file`           | [createFileAnalysisError](#createfileanalysiserror)   |

ファイル単位の失敗は `filesWithErrors` に記録し、残りの解析を続けます。制限違反はファイルの読み取り失敗とは区別し、`ViolationError` に `violations` を保持します。

## 🌍 エラーファクトリーの多言語化 (i18n Integration)

### 概要

ほとんどのエラーファクトリー関数は、i18next ベースの翻訳システムと連携しています。エラーメッセージは設定された言語（英語または日本語）に応じて自動で翻訳されます。例外として `createUnexpectedError` は固定の英語文言（`Unexpected error occurred: ...`）を使用します。

### サポートする言語

- `en` (English) - デフォルト
- `ja` (日本語)

### エラーファクトリー関数の基本シグネチャ

多くのエラーファクトリー関数は、次のシグネチャパターンに従います（`createGitHubAPIError` は `customMessage` を受け付けません）。

```typescript
createXxxError(
  ...requiredParams: T[],
  customMessage?: string  // オプション: カスタムメッセージ
): XxxError
```

### 翻訳統合の仕組み

#### 1. デフォルト動作（翻訳キーを使用）

```typescript
// 英語環境 (language: 'en')
const error = createConfigurationError('language', 'invalid');
// => message: "Invalid configuration field: language"

// 日本語環境 (language: 'ja')
const error = createConfigurationError('language', 'invalid');
// => message: "設定フィールドが無効です: language"
```

#### 2. カスタムメッセージ（翻訳をスキップ）

```typescript
// 任意の言語環境
const error = createConfigurationError('field', 'value', 'Custom error message');
// => message: "Custom error message" (翻訳されない)
```

### エラーファクトリー関数リファレンス

#### createConfigurationError

設定パラメータの検証エラーを生成します。

```typescript
createConfigurationError(
  field: string,
  value: unknown,
  customMessage?: string
): ConfigurationError
```

**翻訳キー**: `errors.configuration.invalidField`

#### パラメータ

- `field`: 設定フィールド名（例: `"language"`、`"file_size_limit"`）
- `value`: 不正な値（デバッグ用にエラーオブジェクトへ保持します）
- `customMessage`: 任意のカスタムエラーメッセージ

#### 例

```typescript
// 翻訳版 (EN: "Invalid configuration field: file_size_limit")
const error = createConfigurationError('file_size_limit', '10KB 20MB');

// 翻訳版 (JA: "設定フィールドが無効です: file_size_limit")
initializeI18n('ja');
const errorJa = createConfigurationError('file_size_limit', '10KB 20MB');

// カスタムメッセージ版
const errorCustom = createConfigurationError(
  'file_size_limit',
  '10KB 20MB',
  'Multiple units detected. Use single value like "10KB" or "20MB"'
);
```

#### createGitHubAPIError

GitHub API 呼び出し時のエラーを生成します。

```typescript
createGitHubAPIError(
  message: string,
  status?: number
): GitHubAPIError
```

**翻訳キー**: `errors.github.apiError`

#### パラメータ

- `message`: エラーの詳細メッセージ（API レスポンスから取得します）
- `status`: 任意の HTTP ステータスコード

#### 例

```typescript
// EN: "GitHub API error: API request failed"
const error = createGitHubAPIError('API request failed', 404);

// JA: "GitHub APIエラー: APIリクエストが失敗しました"
initializeI18n('ja');
const errorJa = createGitHubAPIError('APIリクエストが失敗しました', 404);
```

#### createFileSystemError

ファイルシステム操作のエラーを生成します。

```typescript
createFileSystemError(
  path: string,
  operation?: 'read' | 'write' | 'notFound' | 'permission',
  customMessage?: string
): FileSystemError
```

#### 翻訳キー

- `errors.fileSystem.readError` - ファイル読み込みエラー
- `errors.fileSystem.writeError` - ファイル書き込みエラー
- `errors.fileSystem.fileNotFound` - ファイル未検出エラー
- `errors.fileSystem.permissionDenied` - 権限エラー

#### パラメータ

- `path`: ファイルパス（技術詳細としてそのまま保持します）
- `operation`: 任意の操作種別（デフォルトは `'read'`）
- `customMessage`: 任意のカスタムエラーメッセージ

#### 例

```typescript
// EN: "Failed to read file: /path/to/file"
const error = createFileSystemError('/path/to/file', 'read');

// JA: "ファイルの読み込みに失敗しました: /path/to/file"
initializeI18n('ja');
const errorJa = createFileSystemError('/path/to/file', 'read');

// EN: "File not found: /missing.ts"
const errorNotFound = createFileSystemError('/missing.ts', 'notFound');
```

#### createParseError

JSON などの解析・検証エラーを生成します。

```typescript
createParseError(
  input: string,
  customMessage?: string
): ParseError
```

**翻訳キー**: `errors.parsing.invalidFormat`

#### パラメータ

- `input`: 不正な入力文字列（技術詳細としてそのまま保持します）
- `customMessage`: 任意のカスタムエラーメッセージ

#### 例

```typescript
// EN: "Invalid format: 100XYZ"
const error = createParseError('100XYZ');

// JA: "無効な形式: 100XYZ"
initializeI18n('ja');
const errorJa = createParseError('100XYZ');

// カスタムメッセージ（JSONパースエラー用）
const errorCustom = createParseError(
  '{"invalid": json}',
  'Invalid JSON for size thresholds'
);
```

#### createFileAnalysisError

個別ファイルの解析エラー（非致命的）を生成します。

```typescript
createFileAnalysisError(file: string, customMessage?: string): FileAnalysisError
```

**翻訳キー**: `errors.analysis.fileAnalysisError`

#### パラメータ

- `file`: ファイルパス
- `customMessage`: 任意のカスタムエラーメッセージ

#### 例

```typescript
// EN: "Failed to analyze file: src/test.ts"
const error = createFileAnalysisError('src/test.ts');

// JA: "ファイルの分析に失敗しました: src/test.ts"
initializeI18n('ja');
const errorJa = createFileAnalysisError('src/test.ts');
```

#### createDiffError

差分（diff）取得時のエラーを生成します。

```typescript
createDiffError(
  source: 'local-git' | 'github-api' | 'both',
  details?: string,
  customMessage?: string
): DiffError
```

**翻訳キー**: `errors.analysis.diffError`

#### 例

```typescript
// EN: "Failed to get diff: git command failed"
const error = createDiffError('local-git', 'git command failed');

// JA: "差分の取得に失敗しました: gitコマンドが失敗しました"
initializeI18n('ja');
const errorJa = createDiffError('local-git', 'gitコマンドが失敗しました');
```

#### createPatternError

パターンマッチングのエラーを生成します。

```typescript
createPatternError(pattern: string, customMessage?: string): PatternError
```

**翻訳キー**: `errors.pattern.invalidPattern`

#### 例

```typescript
// EN: "Invalid pattern: *.invalid"
const error = createPatternError('*.invalid');

// JA: "無効なパターン: *.invalid"
initializeI18n('ja');
const errorJa = createPatternError('*.invalid');
```

#### その他のエラーファクトリー

- `createCacheError(key?: string)` - キャッシュエラー
- `createPermissionError(required: string)` - 権限エラー
- `createRateLimitError(retryAfter?: number)` - レート制限エラー
- `createUnexpectedError(originalError?: unknown)` - 予期しないエラー
- `createViolationError(violations)` - 制限違反エラー

詳細は `src/errors/factories.ts` を参照してください。

### 技術詳細の保持

翻訳されたエラーメッセージであっても、ファイルパスやステータスコードなどの技術詳細は**変更せずにそのまま保持**します。

```typescript
// ファイルパスの保持
const error = createFileSystemError('/path/to/file', 'read');
// error.path === '/path/to/file' (変更されない)
// error.message に "/path/to/file" が含まれる

// HTTPステータスコードの保持
const error2 = createGitHubAPIError('API error', 401);
// error2.status === 401 (変更されない)

// パターン文字列の保持
const error3 = createPatternError('**/*.test.ts');
// error3.pattern === '**/*.test.ts' (変更されない)
// error3.message に "**/*.test.ts" が含まれる
```

### 翻訳リソースの構造

#### ファイル構成

```
src/locales/
├── en/
│   ├── common.json    # 共通メッセージ (英語)
│   ├── errors.json    # エラーメッセージ (英語)
│   ├── labels.json    # ラベルメッセージ (英語)
│   ├── logs.json      # ログメッセージ (英語)
│   └── summary.json   # サマリーメッセージ (英語)
└── ja/
    ├── common.json    # 共通メッセージ (日本語)
    ├── errors.json    # エラーメッセージ (日本語)
    ├── labels.json    # ラベルメッセージ (日本語)
    ├── logs.json      # ログメッセージ (日本語)
    └── summary.json   # サマリーメッセージ (日本語)
```

#### `errors.json` の構造

```json
{
  "configuration": {
    "invalidLanguage": "Invalid language code: {{code}}. Falling back to English.",
    "invalidField": "Invalid configuration field: {{field}}",
    "parsingFailed": "Failed to parse configuration: {{message}}",
    "invalidValue": "Invalid value for {{field}}: {{value}}"
  },
  "github": {
    "apiError": "GitHub API error: {{message}}",
    "rateLimitExceeded": "Rate limit exceeded. Retry after: {{resetTime}}",
    "authenticationFailed": "Authentication failed. Check GITHUB_TOKEN.",
    "notFound": "Resource not found: {{resource}}",
    "permissionDenied": "Permission denied: {{operation}}"
  },
  "fileSystem": {
    "fileNotFound": "File not found: {{path}}",
    "readError": "Failed to read file: {{path}}",
    "writeError": "Failed to write file: {{path}}",
    "permissionDenied": "Permission denied: {{path}}"
  },
  // ... その他のカテゴリ
}
```

### 新しいエラーの追加方法

#### ステップ1: 翻訳リソースにキーを追加する

`src/locales/en/errors.json` と `src/locales/ja/errors.json` の両方に翻訳キーを追加します。

```json
// src/locales/en/errors.json
{
  "myCategory": {
    "myNewError": "My new error message: {{detail}}"
  }
}
```

```json
// src/locales/ja/errors.json
{
  "myCategory": {
    "myNewError": "新しいエラーメッセージ: {{detail}}"
  }
}
```

#### ステップ2: エラー型定義を追加する

`src/errors/types.ts` にエラー型を定義します。

```typescript
export type MyNewError = {
  type: 'MyNewError';
  message: string;
  detail: string;
};
```

#### ステップ3: エラーファクトリー関数を実装する

`src/errors/factories.ts` にファクトリー関数を追加します。

```typescript
export const createMyNewError = (detail: string, customMessage?: string): MyNewError => ({
  type: 'MyNewError',
  message: customMessage || t('errors', 'myCategory.myNewError', { detail }),
  detail,
});
```

#### ステップ4: テストを追加する

`__tests__/error-factories-i18n.test.ts` に英語・日本語のテストを追加します。

```typescript
describe('MyNewError', () => {
  it('should return English message', () => {
    initializeI18n('en');
    const error = createMyNewError('test detail');
    expect(error.message).toContain('My new error message');
    expect(error.message).toContain('test detail');
  });

  it('should return Japanese message', () => {
    initializeI18n('ja');
    const error = createMyNewError('テスト詳細');
    expect(error.message).toContain('新しいエラーメッセージ');
    expect(error.message).toContain('テスト詳細');
  });
});
```

#### ステップ5: 型定義を再生成する

```bash
pnpm run generate:i18n-types
```

このコマンドにより `scripts/generate-i18n-types.ts` が実行され、翻訳キーの型定義が自動で更新されます。

### 既存コードの移行ガイド

#### 移行前（ハードコードされたメッセージ）

```typescript
throw createConfigurationError('field', value, 'Hard-coded English message');
```

#### 移行後（翻訳キーを使用）

```typescript
// カスタムメッセージを削除し、翻訳キーに依存
throw createConfigurationError('field', value);
```

#### 移行チェックリスト

- [ ] 翻訳リソース（`src/locales/*/errors.json`）に対応するキーがあるか確認しています
- [ ] カスタムメッセージが必要な箇所にのみ `customMessage` パラメータを使っています
- [ ] テストで英語・日本語の両方の出力を確認しています
- [ ] ファイルパスやエラーコードなどの技術詳細が適切に保持されているか確認しています

#### カスタムメッセージが必要なケース

次のような場合は、`customMessage` パラメータを使用してください。

1. 翻訳リソースに収まりにくい詳細な技術情報を含むエラーの場合:

   ```typescript
   createConfigurationError(
     'file_size_limit',
     '10KB 20MB',
     'Multiple units detected. Use single value like "10KB" or "20MB"'
   );
   ```

2. 動的に組み立てる必要があり、固定の翻訳キーで表現できない場合:

   ```typescript
   const errorDetails = generateComplexErrorMessage();
   createParseError(input, errorDetails);
   ```

### ベストプラクティス

#### 1. 翻訳キーの命名規則

- **名前空間**: `errors`、`logs`、`summary`、`labels`、`common` を使用します
- **カテゴリ分け**: 関連するエラーをカテゴリ単位でまとめます
  - `configuration.*` - 設定エラー
  - `github.*` - GitHub API エラー
  - `fileSystem.*` - ファイルシステムエラー
  - `parsing.*` - パースエラー
  - `analysis.*` - 分析エラー
  - `pattern.*` - パターンマッチングエラー
  - `violation.*` - 制限違反エラー
- **変数補間**: `{{variable}}` 形式を使用します

#### 2. 技術詳細の扱い

- **翻訳しない**: ファイルパス、エラーコード、HTTP ステータスコードは翻訳しません
- **変数補間で保持**: `{{path}}`、`{{code}}`、`{{message}}` などのプレースホルダーで埋め込みます
- **エラーオブジェクトに保持**: `error.path` や `error.status` などのプロパティにも格納します

#### 3. テストパターン

```typescript
describe('Error Factory i18n', () => {
  // 英語テスト
  it('should return English message', () => {
    initializeI18n('en');
    const error = createXxxError(...);
    expect(error.message).toContain('Expected English text');
  });

  // 日本語テスト
  it('should return Japanese message', () => {
    initializeI18n('ja');
    const error = createXxxError(...);
    expect(error.message).toContain('期待される日本語テキスト');
  });

  // 技術詳細保持テスト
  it('should preserve technical details', () => {
    const error = createXxxError('/path/to/file');
    expect(error.path).toBe('/path/to/file');
    expect(error.message).toContain('/path/to/file');
  });
});
```

#### 4. 後方互換性

- 既存のエラーファクトリー関数は `customMessage` パラメータを引き続き受け付けます（`createGitHubAPIError` は `customMessage` を受け付けません）
- `customMessage` を渡した場合は翻訳をスキップしてその文字列をそのまま使用します
- 既存コードは書き換えなくても動作するため、破壊的変更はありません

### よくある質問 (FAQ)

#### Q1: カスタムメッセージと翻訳キーはどう使い分けますか？

**A**: 原則として翻訳キーを使用し、次のいずれかに当てはまる場合のみカスタムメッセージを使用します。

- 詳細な修正案内や技術情報を含み、翻訳リソースに収まらないエラー
- 実行時に動的に組み立てられるエラーメッセージ
- 翻訳リソースへ登録する前の一時的な対応

#### Q2: 翻訳リソースに新しいキーを追加したあと、型エラーが出ます

**A**: `pnpm run generate:i18n-types` を実行してください。`scripts/generate-i18n-types.ts` が翻訳キーの型定義を更新します。

#### Q3: 既存のエラーメッセージを翻訳対応にする手順を教えてください

**A**: 移行チェックリストに沿って、次の手順で進めます。

1. 翻訳リソースにキーを追加します
2. 呼び出し側の `customMessage` パラメータを削除します
3. テストで英語・日本語の両方の出力を確認します

#### Q4: 英語と日本語以外の言語を追加したいです

**A**: 現在は `en` と `ja` のみをサポートしています。新しい言語を追加する場合は、次の3箇所を更新してください。

1. `src/locales/{lang}/` ディレクトリを追加します
2. `scripts/generate-i18n-types.ts` の `LanguageCode` に言語コードを追加し、`pnpm run generate:i18n-types` を実行します
3. `src/i18n.ts` のリソース登録と `normalizeLanguageCode` を更新します

#### Q5: エラーメッセージに複数の変数を埋め込めますか？

**A**: はい、翻訳リソースに複数のプレースホルダーを定義して補間できます。

```json
{
  "myError": "Error in {{file}} at line {{line}}: {{message}}"
}
```

```typescript
t('errors', 'myError', { file: 'test.ts', line: 42, message: 'syntax error' });
// => "Error in test.ts at line 42: syntax error"
```

---

## 📚 関連ドキュメント

- [README.ja.md](../../README.ja.md) - 基本的な使用方法
- [action.yml](../../action.yml) - アクション定義
- [default-excludes.ts](../../src/configs/default-excludes.ts) - デフォルト除外パターン一覧
- [src/errors/factories.ts](../../src/errors/factories.ts) - エラーファクトリー実装
- [src/locales/](../../src/locales/) - 翻訳リソース
- [error-factories-i18n.test.ts](../../__tests__/error-factories-i18n.test.ts) - i18n テスト
