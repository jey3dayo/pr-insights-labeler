---
paths:
  - ".claude/**"
  - "AGENTS.md"
---

# AI Tools & Claude Rules

## 目的と範囲

- Claude Code の利用手順と挙動ルールを明確化し、コンテキスト消費を最適化する。

## 基本姿勢

- 思考は英語、出力は日本語。

## ルールファイルのスコープ

- `.claude/rules/*.md`には必ず`paths`を指定してコンテキストの初期ロードを抑制する。配列形式を使用し、braces省略のYAMLを推奨。例:  

  ```yaml
  paths:
    - "src/**/*.ts"
    - "__tests__/**/*.test.ts"
  ```

- パスレス運用は避け、必要に応じてglobを追加する。

## コマンド運用

- `/release` スキル（`.claude/skills/release/SKILL.md`）はdocsとAGENTS.mdに沿って使う。ブランチ/タグ名はテンプレートに合わせる。
- 重要な自動生成ファイル（dist/など）を更新する場合はCI/リリース手順と整合を取る。

## i18nとエラーメッセージ

- ランタイムのエラー文言はja版を正典として英訳を同期する。利用者向けドキュメント（`docs/en/`）は英語が正典。
