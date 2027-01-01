# 🚀 Advanced Usage Guide

**Audience**: Developers, Maintainers
**Tags**: `category/action`, `audience/developer`, `audience/user`

**Languages**: English | [日本語](../ja/advanced-usage.md)

Real-world examples and advanced configurations for PR Insights Labeler.

## Table of Contents

- [Fork PR Handling](#fork-pr-handling)
- [Manual PR Analysis](#manual-pr-analysis)
- [Conditional Execution](#conditional-execution)
- [Monorepo exclusions](#monorepo-exclusions)
- [Notifications and merge checks](#notifications-and-merge-checks)
- [Strict Mode](#strict-mode)
- [Summary Only Mode](#summary-only-mode)
- [Selective Label Enabling](#selective-label-enabling)
- [PR Insights Labeler YAML Configuration](#pr-insights-labeler-yaml-configuration)
- [Directory-Based Labeling](#directory-based-labeling)
- [Multi-language Support](#multi-language-support)

For a first run, pass only `github_token` in the [basic workflow](../../README.md). Prefer the job's `GITHUB_TOKEN` to a personal token. Grant `contents: read` for checkout and only the write permissions needed for labels and comments. The [default limits](configuration.md#basic-limits) report violations without failing the step. Use [Summary Only Mode](#summary-only-mode) to preview results without writing to the PR.

## Fork PR Handling

When handling PRs from forks, permissions are restricted. Use the `pull_request_target` event for proper access.

### Security Considerations

⚠️ **Important**: `pull_request_target` runs in the context of the base repository, granting write permissions. Only use this event when necessary and ensure you understand the security implications.

- **Risk**: Malicious code in fork PRs could access secrets
- **Mitigation**: This action reads the PR head as data to compute metrics — file size via `fs.stat`, line count by streaming the file with `node:fs` `createReadStream` (no external `wc` command) — and applies labels; no step in the example workflows executes PR scripts, package hooks, or PR-supplied configuration
- **Best Practice**: Review fork PRs before approving workflows

#### Check out the base repository, then the PR head for analysis

Under `pull_request_target`, local diff computation needs both the base and head commits — and the merge-base between them — in the checked-out object database. The default `actions/checkout` (`fetch-depth: 1`) does not have this history, and `fetch-depth: 0` only guarantees the full history of the **checkout's own remote**: with the base repository as origin (the safe default), that still excludes the fork's head commit, which lives outside any branch ref. So the fork head must be fetched explicitly. When the required history isn't available, this action falls back to computing the diff via the GitHub API instead of failing outright.

```yaml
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
```

The head SHA is passed to `git fetch`/`git checkout`, never to `actions/checkout` itself — `actions/checkout`'s own `pull_request_target` safeguards (such as `allow-unsafe-pr-checkout` in recent releases, which by default refuses to check out a fork head under this event) apply to what you pass to the `checkout` action, not to a plain `git checkout` run afterward. Never execute code from the fetched head in this privileged job.

This step only analyzes the head SHA recorded in the `pull_request_target` event payload, never a live ref. `refs/pull/${PR_NUMBER}/head` is mutable: if the PR is updated after this run was queued, the fetched commit will no longer match `HEAD_SHA`, and the step deliberately fails rather than checking out the wrong revision. This is self-healing — the `synchronize` run triggered by that update analyzes the new head.

**Do not put `continue-on-error` on this step.** If the checkout fails but the job continues anyway, analysis runs against the base checkout instead of the PR head — the GitHub API diff fallback still works, but anything that reads local file content (such as line counts) is computed from the base revision, not the PR's actual changes.

As a second line of defense, the action itself verifies under `pull_request_target` that the local `HEAD` matches the event's head SHA before analyzing anything; on a mismatch it fails outright instead of producing labels for the wrong revision.

Policy configuration is handled separately from analysis content: whenever the event is `pull_request_target`, both `.github/pr-labeler.yml` and `.github/directory-labeler.yml` are read from the base ref (falling back to the default branch) via the GitHub API, regardless of what the local checkout contains. One consequence: a fork PR that edits either file will not preview its new configuration — the base configuration is applied instead. Under the plain `pull_request` event, `.github/pr-labeler.yml` is read from the head ref via the GitHub API and `.github/directory-labeler.yml` is read from the local checkout, so same-repository PRs can still preview configuration changes.

### Example Configuration

```yaml
name: PR Check (Fork-friendly)

on:
  pull_request_target:
    types: [opened, synchronize, reopened]

jobs:
  check:
    runs-on: ubuntu-latest

    permissions:
      pull-requests: write  # Label management
      issues: write         # Comment posting
      contents: read        # File reading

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

### When to Use

- ✅ Open source projects accepting external contributions
- ✅ Public repositories with fork PRs
- ❌ Private repositories (use `pull_request` event instead)

## Manual PR Analysis

Save this workflow on the repository's default branch. In the **Actions** tab, select **Analyze a PR**, choose **Run workflow**, and enter the PR number. [GitHub workflow dispatch reference](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#onworkflow_dispatch)

```yaml
name: Analyze a PR

on:
  workflow_dispatch:
    inputs:
      pr_number:
        description: PR number to analyze
        required: true
        type: number

jobs:
  analyze:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      pull-requests: write
      issues: write
    steps:
      - uses: actions/checkout@v7
        with:
          ref: refs/pull/${{ inputs.pr_number }}/head
          fetch-depth: 0
          persist-credentials: false
      - uses: jey3dayo/pr-insights-labeler@v2
        with:
          github_token: ${{ secrets.GITHUB_TOKEN }}
          pr_number: ${{ inputs.pr_number }}
```

The action fetches the PR by number, verifies that the checkout matches its head SHA, and loads policy files from the PR's base ref. If the PR head changes between checkout and verification, start a new manual run.

## Conditional Execution

Run PR Insights Labeler only when specific files or paths change.

### Skip Specific Files

```yaml
name: PR Check

on:
  pull_request:
    # Run only for these paths
    paths:
      - 'src/**'
      - '!src/**/*.test.ts'  # Exclude test files

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7

      - uses: jey3dayo/pr-insights-labeler@v2
        with:
          github_token: ${{ secrets.GITHUB_TOKEN }}
          # Add additional patterns to exclude
          additional_exclude_patterns: |
            **/*.generated.ts
            **/*.min.js
```

### Skip by Label

Skip PR Insights Labeler if specific labels are present:

```yaml
name: PR Check

on:
  pull_request:
    types: [opened, synchronize, reopened]

jobs:
  check:
    runs-on: ubuntu-latest
    # Skip if PR has "skip-check" label
    if: "!contains(github.event.pull_request.labels.*.name, 'skip-check')"

    steps:
      - uses: actions/checkout@v7

      - uses: jey3dayo/pr-insights-labeler@v2
        with:
          github_token: ${{ secrets.GITHUB_TOKEN }}
```

### Skip by Branch

Skip specific branches:

```yaml
name: PR Check

on:
  pull_request:
    types: [opened, synchronize, reopened]

jobs:
  check:
    runs-on: ubuntu-latest
    # Skip for release branches
    if: "!startsWith(github.head_ref, 'release/')"

    steps:
      - uses: actions/checkout@v7

      - uses: jey3dayo/pr-insights-labeler@v2
        with:
          github_token: ${{ secrets.GITHUB_TOKEN }}
```

## Monorepo exclusions

To skip generated files without skipping an entire package, scope each [exclusion](configuration.md#exclusion-settings) to its path. Replace `<reviewed-ref>` with the action ref approved for your repository.

```yaml
- uses: jey3dayo/pr-insights-labeler@<reviewed-ref>
  with:
    github_token: ${{ secrets.GITHUB_TOKEN }}
    additional_exclude_patterns: |
      # Package-specific artifacts
      packages/project-a/generated/**
      packages/project-b/migrations/**
      # Shared test data
      **/fixtures/**
      **/__mocks__/**
```

## Notifications and merge checks

Start with the [output example](configuration.md#usage-example) (`id: pr-check`). Append either or both steps below in the same job. Leave `fail_on_*` unset so that a built-in failure does not skip the notification.

### Notify Slack

For a trusted `pull_request` workflow on a Linux runner with `jq` and `curl`, store the incoming webhook as the `SLACK_WEBHOOK_URL` secret. The step skips delivery when the secret is unavailable. Do not expose secrets to fork code to enable notifications.

```yaml
- name: Notify Slack on violations
  if: steps.pr-check.outputs.has_violations == 'true'
  shell: bash
  env:
    WEBHOOK: ${{ secrets.SLACK_WEBHOOK_URL }}
    PR_NUMBER: ${{ github.event.pull_request.number }}
    ADDITIONS: ${{ steps.pr-check.outputs.pr_additions }}
    FILES: ${{ steps.pr-check.outputs.pr_files }}
  run: |
    if [[ -z "$WEBHOOK" ]]; then exit 0; fi
    jq -n --arg text "PR #$PR_NUMBER exceeds limits: $ADDITIONS additions, $FILES files" '{text: $text}' |
      curl --fail --silent --show-error -H 'Content-Type: application/json' --data-binary @- "$WEBHOOK"
```

### Block only oversized files

Use `exceeds_file_size` to ignore line-only violations, or `has_violations` to block on any of the four limits. Make this job a required check on the target branch to prevent merging on failure.

```yaml
- name: Require smaller files
  if: steps.pr-check.outputs.exceeds_file_size == 'true'
  run: |
    echo "::error::A file exceeds the byte limit"
    exit 1
```

## Strict Mode

Fail the workflow if violations are detected. Useful for enforcing code quality standards.

### Example: Fail on Large Files

```yaml
name: PR Check (Strict)

on:
  pull_request:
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

      - uses: jey3dayo/pr-insights-labeler@v2
        with:
          github_token: ${{ secrets.GITHUB_TOKEN }}
          file_size_limit: "100KB"
          file_lines_limit: "300"
          pr_additions_limit: "500"
          fail_on_large_files: "true"       # Fail if files exceed limits
          fail_on_too_many_files: "true"    # Fail if too many files
          fail_on_pr_size: "large"          # Fail if PR size >= "large"
          size_enabled: "true"              # Required for fail_on_pr_size
          comment_on_pr: "always"           # Always comment on violations
```

### Strict Mode Use Cases

- ✅ Mission-critical codebases requiring review for large changes
- ✅ Enforcing PR size limits
- ✅ Preventing accidental commits of large files
- ❌ Open source projects (may discourage contributions)

## Summary Only Mode

Use GitHub Actions Summary to review the analysis while skipping updates to PR labels and comments.

### Example: Read-Only Analysis

For a `pull_request` workflow, add this setting to `.github/pr-labeler.yml` on the PR's head ref. For `pull_request_target` and `workflow_dispatch`, the action reads the configuration from the PR's base commit, or from the default branch if the base SHA is unavailable.

```yaml
runtime:
  dry_run: true
```

The Summary shows which labels the action selected and why, including directory labels. A dry run leaves existing labels and comments untouched, even with `comment_on_pr: "always"`. Keep workflow permissions read-only so the token cannot write to the PR if the configuration file is missing or invalid.

```yaml
name: PR Analysis (Summary Only)

on:
  pull_request:
    types: [opened, synchronize, reopened, ready_for_review]

jobs:
  analyze:
    runs-on: ubuntu-latest

    permissions:
      contents: read
      pull-requests: read

    steps:
      - uses: actions/checkout@v7

      - uses: jey3dayo/pr-insights-labeler@v2
        with:
          github_token: ${{ secrets.GITHUB_TOKEN }}

          enable_directory_labeling: "true"
          enable_summary: "true"
```

### When to Use

- ✅ Repositories without `pull-requests: write` permission
- ✅ Fork PRs where label application is not possible
- ✅ Internal analytics without affecting PR workflow

## Selective Label Enabling

The action enables size, category, and risk labels by default. See the [configuration inputs and examples](configuration.md#selective-label-enabling) for disabling individual label types and setting custom size thresholds.

## PR Insights Labeler YAML Configuration

See the [Configuration Guide](configuration.md#yaml-config-file) for repository-wide defaults in `.github/pr-labeler.yml` and the [Category Guide](categories.md) for category rules. Set size label thresholds through the [`size_thresholds` workflow input](configuration.md#size-labels-size_thresholds).

## Directory-Based Labeling

Automatically apply labels based on changed file paths using glob patterns.

### Feature Overview

- **Path-Based Mapping**: Automatically determine labels from directory patterns (glob)
- **Priority Control**: Flexible control via priority, longest match, definition order
- **Namespace Policy**: Conflict resolution with exclusive (replace) / additive (add)
- **Default-On**: Enabled by default and requires a directory-labeler configuration file. To opt out, set `enable_directory_labeling: "false"`.
- **Label Creation**: The action can create missing directory labels during application. Set `labels.create_missing: false` to skip missing labels instead. [Label Auto-Creation](labeling-rules.md#label-auto-creation)

### Configuring the Feature

```yaml
name: PR Check

on:
  pull_request:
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

      - uses: jey3dayo/pr-insights-labeler@v2
        with:
          github_token: ${{ secrets.GITHUB_TOKEN }}
          enable_directory_labeling: true  # Enabled by default; set to "false" to opt out
```

### Configuration File

Create `.github/directory-labeler.yml` to define directory rules. If the file is absent, the action skips directory labels and still applies [category labels](categories.md) when enabled.

```yaml
version: 1

rules:
  # Frontend changes
  - label: 'area:frontend'
    include:
      - 'src/components/**'
      - 'src/pages/**'
      - '**/*.tsx'
    exclude:
      - '**/__tests__/**'
      - '**/*.test.tsx'
    priority: 20

  # Backend changes
  - label: 'area:backend'
    include:
      - 'src/api/**'
      - 'src/services/**'
      - 'src/controllers/**'
    priority: 20

  # Database changes
  - label: 'area:database'
    include:
      - 'src/models/**'
      - 'src/migrations/**'
      - '**/*.sql'
    priority: 30  # Higher priority

  # Documentation changes
  - label: 'scope:documentation'
    include:
      - 'docs/**'
      - '**/*.md'
    priority: 10

# Namespace policies
namespaces:
  exclusive: ['area']  # Only one 'area:*' label
  additive: ['scope']  # Multiple 'scope:*' labels allowed
```

### Advanced Configuration

```yaml
version: 1

rules:
  # High-priority critical files
  - label: 'priority:critical'
    include:
      - 'src/core/**'
      - 'src/auth/**'
    priority: 100  # Highest priority

  # Language-specific labels
  - label: 'lang:typescript'
    include:
      - '**/*.ts'
      - '**/*.tsx'
    exclude:
      - '**/*.d.ts'  # Exclude type definitions

  - label: 'lang:python'
    include:
      - '**/*.py'

  # Multiple conditions with exclusions
  - label: 'scope:testing'
    include:
      - '__tests__/**'
      - '**/*.test.*'
      - '**/*.spec.*'
    exclude:
      - '**/fixtures/**'  # Exclude test fixtures

namespaces:
  exclusive: ['area', 'priority']
  additive: ['lang', 'scope']
```

### Priority and Matching Rules

1. **Priority** (higher number = higher priority)
2. **Longest Match** (more specific paths win)
3. **Definition Order** (first in file wins if tied)

### Example

```yaml
rules:
  - label: 'area:frontend'  # Priority 20
    include: ['src/**']
    priority: 20

  - label: 'area:backend'   # Priority 20, but more specific
    include: ['src/api/**']
    priority: 20
```

For `src/api/users.ts`:

- Both rules match
- `area:backend` wins (longest match)

### See Also

- [Configuration Guide - Directory-Based Labeling](configuration.md#directory-based-labeling)
- [`.github/directory-labeler.yml.example`](../../.github/directory-labeler.yml.example)

## Multi-language Support

PR Insights Labeler supports English and Japanese output for GitHub Actions Summary, error messages, logs, and PR comments.

### Language Configuration Methods

Localization resolves through the priority chain described in the [Configuration Guide](configuration.md#multi-language-support). Configure the level that fits your workflow:

```yaml
# Override per workflow run (highest priority)
- uses: jey3dayo/pr-insights-labeler@v2
  with:
    github_token: ${{ secrets.GITHUB_TOKEN }}
    language: ja
```

For a repository default, set `language: ja` in `.github/pr-labeler.yml`. See [category display names](categories.md#display_name) to customize translations without renaming labels.

For the environment fallback, see the [`LANGUAGE` example](configuration.md#multi-language-support).

### Supported Languages

- **English**: `en`, `en-US`, `en-GB`
- **Japanese**: `ja`, `ja-JP`

### What's Translated

- ✅ GitHub Actions Summary output
- ✅ Error messages and warnings
- ✅ PR comments (if enabled)
- ✅ Log messages
- ❌ Label identifiers sent to the GitHub API

---

## Related Documentation

- [Configuration Guide](configuration.md) - Complete input parameters reference
- [Troubleshooting Guide](troubleshooting.md) - Common issues and solutions
- [Main README](../../README.md) - Quick start and overview
