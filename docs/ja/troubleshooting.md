# 🐛 トラブルシューティング

**対象**: 利用者・開発者
**タグ**: `category/operations`, `audience/user`, `audience/developer`

**言語**: [English](../en/troubleshooting.md) | 日本語

PR Insights Labeler でよくある問題と、その原因や対処方法を紹介します。

## 目次

- [実行ログの切り分け](#実行ログの切り分け)
- [権限エラー](#権限エラー)
- [ラベルが付かない](#ラベルが付かない)
- [設定ファイルが反映されない](#設定ファイルが反映されない)
- [ドラフトPRがスキップされる](#ドラフトprがスキップされる)
- [ファイル数が合わない](#ファイル数が合わない)
- [サマリーが表示されない](#サマリーが表示されない)
- [デバッグのヒント](#デバッグのヒント)
- [問い合わせ](#問い合わせ)

## 実行ログの切り分け

まず解析が始まったかを確認します。入力が不正な場合や対象 PR が特定できない場合は初期化で停止します。PR イベントを使うか、[手動実行で PR 番号を指定](../en/advanced-usage.md#manual-pr-analysis)してください。

- **`ConfigurationError`**：`GitHub token is required` なら `with:` に `github_token` を指定します。行数やファイル数の上限には `"500"` のような整数を指定します。[入力一覧](../en/configuration.md#basic-limits)と照合してください。
- **`ParseError`**：サイズは `"10KB 20MB"` ではなく `"10KB"` のように単独で指定します。[サイズのしきい値](../en/configuration.md#customization)は JSON の構文、数値のキー 4 つとその順序を確認します。同じ値は使えません。
- **`GitHubAPIError`**：`Resource not accessible by integration` なら[権限](#権限エラー)を確認します。レート制限は解除まで待ち、実行頻度を見直します。通信障害の場合は [GitHub Status](https://www.githubstatus.com/) を確認してから再実行します。
- **`FileAnalysisError`**：個別ファイルの読み取り失敗（`ENOENT` など）では残りの解析を続けます。PR の head に対象パスがあるかを確認します。バイナリのスキップは別扱いです。[ファイル数が合わない](#ファイル数が合わない)も参照してください。

解析後にコメントやサマリーの書き込みに失敗しても警告にとどまります。ジョブが失敗した場合は、[失敗条件](../en/configuration.md#label-based-workflow-failure-control)や[後続のチェック](advanced-usage.md#通知とマージ制御)を確認します。大規模な PR では[サマリーの上限](../en/configuration.md#size-limits-and-behavior)も確認してください。

## 権限エラー

### 症状

`Resource not accessible by integration` というエラーでワークフローが失敗します。

### エラーの例

```
Error: Resource not accessible by integration
HttpError: Resource not accessible by integration
```

### 原因

GitHub トークンに、ラベルの操作やコメントの投稿に必要な権限がありません。

### 対処方法

#### 1. 必要な権限を追加する

ワークフローのジョブに次の権限を設定します。

```yaml
name: PR Check

on:
  pull_request:
    types: [opened, synchronize, reopened]

jobs:
  check:
    runs-on: ubuntu-latest

    # Add required permissions
    permissions:
      pull-requests: write  # Label management
      issues: write         # Comment posting
      contents: read        # File reading

    steps:
      - uses: actions/checkout@v7

      - uses: jey3dayo/pr-insights-labeler@v2
        with:
          github_token: ${{ secrets.GITHUB_TOKEN }}
```

#### 2. フォークからの PR に対応する

フォークからの PR で書き込みが必要な場合は、`pull_request_target` イベントを使います。

```yaml
on:
  pull_request_target:
    types: [opened, synchronize, reopened]

jobs:
  check:
    runs-on: ubuntu-latest
    permissions:
      pull-requests: write
      issues: write
      contents: read

    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 0

      - name: Check out the event PR head for analysis
        env:
          PR_NUMBER: ${{ github.event.pull_request.number }}
          HEAD_SHA: ${{ github.event.pull_request.head.sha }}
        shell: bash
        run: |
          git fetch --no-tags origin "refs/pull/${PR_NUMBER}/head"
          FETCHED_SHA="$(git rev-parse FETCH_HEAD)"
          if [[ "$FETCHED_SHA" != "$HEAD_SHA" ]]; then
            echo "PR head changed after this workflow was queued; refusing to analyze a different revision." >&2
            exit 1
          fi
          git checkout --detach "$FETCHED_SHA"

      - uses: jey3dayo/pr-insights-labeler@v2
        with:
          github_token: ${{ secrets.GITHUB_TOKEN }}
```

⚠️ **セキュリティ上の注意**: `pull_request_target` はベースリポジトリの書き込み権限で実行されます。必要な場合に限って使ってください。ローカルにどのコミットをチェックアウトしても、設定ファイル（`.github/pr-labeler.yml` と `.github/directory-labeler.yml`）は GitHub API 経由でベース側から読み込みます。解析に PR の head が必要な理由は[フォークPRの取り扱い](advanced-usage.md#フォークprの取り扱い)を参照してください。

上の例では、実行待ちの間に PR が更新されると、チェックアウトのステップが意図的に失敗します。解析対象はイベントに記録された head SHA に限り、新しいコミットは次の `synchronize` イベントで解析します。**このステップに `continue-on-error` を追加しないでください。** 失敗後に処理を続けると、ベース側のファイルで行数などを計算するおそれがあります。誤った解析を防ぐため、アクション自体も `pull_request_target` での解析前にローカルの `HEAD` とイベントの head SHA を照合し、一致しなければ処理を中止します。

#### 3. リポジトリの設定を確認する

トークンの既定の権限と、フォークからのワークフローに対する制限を確認します。

1. **Settings** → **Actions** → **General** を開きます。
2. **Workflow permissions** を確認し、ジョブのログに表示されるトークンの権限と、上で指定した権限を照合します。
3. ラベルの操作とコメントの投稿だけなら、**Allow GitHub Actions to create and approve pull requests** は無効のままで構いません。

### 関連情報

- [高度な使用例の「フォークPRの取り扱い」](advanced-usage.md#フォークprの取り扱い)
- [設定ガイドの入力パラメーター（英語）](../en/configuration.md#input-parameters)

## ラベルが付かない

### 症状

PR Insights Labeler は正常に終了しますが、PR にラベルが付きません。

### 原因

組み込みのラベル付与処理は、ラベル名をそのまま GitHub に渡します。`labels.create_missing: false` の場合は両方のラベル付与経路で不足ラベルがスキップされます。リポジトリにラベルがない場合や、ワークフローの権限が足りない場合は、ラベルが付かないことがあります。詳しくは[ラベル自動作成](labeling-rules.md#ラベル自動作成)を参照してください。

### 対処方法

ワークフローに `pull-requests: write` と `issues: write` があり、リポジトリに対象のラベルがあるか確認します。

#### 足りないラベルを作成する

リポジトリで手動で作成できます。

1. **Issues** → **Labels** を開きます。
2. **New label** をクリックします。
3. 次のラベルのうち、足りないものを作成します。

### サイズラベル

- `size/small`（例 緑 `#28a745`）
- `size/medium`（例 黄 `#ffc107`）
- `size/large`（例 オレンジ `#fd7e14`）
- `size/xlarge`（例 赤 `#dc3545`）
- `size/xxlarge`（例 濃い赤 `#bd2130`）

### カテゴリラベル

- `category/tests`
- `category/ci-cd`
- `category/documentation`
- `category/config`
- `category/spec`
- `category/dependencies`
- `category/feature`
- `category/infrastructure`
- `category/security`

### リスクラベル

- `risk/high`（例 赤 `#d93f0b`）
- `risk/medium`（例 オレンジ `#fbca04`）

### 制限超過ラベル

- `auto/large-files`
- `auto/too-many-lines`
- `auto/excessive-changes`
- `auto/too-many-files`

### 確認方法

ラベルを作成したら、次の 3 か所を確認します。

1. GitHub Actions のサマリーにラベルが表示されているか
2. PR の画面にラベルが付いているか
3. ワークフローのログにラベル付与の記録があるか

### 関連情報

- [設定ガイドのラベル設定（英語）](../en/configuration.md#label-settings)

## 設定ファイルが反映されない

### 症状

`.github/pr-labeler.yml` を追加、変更しても設定が反映されず、既定のしきい値やラベルが使われます。

### 原因

サイズラベルのしきい値は、設定ファイルを正常に読み込めた場合もワークフローの `with` にある `size_thresholds` で決まります。[しきい値の設定（英語）](../en/configuration.md#label-thresholds-defaults)を確認してください。

また、次のような理由で設定ファイルの読み込みや検証に失敗すると、組み込みの既定値が使われます。

- サイズのしきい値の順序が違う、`language` が未対応の値になっている、カテゴリのパターンに誤りがあるなど、設定値が不正
- ファイルが見つからない場合を除く取得エラー（GitHub API の権限不足やレート制限など）
- YAML に構文エラーがある、またはファイルが空

### 対処方法

#### 1. ワークフローのログで警告を探す

読み込みや検証に失敗すると、ログに次のような警告が出ます。

```text
Failed to load configuration file: <reason>. Using default configuration.
```

警告に従って `.github/pr-labeler.yml` を修正し、ワークフローを再実行します。YAML の構文エラーや空のファイルには、それぞれ専用の警告が出ます。

#### 2. ファイルの場所と読み込み元を確認する

- ファイルのパスは `.github/pr-labeler.yml` です。
- `pull_request_target` ではベース側の設定を読み込むため、PR 内で変更した設定は反映されません。[フォークPRの取り扱い](advanced-usage.md#フォークprの取り扱い)も参照してください。

### 関連情報

- [設定ガイド（英語）](../en/configuration.md)

## ドラフトPRがスキップされる

### 症状

ドラフト PR で PR Insights Labeler が解析を行いません。

### 原因

`skip_draft_pr` の既定値は `"true"` です。ドラフトの間は解析をスキップします。

### 対処方法

レビュー可能になった時点で解析するには、ワークフローの `pull_request.types` に `ready_for_review` を追加します。

ドラフトの間も解析するには、`skip_draft_pr` を `"false"` にします。

```yaml
- uses: jey3dayo/pr-insights-labeler@v2
  with:
    github_token: ${{ secrets.GITHUB_TOKEN }}
    skip_draft_pr: "false"  # Run on draft PRs
```

### 確認方法

1. ドラフト PR を作成するか、既存の PR をドラフトに戻します。
2. コミットをプッシュしてワークフローを実行します。
3. GitHub Actions のサマリーで解析結果を確認します。

### ドラフトを解析するかどうかの判断基準

### スキップする場合（`skip_draft_pr: "true"`、既定値）

- 作業中でラベルが変わりやすい
- 作業途中の CI 通知を減らしたい
- GitHub Actions の実行時間を節約したい

### スキップしない場合（`skip_draft_pr: "false"`）

- PR の規模や品質を早い段階で把握したい
- ドラフトにも厳密な制限を適用したい
- すべての PR の指標を記録したい

### 関連情報

- [設定ガイドのアクション設定（英語）](../en/configuration.md#action-settings)

## ファイル数が合わない

### 症状

GitHub の PR 画面と PR Insights Labeler のサマリーでファイル数が異なります。

### 例

- GitHub の PR 画面では変更ファイルが 15 件
- PR Insights Labeler のサマリーでは解析したファイルが 10 件

### 原因

サマリーではファイルの総数（**Total Files**）と解析した数（**Files Analyzed**）を分けて表示します。除外パターン、バイナリ判定、ファイル数の上限、解析エラーによってスキップしたファイルは解析数に含みません。既定では次のようなファイルを除外します。

- ロックファイル（`package-lock.json`、`yarn.lock` など）
- 依存パッケージ（`node_modules/**`、`vendor/**` など）
- ビルド成果物（`dist/**`、`build/**` など）
- 圧縮済みファイル（`*.min.js`、`*.min.css`）

### 対処方法

#### 1. 既定の除外パターンを確認する

[既定の除外パターン（英語）](../en/configuration.md#default-exclude-patterns)で、自動的に除外されるファイルを確認します。

#### 2. 既定の除外パターンを無効にする

通常は除外されるパスも解析するには、次のように設定します。

```yaml
- uses: jey3dayo/pr-insights-labeler@v2
  with:
    github_token: ${{ secrets.GITHUB_TOKEN }}
    use_default_excludes: "false"
```

⚠️ **注意**: ロックファイルやビルド成果物まで解析対象になり、処理時間が大幅に延びることがあります。

#### 3. 除外されたファイルを確認する

GitHub Actions のサマリーで **Total Files**、**Files Analyzed**、スキップした件数を見比べます。除外ファイルの一覧を展開すると、該当するパスを確認できます。

### 関連情報

- [設定ガイドの既定の除外パターン（英語）](../en/configuration.md#default-exclude-patterns)
- [設定ガイドの除外設定（英語）](../en/configuration.md#exclusion-settings)

## サマリーが表示されない

### 症状

GitHub Actions のサマリーに PR Insights Labeler の解析結果が表示されません。

### 原因

次のいずれかに当てはまるか確認します。

1. `enable_summary` が `"false"` になっている
2. サマリーが GitHub の上限（1 MiB）を超えている
3. サマリーの書き込み前または書き込み中に処理が失敗した。なお、出力が有効ならドラフト PR でも解析をスキップした旨が表示されます

### 対処方法

#### 1. サマリーの出力を有効にする

`enable_summary` が既定値の `"true"` になっているか確認します。

```yaml
- uses: jey3dayo/pr-insights-labeler@v2
  with:
    github_token: ${{ secrets.GITHUB_TOKEN }}
    enable_summary: "true"  # Enable summary output
```

#### 2. サマリーが上限を超えた場合

サマリーを小さくするには PR を分割します。大きな PR でサマリーの送信自体を省く場合は、出力を無効にします。

```yaml
- uses: jey3dayo/pr-insights-labeler@v2
  with:
    github_token: ${{ secrets.GITHUB_TOKEN }}
    enable_summary: "false"  # Disable for large PRs
```

#### 3. ワークフローのログを確認する

次のような書き込みエラーがないか確認します。

```
Failed to write GitHub Actions Summary: <reason>
```

### 関連情報

- [設定ガイドのサマリー出力（英語）](../en/configuration.md#github-actions-summary-output)
- [設定ガイドのアクション設定（英語）](../en/configuration.md#action-settings)

## デバッグのヒント

### デバッグログを有効にする

リポジトリのシークレットまたは変数で `ACTIONS_STEP_DEBUG` を `true` に設定し、ワークフローを再実行します。詳しくは [GitHub の手順](https://docs.github.com/en/actions/how-tos/monitor-workflows/enable-debug-logging#enabling-step-debug-logging)を参照してください。

### GitHub Actions のサマリーを確認する

サマリーでは解析結果をまとめて確認できます。

1. 対象のワークフローの実行画面を開きます。
2. **Summary** までスクロールします。
3. 次の項目を確認します。
   - 基本指標（追加行数、ファイル数、除外ファイル数）
   - 制限を超えた場合はその詳細
   - サイズの大きいファイルの一覧
   - 付与したラベル

### ワークフローの構文を検証する

次のコマンドでワークフローの YAML を検証します。

```bash
# Install actionlint (workflow syntax validator)
brew install actionlint

# Validate workflow files
actionlint .github/workflows/*.yml
```

### ローカルでテストする

PR Insights Labeler の動作をローカルで確認します。

```bash
# Clone the repository
git clone https://github.com/jey3dayo/pr-insights-labeler.git
cd pr-insights-labeler

# Install dependencies
pnpm install

# Build the action
pnpm build

# Run tests
pnpm test
```

### リポジトリの設定を確認する

次の項目を確認します。

1. Actions の権限は **Settings** → **Actions** → **General** → **Workflow permissions**
2. ブランチ保護は **Settings** → **Branches** → **Branch protection rules**
3. ラベルの有無は **Issues** → **Labels**

### よくある問題のチェックリスト

- [ ] 必要な権限（`pull-requests: write`、`issues: write`、`contents: read`）がある
- [ ] 必要なラベルがリポジトリにある
- [ ] `skip_draft_pr` の設定が意図どおりになっている
- [ ] 既定の除外パターンを確認した
- [ ] ワークフローの構文に誤りがない
- [ ] GitHub Actions のサマリー出力が有効になっている

## 問い合わせ

このガイドで解決しない場合は、GitHub Issues を利用してください。

### GitHub Issues

不具合の報告、機能の要望、質問を受け付けています。

- [不具合を報告する](https://github.com/jey3dayo/pr-insights-labeler/issues)

- [機能を要望する](https://github.com/jey3dayo/pr-insights-labeler/issues)

- [既存の質問を探す](https://github.com/jey3dayo/pr-insights-labeler/issues)

### 報告する前に

秘密情報や機密情報を取り除いたうえで、次の内容をお知らせください。

1. ワークフローの YAML 全文
2. ワークフローのログに出たエラーの全文
3. 期待した動作
4. 実際の動作
5. PR Insights Labeler のバージョン（タグまたはコミット SHA）
6. リポジトリの公開範囲やフォークからの PR かどうかなど

---

## 関連ドキュメント

- [設定ガイド（英語）](../en/configuration.md) - 入力パラメーターの一覧
- [高度な使用例](advanced-usage.md) - 実際の運用例と応用設定
- [README](../../README.ja.md) - 概要とクイックスタート
