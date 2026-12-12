# 🏷️ ラベルルール クイックリファレンス

**対象**: 開発者・コントリビューター
**タグ**: `category/documentation`, `audience/developer`, `audience/contributor`

**言語**: [English](../en/labeling-rules.md) | 日本語

PR Insights Labeler が各ラベル種別をどのように判定するかを簡潔にまとめたリファレンスです。レビュー前に「どのラベルが付与されるか」を素早く確認できます。

## ラベル種別一覧

<!-- prettier-ignore-start -->
|ファミリー|プレフィックス|内容|
|----------|--------------|----|
|サイズ|`size/*`|追加行数に基づくPRサイズ判定|
|カテゴリ|`category/*`|変更ファイルのパスによる分類|
|リスク|`risk/*`|CIの状態と変更内容による安全性評価|
|複雑度|`complexity/*`|ESLintの循環的複雑度による判定|
|ポリシー違反|`auto/*`|設定した制限値の超過検出|
<!-- prettier-ignore-end -->

ラベル種別はワークフロー入力（`size_enabled` など）で切り替えられます。ポリシー違反は各制限の `*_limit_enabled` で切り替えます。異なる種別のラベルは同時に付与されます。

## サイズラベル (`size/*`)

- PR 全体の追加行数をもとに算出します。ロックファイル、生成物、テストファイル、ドキュメント用メタデータは集計から除外されます。
- デフォルトのしきい値は次のとおりです。
  - `< 200` → `size/small`
  - `200-499` → `size/medium`
  - `500-999` → `size/large`
  - `1000-2999` → `size/xlarge`
  - `>= 3000` → `size/xxlarge`
- 基準を変更したい場合は、`size_thresholds` 入力でカスタマイズできます。サイズラベルは常に1種類のみ適用されます。

## カテゴリラベル (`category/*`)

- 変更ファイルのパスに対する glob マッチで判定します。加算方式のため、該当するカテゴリが複数同時に付与されます。
- デフォルトのマッピングは次のとおりです（詳細は `docs/en/categories.md` を参照してください）。
  - テスト（`__tests__/**`, `**/*.test.ts(x)`）→ `category/tests`
  - CI/CD（`.github/workflows/**`）→ `category/ci-cd`
  - ドキュメント（`docs/**`, 仕様書を除く `*.md`）→ `category/documentation`
  - 設定（`*.config.*`, `tsconfig.json`, `action.yml` など）→ `category/config`
  - 仕様書（`.kiro/**`, `specs/**`）→ `category/spec`
  - 依存関係（`package.json`, ロックファイル類）→ `category/dependencies`
  - 機能コード（`src/features/**`, `src/components/**`）→ `category/feature`
  - インフラ（`Dockerfile*`, `terraform/**`, `k8s/**` など）→ `category/infrastructure`
  - セキュリティ（`**/auth*/**`, `.env*`, `secrets/**`）→ `category/security`
- 独自のカテゴリを追加する場合は、`.github/pr-labeler.yml` の `categories` にラベルと glob パターンを定義します。

## リスクラベル (`risk/*`)

- CI の実行結果、コアパスに対するテストの有無、コミットメッセージを組み合わせて判定します。
- 次のいずれかに該当すると `risk/high` が付与されます。
  - CI チェック（lint / type-check / test / build）のいずれかが失敗している場合
  - `risk.high_if_no_tests_for_core` が有効で、コアパス（デフォルトは `src/**`）に変更があり、テストの変更が含まれない場合
- 高リスクの条件に該当せず、`risk.config_files` に一致するファイルが変更されている場合、`risk/medium` が付与されます。デフォルトの対象は `.github/workflows/**`、`package.json`、`tsconfig.json` です。
- `risk.use_ci_status` が有効で、変更種別が `refactor` かつテスト・型チェック・ビルド・lint すべての成功を確認できた場合は、リスクラベルの付与をスキップします。
- リスク判定が有効で、今回の判定でラベルが付かない場合、既存の `risk/high` と `risk/medium` を自動で外します。この処理では独自のリスクラベルを保持します。
- 対象パスや判定条件は、`.github/pr-labeler.yml` の `risk` ブロックで調整できます。

## 複雑度ラベル (`complexity/*`)

- デフォルトでは無効（`complexity_enabled: "false"`）のため、必要な場合に有効化してください。
- ESLint の循環的複雑度（cyclomatic complexity）を用いて最大値を算出します。
- デフォルトのしきい値は次のとおりです。
  - `15-29` → `complexity/medium`
  - `>= 30` → `complexity/high`
- 複雑度判定が有効で、結果が中程度のしきい値を下回るか、解析対象のファイルがない場合、既存の `complexity/medium` と `complexity/high` を自動で外します。この処理では独自の複雑度ラベルを保持します。
- `complexity_thresholds` 入力で任意の値に変更できます。

## ポリシー違反ラベル (`auto/*`)

- ワークフローで設定した制限値を超えた場合に付与されます。
  - `auto/large-files` – 単一ファイルが `file_size_limit` を超過した場合（`file_size_limit_enabled: "false"` で無効化できます）
  - `auto/too-many-files` – 変更ファイル数が `pr_files_limit` を超過した場合（`pr_files_limit_enabled: "false"` で無効化できます）
  - `auto/too-many-lines` – 単一ファイルの行数が `file_lines_limit` を超過した場合（`file_lines_limit_enabled: "false"` で無効化できます）
  - `auto/excessive-changes` – 追加行数が `pr_additions_limit` を超過した場合（`pr_additions_limit_enabled: "false"` で無効化できます）
- 違反ラベルの整理では、既定の4つの名前と今回の実行で設定した名前に完全一致するラベルだけが削除対象です。`auto/my-label` などのラベルは保持されますが、`"auto/*": replace` などを明示すると、名前空間の置換で削除されることがあります。
- `fail_on_*` 入力と組み合わせると、違反発生時にワークフローを失敗させられます。

## ラベル自動作成

- 付与するラベルがリポジトリにない場合は、自動で作成されます。
- ラベルの作成に失敗しないよう、ワークフローの権限に `pull-requests: write` を含めてください。

## 参考ドキュメント

- `docs/en/configuration.md` – 全入力・出力の詳細とカスタマイズ例
- `docs/en/categories.md` – カテゴリラベルごとのマッチ条件と具体例
- `docs/en/advanced-usage.md` – フォーク PR、厳格モード、多言語対応などの実践例
