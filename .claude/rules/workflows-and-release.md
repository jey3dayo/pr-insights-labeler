---
paths:
  - ".github/workflows/**"
  - "action.yml"
  - "docs/ja/release-process.md"
  - ".claude/skills/release/SKILL.md"
  - "CHANGELOG.md"
---

# Workflows & Release Rules

## 目的と範囲

- ブランチ/PRルール、CI必須項目、リリース手順のガードレールを定義する。

## PR/ブランチ運用

- ローカル検証、必須 CI、レビュー承認は [AGENTS.md の Workflow](../../AGENTS.md#workflow) に従う。
- [PR テンプレート](../../.github/pull_request_template.md)に沿って変更内容を要約する。

## リリース

- 自動・手動リリースは[リリース手順](../../docs/ja/release-process.md)に従う。
- [Marketplace 公開手順](../../docs/ja/marketplace-release.md)に従い、公開前に権限設定を確認する。公開後は外部から設定の誤りに気づきにくい。

## Summary出力

- GitHub Actions Summary出力（`enable_summary: true`）は必須。PR分析結果をSummaryに載せる仕様を維持する。
