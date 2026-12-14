# 🛒 GitHub Actions Marketplace リリースガイド

**対象**: メンテナー・リリース担当
**タグ**: `category/deployment`, `audience/maintainer`, `environment/production`

**言語**: 日本語のみ（メンテナー向け）

## 📋 前提条件

Marketplace へ公開する前に、以下の準備が整っていることを確認します。

- ✅ `action.yml` が適切に設定されています
- ✅ `README.md` に必要な利用方法が記載されています
- ✅ ブランディング設定（アイコン・カラー）が完了しています
- ✅ MIT ライセンスが設定されています

## 🚀 推奨: 自動リリース

[リリース手順](release-process.md#自動化リリース推奨) に従って `/release` を使うか、対話式の `mise run release`（`bash scripts/release.sh`）を実行します。自動で GitHub Release を作成した場合、手動で再作成する必要はありません。

## 📝 手動リリース手順（スクリプトを使わない場合）

[リリース手順](release-process.md) の「リリース前チェックリスト」「バージョニング戦略」「手動リリース手順」に従い、品質確認からタグのプッシュまでを済ませます。検証対象の浮動タグを更新した場合は、同手順の Step 8 で `actions.lock` も更新します。

### Web UI で作成する場合

以下は `v2.0.0` の例です。タグとタイトルは今回のバージョンに置き換えます。

1. [リリース作成ページ](https://github.com/jey3dayo/pr-insights-labeler/releases/new) を開きます
2. **Tag** に `v2.0.0` を選択します
3. **Target** に `main` を選択します
4. **Title** に `v2.0.0` を入力します
5. **Primary Category** に `Continuous integration` を選択します
6. **Another Category** に `Code quality` を選択します
7. **Release notes** に変更内容を記載して公開します

### CLI で作成する場合

[GitHub CLI での作成手順](release-process.md#github-cli-で作成する場合) と [リリースノートのテンプレート](../../.github/RELEASE_TEMPLATE.md) を参照してください。比較リンクには、直前の安定版タグと今回のタグを指定します。

## 🏷️ Marketplace カテゴリの選択

### 推奨カテゴリ

- **Primary Category**: `Continuous integration`
  - CI/CD ワークフロー内で利用されるアクションのためです
- **Another Category**: `Code quality`
  - PR の品質評価とレビュー支援が主な目的のためです

### その他の候補カテゴリ

- `Code review` - PR レビューの効率化を支援します
- `Monitoring` - PR メトリクスの監視に利用できます

## ✅ Marketplace 公開後の確認

リリースを作成したら、以下の3点を確認します。

1. **Marketplace での表示確認**
   - [PR Insights Labeler - GitHub Marketplace](https://github.com/marketplace/actions/pr-insights-labeler) を開き、説明やバージョンが正しく反映されているか確認します

2. **バッジの更新（任意）**

   ```markdown
   [![GitHub Marketplace](https://img.shields.io/badge/Marketplace-PR%20Insights%20Labeler-blue.svg)](https://github.com/marketplace/actions/pr-insights-labeler)
   ```

3. **動作確認**（例の `@v2` は公開したメジャーに合わせます）

   ```yaml
   # 他のリポジトリでテスト
   - uses: jey3dayo/pr-insights-labeler@v2
   ```

## 🔄 メジャーバージョンタグの管理

**重要**: GitHub Actions では、`@v2` のようにメジャーバージョンでアクションを参照する使い方が一般的です。

### `v2` タグが必要な理由

利用者は次のようにバージョンを指定してアクションを呼び出します。

```yaml
- uses: jey3dayo/pr-insights-labeler@v2      # メジャーバージョン
- uses: jey3dayo/pr-insights-labeler@v2.0.0  # 具体的なバージョン
```

マイナー・パッチリリースでは同じメジャーのタグを更新します。破壊的変更でメジャーを上げる場合は、旧タグを動かさず、新しいメジャータグ（例: `v3`）を作成します。具体的なコマンドは [手動リリース手順](release-process.md#手動リリース手順) の Step 6〜7 を参照してください。

## 📚 参考資料

- [GitHub Actions - Publishing actions in GitHub Marketplace](https://docs.github.com/en/actions/how-tos/create-and-publish-actions/publish-in-github-marketplace)
- [Semantic Versioning](https://semver.org/)
- [リリース手順](release-process.md)
