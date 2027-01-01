---
name: release
model: sonnet
description: Specialized skill for PR Insights Labeler release automation. Automates semantic versioning releases (patch/minor/major) with quality checks, changelog generation, GitHub Release creation, and template-based release notes following .github/RELEASE_TEMPLATE.md format. Trigger when users mention "release", "リリース", version numbers (e.g., "v2.1.2"), or request version bumps ("patch", "minor", "major").
---

# Release

## Overview

Automate the complete release process for PR Insights Labeler, including version bumping, quality validation, changelog generation, GitHub Release creation, and the major-version-tag update, with standardized release notes.

## Release Workflow

The automated release process follows these steps:

### 1. Pre-Release Validation

Before starting the release:

1. Check working tree status

```bash
git status
```

Ensure no uncommitted changes exist.

1. Verify current branch

```bash
git branch --show-current
```

Must be on `main` branch.

1. Pull latest changes

```bash
git pull origin main
```

Sync with remote repository. This keeps both the automated script and a manual run from tagging on top of a stale `main`.

### 2. Automated Release Script

Run `scripts/release.sh` for the automated workflow. The interactive menu, the steps the script performs, and the release checklist are defined in [自動化リリース（推奨）](../../../docs/ja/release-process.md#自動化リリース推奨); release notes follow `.github/RELEASE_TEMPLATE.md`.

`scripts/release.sh` requires an interactive terminal — it accepts no arguments or flags, and the version-type is chosen from its menu. Running it non-interactively fails at the pre-push confirmation prompt, leaving the commit and tag stuck locally. In a non-interactive session (this skill invoked by an agent), follow the "Manual / Command-Driven Release" workflow below instead.

### 3. Quality Metrics Collection

Both the script and the manual workflow collect and include:

- **Test count**: `pnpm test:vitest 2>&1 | awk '$1 == "Tests" {for(i=1;i<=NF;i++) if($(i+1)=="passed") {print $i; exit}}'`
- **ESLint status**: Verified via `pnpm lint`
- **TypeScript status**: Verified via type checking
- **Build status**: Verified via `pnpm build`

The script includes these metrics in the release notes and generates a contributors section when it finds contributors.

### 4. Release Notes Structure

Use the [release notes template](../../../.github/RELEASE_TEMPLATE.md) for headings and commit classification. The release script always emits the What's New section and omits empty subsections.

### 5. Breaking Changes Detection

The script automatically detects breaking changes from git commits:

- **BREAKING CHANGE: footer** (Conventional Commits)

  ```
  feat: new API endpoint

  BREAKING CHANGE: Removed deprecated /old-endpoint
  ```

- **! notation** (feat!, fix!, etc.)

  ```
  feat!: change default configuration format
  ```

When detected, breaking changes are prominently displayed at the top of release notes.

## Manual / Command-Driven Release

Follow these steps when `scripts/release.sh` cannot be used (non-interactive session), or to run the release step by step.

### Step 1: Version Update

```bash
# Update package.json version
jq '.version = "X.Y.Z"' package.json > package.json.tmp
mv package.json.tmp package.json
```

Also update `CHANGELOG.md`: add a new entry at the top with the release date, following Step 2 of the [manual release procedure](../../../docs/ja/release-process.md#step-2-changelogmd-を更新する). The section headings use the emoji form from `.github/RELEASE_TEMPLATE.md` and `scripts/release.sh` (`### ✨ Added`, `### 🔄 Changed`, `### 🐛 Fixed`); there is no `Other` section.

### Step 2: Quality Checks

Run the code quality and build checks in the [release checklist](../../../docs/ja/release-process.md#リリース前チェックリスト). Skip checks only with explicit approval. Stop before committing or tagging if a check fails.

### Step 3: Create Commit and Tags

Follow Steps 5–6 of the [manual release procedure](../../../docs/ja/release-process.md#手動リリース手順) to commit the version, changelog, and build output, then create the release tag and update the floating major tag. Include the changelog in the annotated release tag message.

If tag creation fails (e.g. duplicate tag), roll back the commit and restore `package.json` / `CHANGELOG.md` before retrying. To redo an existing tag, delete it first as described in [タグが既に存在する](../../../docs/ja/release-process.md#タグが既に存在する) — remote tag deletion is hard to undo, so confirm the tag name before running it.

### Step 4: Push Approval Gate

Before pushing, present the version, tags, and changes that will ship, and get explicit approval. This applies whether run via this skill or `scripts/release.sh` — both stop at the same point when push should be skipped (e.g. a `--no-push`-style manual run), so the release path used doesn't change the safety guarantee.

### Step 5: Push and Create Release

After approval, push the commit and tags as described in Step 7 of the [manual release procedure](../../../docs/ja/release-process.md#手動リリース手順). Create the release from an authenticated session using the [GitHub CLI instructions](../../../docs/ja/release-process.md#github-cli-で作成する場合).

If push fails, the commit and tag remain local. Either push manually (`git push origin main && git push origin vX.Y.Z && git push origin vX --force`) or roll back (`git reset --hard HEAD~1 && git tag -d vX.Y.Z vX`).

Under concurrent load, the `beforeAll` setup in `__tests__/release-script.test.ts` can exceed its former 20-second limit. If pre-push fails because that setup hits its current 60-second timeout, retry with `LEFTHOOK_EXCLUDE=test git push origin main`. Let all other applicable hooks run, including Prettier, ESLint, type checking, and build. Do not use `--no-verify`.

Use CI to determine the full-suite result. Before reporting the release complete, confirm that all CI checks passed on both the release commit and the actions-lock relock commit from Step 8.

### Step 6: Major Version Release Update (required, not optional)

Update the [major-version Release page](../../../docs/ja/release-process.md#メジャーバージョンの-release-ページを更新する必須) so users of the floating tag can see the current version and changes.

Generate the vX Release body in this standard format:

````markdown
# Latest vX.x Release

This is a floating tag that always points to the latest vX.x release.

## Current Version: vX.Y.Z

For detailed release notes, see: https://github.com/jey3dayo/pr-insights-labeler/releases/tag/vX.Y.Z

## Usage

```yaml
# Recommended: Use floating tag for automatic updates
- uses: jey3dayo/pr-insights-labeler@vX

# Or use specific version for stability
- uses: jey3dayo/pr-insights-labeler@vX.Y.Z
```

## What's New in vX.Y.Z

（最新バージョンの変更内容を簡潔に）

## Recent Versions

- [vX.Y.Z](URL) - YYYY-MM-DD
- [vX.Y.Z-1](URL) - YYYY-MM-DD
- [vX.Y.Z-2](URL) - YYYY-MM-DD

**Full Changelog**: <https://github.com/jey3dayo/pr-insights-labeler/compare/vPREV...vCURRENT>

````

### Step 7: Completion Report

Report the created tag, the GitHub Release URL, and what to check next (CI status, user announcement, etc).

### Step 8: Post-Release Verification

```bash
gh release view vX.Y.Z      # release was created
gh release view vX          # major-version release was updated
git tag -l "v*" | sort -V | tail -5
gh run list --branch main --limit 3
```

If the release advances the floating tag checked by `released-action-check.yml`, follow Step 8 of the [manual release procedure](../../../docs/ja/release-process.md#手動リリース手順) to relock it and push the updated lockfile.

## Options

These apply to both the manual workflow and any agent-driven invocation of this skill:

- `--dry-run`: show what version bump, doc updates, commit, tags, push, and Release creation would happen, without changing anything.
- `--no-push`: run through commit and tag creation, then stop (skip Step 5 onward). Push manually later.
- `--skip-checks`: skip Step 2's quality checks. Not recommended for a production release.
- `--force`: delete and recreate the version tag and force-push it, instead of failing on a duplicate tag.

## Changelog Generation Rules

The script follows the [release notes template](../../../.github/RELEASE_TEMPLATE.md) for Conventional Commit categories and extracts PR numbers in the form `(#123)`.

## Version Strategies

### Semantic Versioning (SemVer)

Use the [versioning strategy in the release guide](../../../docs/ja/release-process.md#バージョニング戦略) to choose a major, minor, or patch release.

### Major Version Tags

Always maintain the floating major version tag (currently `v2`; the tag verified by CI is defined in `.github/workflows/released-action-check.yml`) for GitHub Actions workflows:

```yaml
uses: jey3dayo/pr-insights-labeler@v2
```

The script moves the major version git tag (`git tag -f vX`); it does not update the GitHub Release page for that tag, and it does not run `actions-lock:relock`. Those two steps remain manual: `gh release edit vX` (Step 6 above) and `mise run actions-lock:relock` (manual workflow's Step 8).

## Troubleshooting

### Merge Conflicts

If remote has new commits, rebase onto `main` and resolve conflicts. To delete and recreate the version tag and floating major tag after the rebase, follow [タグが既に存在する](../../../docs/ja/release-process.md#タグが既に存在する) and [ロールバック手順](../../../docs/ja/release-process.md#ロールバック手順).

### CI Checks Failure

If GitHub Actions fail after release:

1. Check workflow logs
2. Fix issues in a hotfix branch
3. Create patch release (v2.1.3)

### Incorrect Release Notes

Edit release on GitHub:

```bash
gh release edit vX.Y.Z --notes "$(cat <<'EOF'
<corrected release notes>
EOF
)"
```

## Resources

This skill references:

### scripts/release.sh

Automated release script implementing the complete workflow. Execute without arguments for interactive mode.

### Key features

- Interactive release type selection
- Automatic quality checks
- Changelog generation from git commits
- Breaking changes detection
- Contributors list generation
- GitHub Release creation

### .github/RELEASE_TEMPLATE.md

Standard release notes template defining the format and structure, including
section guidelines, emoji conventions, and PR reference requirements.

**Load this reference when editing release notes manually** to ensure consistency with project standards.

### docs/ja/release-process.md

Manual release procedure walkthrough (Japanese).
