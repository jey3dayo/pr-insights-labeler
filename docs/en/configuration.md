# 🔧 Configuration Guide

**Audience**: Users, Developers
**Tags**: `category/action`, `audience/user`, `audience/developer`

**Languages**: English | 日本語（未翻訳）

Complete reference for all input parameters, output variables, and configuration options for PR Insights Labeler.

## Table of Contents

- [Input Parameters](#input-parameters)
  - [Basic Limits](#basic-limits)
  - [Label Settings](#label-settings)
  - [Selective Label Enabling](#selective-label-enabling)
  - [Action Settings](#action-settings)
  - [Exclusion Settings](#exclusion-settings)
  - [Directory-Based Labeling](#directory-based-labeling)
  - [Multi-language Support](#multi-language-support)
- [Label Thresholds Defaults](#label-thresholds-defaults)
- [GitHub Actions Summary Output](#github-actions-summary-output)
- [Output Variables](#output-variables)
- [Default Exclude Patterns](#default-exclude-patterns)
- [YAML Config File](#yaml-config-file)

## Input Parameters

### Basic Limits

Set these inputs under `with:` in your workflow, not in `.github/pr-labeler.yml`. Only `github_token` is required by [the action](../../action.yml). Pass it explicitly: setting an environment variable alone does not satisfy the workflow input.

| Parameter | Required | Default | Description |
| -------------------- | -------- | ------- | --------------------------------------------------------------------- |
| `github_token` | ✅ | - | GitHub token for API access (`${{ secrets.GITHUB_TOKEN }}`) |
| `file_size_limit` | ❌ | `100KB` | Maximum file size (e.g., `100KB`, `1.5MB`, `500000`) |
| `file_size_limit_enabled` | ❌ | `true` | Enable per-file size checks (set to `false` to skip size-limit violations and labels) |
| `file_lines_limit` | ❌ | `500` | Maximum lines per file (current file total lines, not diff additions) |
| `file_lines_limit_enabled` | ❌ | `true` | Enable per-file line count checks (set to `false` to skip line-limit violations and labels) |
| `pr_additions_limit` | ❌ | `5000` | Maximum added lines for entire PR (diff-based) |
| `pr_additions_limit_enabled` | ❌ | `true` | Enable PR additions checks (set to `false` to skip additions-limit violations and labels) |
| `pr_files_limit` | ❌ | `50` | Maximum number of files in PR (excluding removed files) |
| `pr_files_limit_enabled` | ❌ | `true` | Enable per-PR file count checks (set to `false` to skip file-count violations and labels) |

Use one non-negative size per file limit: a byte count or a value with a case-insensitive unit (`B`, `KB`, `MB`, `GB`). For line and file counts, use whole numbers. A value equal to the limit is allowed. Disable a check with its `*_limit_enabled` switch, not by setting the limit to zero.

### Examples

```yaml
- uses: jey3dayo/pr-insights-labeler@v2
  with:
    github_token: ${{ secrets.GITHUB_TOKEN }}
    file_size_limit: "500KB"      # 500 kilobytes
    file_lines_limit: "1000"      # 1000 lines
    pr_additions_limit_enabled: "false" # Skip additions-limit checks
    pr_files_limit: "30"          # 30 files maximum
```

### Label Settings

| Parameter | Required | Default | Description |
| ------------------------- | -------- | ------------------------ | ------------------------------------------------------ |
| `large_files_label` | ❌ | `auto/large-files` | Label for files exceeding the file size limit (line limits use `too_many_lines_label`) |
| `too_many_files_label` | ❌ | `auto/too-many-files` | Label for PRs with too many files |
| `too_many_lines_label` | ❌ | `auto/too-many-lines` | Label for files exceeding line count limits |
| `excessive_changes_label` | ❌ | `auto/excessive-changes` | Label for PRs with excessive changes (total additions) |

### Examples

```yaml
- uses: jey3dayo/pr-insights-labeler@v2
  with:
    github_token: ${{ secrets.GITHUB_TOKEN }}
    large_files_label: "violations/large-files"
    too_many_files_label: "violations/too-many-files"
    excessive_changes_label: "violations/excessive-changes"
```

### Selective Label Enabling

Control which label types are applied (unified naming: `*_enabled` and `*_thresholds`).

| Parameter | Required | Default | Description |
| ----------------------- | -------- | ------------------------------------ | --------------------------------------------------- |
| `size_enabled` | ❌ | `true` | Enable size labels (size/small, size/medium, etc.) |
| `size_thresholds` | ❌ | `{"small": 200, "medium": 500, "large": 1000, "xlarge": 3000}` | Size label thresholds (JSON, additions-based) |
| `category_enabled` | ❌ | `true` | Enable category labels (`category/tests`, `category/documentation`, etc.) |
| `risk_enabled` | ❌ | `true` | Enable risk labels (risk/high, risk/medium) |

### Examples

```yaml
# Default: Size, category, and risk labels enabled
- uses: jey3dayo/pr-insights-labeler@v2
  with:
    github_token: ${{ secrets.GITHUB_TOKEN }}

# Custom thresholds with selective enabling
- uses: jey3dayo/pr-insights-labeler@v2
  with:
    github_token: ${{ secrets.GITHUB_TOKEN }}
    size_enabled: "true"
    size_thresholds: '{"small": 50, "medium": 200, "large": 500, "xlarge": 1500}'
    category_enabled: "false"
    risk_enabled: "true"
```

### Action Settings

| Parameter | Required | Default | Description |
| ------------------------ | -------- | ------- | ----------------------------------------------------------------------------------------------------------------- |
| `pr_number` | ❌ | `""` | PR number to analyze on a manual `workflow_dispatch` run. Other events take the PR number from the event payload. The workflow must check out that PR's head before running the action. See the [manual workflow example](advanced-usage.md#manual-pr-analysis) |
| `skip_draft_pr` | ❌ | `true` | Skip check for draft PRs |
| `comment_on_pr` | ❌ | `auto` | Comment on PR (`auto`/`always`/`never`) |
| `enable_summary` | ❌ | `true` | Write PR metrics to GitHub Actions Summary |
| `fail_on_large_files` | ❌ | `""` | Fail workflow if large files are detected (labeled with `large_files_label` or `too_many_lines_label`) |
| `fail_on_too_many_files` | ❌ | `""` | Fail workflow if too many files are detected (labeled with `too_many_files_label`) |
| `fail_on_pr_size` | ❌ | `""` | Fail workflow if the PR size category meets or exceeds this threshold (`small`/`medium`/`large`/`xlarge`/`xxlarge`, empty string to disable) |

`fail_on_large_files` and `fail_on_too_many_files` accept `true`, `1`, `yes`, and `on` to enable failure, or `false`, `0`, `no`, and `off` to disable it. Values are case-insensitive and surrounding whitespace is ignored. An omitted or blank value disables the check. Any other value causes a configuration error at startup.

With `comment_on_pr: "auto"`, the action posts or updates a comment for violations or failed gates and removes its comment when both clear. Use `"always"` for a report on every analyzed PR, or `"never"` to skip comment management. Neither setting controls the job summary. To avoid both comment and label changes, use [Summary Only Mode](advanced-usage.md#summary-only-mode).

### Label-Based Workflow Failure Control

These parameters control workflow failures based on applied labels or actual violations.

When a quality gate fails, the PR comment and GitHub Actions Job Summary show which `fail_on_*` setting triggered the failure, along with the measured value and threshold or the matching label. `comment_on_pr: "auto"` posts the reason even when no analysis violations were detected. `comment_on_pr: "never"` suppresses the comment, and `enable_summary: "false"` suppresses the Summary. In a dry run, only the enabled Summary shows the reason.

```yaml
# Pattern 1: Strict file size checking
- uses: jey3dayo/pr-insights-labeler@v2
  with:
    github_token: ${{ secrets.GITHUB_TOKEN }}
    fail_on_large_files: "true"

# Pattern 2: Strict file count checking
- uses: jey3dayo/pr-insights-labeler@v2
  with:
    github_token: ${{ secrets.GITHUB_TOKEN }}
    fail_on_too_many_files: "true"

# Pattern 3: Fail if PR size is "large" or above
- uses: jey3dayo/pr-insights-labeler@v2
  with:
    github_token: ${{ secrets.GITHUB_TOKEN }}
    fail_on_pr_size: "large"

# Pattern 4: Combined strict mode
- uses: jey3dayo/pr-insights-labeler@v2
  with:
    github_token: ${{ secrets.GITHUB_TOKEN }}
    fail_on_large_files: "true"
    fail_on_too_many_files: "true"
    fail_on_pr_size: "xlarge"
    size_enabled: "true"
```

**Note:** `fail_on_pr_size` requires `size_enabled: "true"` — the input is validated at startup (`src/input/input-normalizer.ts` rejects the combination otherwise). The size category is taken from the applied size label when present, and otherwise calculated from the total additions. When `pr_additions_limit_enabled` is `"true"`, exceeding `pr_additions_limit` also fails the workflow under this setting.

### Exclusion Settings

Use `minimatch` globs. The parser trims entries, ignores blank entries and those starting with `#`, and removes duplicates. See [monorepo exclusions](advanced-usage.md#monorepo-exclusions).

| Parameter | Required | Default | Description |
| ----------------------------- | -------- | ------- | ---------------------------------------------------------------- |
| `additional_exclude_patterns` | ❌ | `""` | Additional file patterns to exclude (comma or newline separated) |
| `use_default_excludes` | ❌ | `true` | Use default exclude patterns (node_modules, dist, etc.) |

### Examples

```yaml
- uses: jey3dayo/pr-insights-labeler@v2
  with:
    github_token: ${{ secrets.GITHUB_TOKEN }}
    additional_exclude_patterns: |
      **/*.generated.ts
      **/*.gen.go
      coverage/**
    use_default_excludes: "true"
```

### Directory-Based Labeling

| Parameter | Required | Default | Description |
| ------------------------------- | -------- | ------------------------------- | --------------------------------------------------- |
| `enable_directory_labeling` | ❌ | `true` | Enable Directory-Based Labeling feature |
| `directory_labeler_config_path` | ❌ | `.github/directory-labeler.yml` | Path to directory labeler configuration file |
| `max_labels` | ❌ | `10` | Maximum number of labels to apply (0 for unlimited) |

Directory-Based Labeling is enabled by default. Set `enable_directory_labeling: "false"` if you prefer to opt out.

Under `pull_request_target` and `workflow_dispatch`, the action reads `directory_labeler_config_path` as a repository-relative path through the GitHub API. It uses the PR's base commit or the repository's default branch if the base SHA is unavailable. Use a file committed at that ref. Under `pull_request`, the action reads the path from the local checkout. If the configuration cannot be loaded, the action skips directory labeling.

### Example

```yaml
- uses: jey3dayo/pr-insights-labeler@v2
  with:
    github_token: ${{ secrets.GITHUB_TOKEN }}
    enable_directory_labeling: true  # Enabled by default; set to "false" to opt out
    directory_labeler_config_path: ".github/directory-labeler.yml"
    max_labels: 5
```

See [Advanced Usage Guide](advanced-usage.md#directory-based-labeling) for `.github/directory-labeler.yml` configuration.

### Multi-language Support

| Parameter | Required | Default | Description |
| ---------- | -------- | ------- | --------------------------------------------------- |
| `language` | ❌ | `— (see priority)` | Language for output messages (en, ja, en-US, ja-JP). Follows priority chain below |

### Example

```yaml
- uses: jey3dayo/pr-insights-labeler@v2
  with:
    github_token: ${{ secrets.GITHUB_TOKEN }}
  env:
    LANGUAGE: ja  # Step 3 fallback when workflow input & config are omitted
```

### Language Decision Priority

1. `language` input value passed in the workflow (`with:` block)
2. `language` field in `.github/pr-labeler.yml`
3. Environment variables (`LANGUAGE`, or `LANG` if `LANGUAGE` is unset)
4. Default fallback: English (`en`)

See [Advanced Usage Guide](advanced-usage.md#multi-language-support) for detailed configuration.

## Label Thresholds Defaults

### Size Labels (`size_thresholds`)

### Default thresholds

```json
{
  "small": 200,
  "medium": 500,
  "large": 1000,
  "xlarge": 3000
}
```

### Label application rules

- `size/small`: additions < 200
- `size/medium`: 200 ≤ additions < 500
- `size/large`: 500 ≤ additions < 1000
- `size/xlarge`: 1000 ≤ additions < 3000
- `size/xxlarge`: additions ≥ 3000

### Customization

Pass `size_thresholds` as a JSON string under `with:`. Supply all four keys as non-negative numbers in strictly increasing order: `small < medium < large < xlarge`. The last value starts the `xxlarge` range; there is no separate `xxlarge` threshold.

```yaml
size_thresholds: '{"small": 50, "medium": 200, "large": 500, "xlarge": 1500}'
```

### Risk Labels

Risk labels assess the potential impact and safety of PR changes. The evaluation considers:

1. **CI Status** (when available and enabled)
2. File Change Patterns
3. Commit Message Analysis

#### Label Application Rules

**`risk/high`** is applied when:

- A monitored CI check failed (tests, type-check, build, or lint)
- A file matches `core_paths` (default `src/**`), `high_if_no_tests_for_core` is enabled, and the PR changes no recognized test files. Recognized test files include paths under `tests/` or `__tests__/` and `.test` or `.spec` files ending in `.ts`, `.tsx`, `.js`, or `.jsx`.

**`risk/medium`** is applied when:

- Configuration files changed
  - `.github/workflows/**` (CI/CD pipeline changes)
  - `package.json` (dependency changes)
  - `tsconfig.json` (TypeScript configuration)
  - Any file matching `config_files` patterns

#### No risk label

- When `risk.use_ci_status` is enabled, refactoring with reported success for all four monitored CI check types takes precedence over path-based risk rules.
  - Detected by commit messages starting with `refactor:` or `refactor(`
- Changes that match no risk rule, such as documentation-only or test-only changes outside `config_files` when monitored CI checks do not fail.

#### Default Risk Configuration

```yaml
risk:
  enabled: true                    # Enable risk assessment
  high_if_no_tests_for_core: true  # Require tests for core changes
  use_ci_status: true              # Consider CI check results
  core_paths:
    - "src/**"
  config_files:
    - ".github/workflows/**"
    - "package.json"
    - "tsconfig.json"
```

#### FAQ: Why Does My PR Get `risk/medium`?

### Q: I only changed `.github/workflows/ci.yml`. Why `risk/medium`?

**A:** CI/CD workflow changes are inherently risky because they affect the entire build and deployment pipeline. Even small syntax errors can break builds or deployments for all developers.

### Q: Can I customize which files trigger `risk/medium`?

**A:** Yes, customize via `.github/pr-labeler.yml`:

```yaml
risk:
  config_files:
    - ".github/workflows/**"
    - "package.json"
    - "tsconfig.json"
    - "Dockerfile"           # Add custom patterns
    - "docker-compose.yml"
```

### Q: How do I avoid `risk/high` for new features?

**A:** Add a recognized test file in the same PR to avoid the core-without-tests rule. A monitored CI failure can still trigger `risk/high`.

```yaml
files:
  - src/features/new-feature.ts      # New feature
  - src/features/new-feature.test.ts # Test file added ✅
```

## GitHub Actions Summary Output

This action writes analysis results to the GitHub Actions workflow summary page in Markdown format.

### Display Content

- 📊 **Basic Metrics**: Total additions, file count, and excluded files
- ⚠️ **Violations**: Counts of files exceeding size or line limits, plus notices when the PR exceeds its total additions or file count limit
- 📈 **Large Files List**: Top 100 files (sorted by size)
- 🕐 **Analysis Time**: Timestamp in UTC

### Size Limits and Behavior

GitHub Actions job summaries have the following limits:

- **Maximum Size**: 1 MiB (1,048,576 bytes) / step
- **On Overflow**: Summary upload fails and an error annotation is created (does not affect step/job status)
- **Display Limit**: Maximum 20 step summaries displayed per job

For large PRs (thousands of lines, hundreds of files), consider disabling or limiting summary output:

```yaml
- uses: jey3dayo/pr-insights-labeler@v2
  with:
    github_token: ${{ secrets.GITHUB_TOKEN }}
    enable_summary: "false"  # Disable summary output
```

## Output Variables

| Variable | Type | Description | Example |
| -------------------- | ------ | ----------------------------------------- | ----------------------------------------------------- |
| `large_files` | string | JSON array of files exceeding the file size limit | `[]` |
| `pr_additions` | string | Total lines added in PR (files excluded by patterns, binary files, and files that failed analysis are not counted; files skipped by the file-count limit are counted) | `"150"` |
| `pr_files` | string | Total number of files (excluding removed) | `"10"` |
| `exceeds_file_size` | string | Whether any file exceeds size limit | `"true"` / `"false"` |
| `exceeds_file_lines` | string | Whether any file exceeds line limit | `"true"` / `"false"` |
| `exceeds_additions` | string | Whether PR exceeds total additions limit | `"true"` / `"false"` |
| `exceeds_file_count` | string | Whether PR exceeds file count limit | `"true"` / `"false"` |
| `has_violations` | string | Whether analysis detected a file size, file line count, PR additions, or PR file count violation | `"true"` / `"false"` |

Read outputs as strings. Compare a flag with `'true'` rather than testing the string for truthiness. `has_violations` is the logical OR of the four `exceeds_*` flags, not the result of the [workflow failure rules](#label-based-workflow-failure-control).

`large_files` contains **size violations only**. Both `actualValue` and `limit` are in bytes. A file over the line limit alone sets `exceeds_file_lines` but does not appear in this array.

```json
[
  {
    "file": "src/large.ts",
    "actualValue": 2000000,
    "limit": 1000000,
    "violationType": "size",
    "severity": "critical"
  }
]
```

### Usage Example

```yaml
- uses: jey3dayo/pr-insights-labeler@v2
  id: pr-check
  with:
    github_token: ${{ secrets.GITHUB_TOKEN }}

- name: Use outputs
  run: |
    echo "PR Additions: ${{ steps.pr-check.outputs.pr_additions }}"
    echo "Has Violations: ${{ steps.pr-check.outputs.has_violations }}"

- name: List oversized files
  if: steps.pr-check.outputs.exceeds_file_size == 'true'
  env:
    LARGE_FILES: ${{ steps.pr-check.outputs.large_files }}
  run: jq '.[] | {file, actualValue, limit}' <<< "$LARGE_FILES"
  shell: bash
```

## Default Exclude Patterns

The following files are automatically excluded from analysis:

- **Lock files**: `package-lock.json`, `yarn.lock`, `pnpm-lock.yaml`, `Cargo.lock`, `Gemfile.lock`, `composer.lock`, `poetry.lock`, `*.lock`, `*.lock.yaml`, `*.lock.json`, `*.lock.hcl`, `*.lockfile`, `npm-shrinkwrap.json`, `go.sum`, `Package.resolved`, `Cartfile.resolved`, `pylock.toml`, `pylock.+([!.]).toml` (PEP 751 named variants, a single non-dot segment), `gems.locked`, `conda-lock.yml`, `cabal.project.freeze`, `maven_install.json`
- **Yarn Berry generated artifacts**: `.pnp.*`, `.yarn/cache/**`, `.yarn/unplugged/**`, `.yarn/install-state.gz`, `.yarn/releases/**`, `.yarn/plugins/**`, `.yarn/sdks/**` (hand-authored `.yarn/patches/**`, `.yarn/versions/**` and `.yarnrc.yml` remain in scope)
- **Dependencies**: `node_modules/**`, `vendor/**`, `.bundle/**`
- **Build artifacts**: `dist/**`, `build/**`, `.next/**`, `out/**`, `target/**`
- **Minified files**: `*.min.js`, `*.min.css`, `*.bundle.js`
- **Source maps**: `*.map`
- **Binary files**: Images (`.png`, `.jpg`, `.gif`, etc.), videos, and executables are detected separately. Some executable extensions, such as `.exe`, also match the default exclusion patterns
- **Cache**: `.cache/**`, `.turbo/**`, `.parcel-cache/**`
- **Generated files**: `*.generated.*`, `*.gen.ts`, `*.gen.js`
- **Test files**: `**/__tests__/**`, `**/*.test.ts`, `**/*.spec.ts`, and snapshots (`**/__snapshots__/**`, `**/*.snap`)
- **Test coverage**: `coverage/**`, `.nyc_output/**`
- **IDE/Editor**: `.vscode/**`, `.idea/**`
- **Spec-driven metadata**: `.claude/**`, `.codex/**`, `.kiro/**`, `.agents/**`
- **Documentation**: `docs/**`, `documentation/**`, `CHANGELOG.md`, `TODO.md`, `todo.txt`, `done.txt`
- **Environment files**: `.env`, `.env.*` (with `!.env.example` and `!.env.template` re-included)

**Complete list**: See [default-excludes.ts](../../src/configs/default-excludes.ts) for the full default exclude patterns.

**Note:** You can disable default excludes with `use_default_excludes: "false"` if needed.

## YAML Config File

You can customize PR Insights Labeler behavior by creating `.github/pr-labeler.yml`.

The action always uses workflow inputs for the size, category, and risk enable flags and for label thresholds. Use the [`size_thresholds` input](#size-labels-size_thresholds) to change label thresholds. This file defines settings such as categories, risk paths, label policies, additional exclusions, the summary title, runtime options, and the language used when the `language` input is omitted. Directory labeling uses a separate file, `.github/directory-labeler.yml` by default.

When a YAML field has the wrong type, the action warns with the field path and expected type, uses the default for that field, and keeps other valid settings. If a threshold default conflicts with a neighboring threshold, that neighbor also uses its default to keep thresholds in ascending order. The action skips unusable category rules and uses the built-in categories if every supplied rule is malformed. An explicitly empty category list disables category rules.

### File Structure

See the [Category Guide](categories.md) for detailed information about default categories and custom category creation.

```yaml
# .github/pr-labeler.yml

# Language setting (optional)
language: ja  # 'en' or 'ja'. Applies when workflow input is omitted; still falls back to env/default

# Category label settings
categories:
  - label: "category/tests"
    patterns:
      - "__tests__/**"
      - "**/*.test.ts"
      - "**/*.test.tsx"
    display_name:
      en: "Test Files"
      ja: "テストファイル"

  - label: "category/ci-cd"
    patterns:
      - ".github/workflows/**"
    display_name:
      en: "CI/CD"
      ja: "CI/CD"

  - label: "category/documentation"
    patterns:
      - "docs/**"
      - "**/*.md"
    display_name:
      en: "Documentation"
      ja: "ドキュメント"

  - label: "category/backend"  # Custom category
    patterns:
      - "src/api/**"
      - "src/services/**"
    display_name:
      en: "Backend"
      ja: "バックエンド"

# Risk assessment settings
risk:
  high_if_no_tests_for_core: true
  core_paths:
    - "src/**"
  config_files:
    - ".github/workflows/**"
    - "package.json"
    - "tsconfig.json"

# Label operation settings
labels:
  namespace_policies:
    "size/*": replace      # Size labels are exclusive (uniqueness guaranteed)
    "category/*": additive # Category labels are additive (multiple allowed)
    "risk/*": replace      # Risk labels are exclusive

# Runtime settings
runtime:
  fail_on_error: false  # Continue workflow on error
  dry_run: false
```

Set `runtime.dry_run: true` in `.github/pr-labeler.yml` to preview label decisions without changing the repository. The action skips label creation, addition, and removal for both built-in and directory labels. It also skips creating, updating, and deleting PR comments, regardless of `comment_on_pr`. With `enable_summary: "true"`, the [Summary](advanced-usage.md#summary-only-mode) shows the planned labels and reasons. Analysis, outputs, and failure checks still run.

Use the YAML booleans `true` and `false` for `runtime.dry_run`. A value of the wrong type, including `"true"` or `"false"`, triggers a warning and enables dry run. Omitting the field allows writes by default.

`labels.create_missing` controls how missing repository labels are handled. With `true` (the default), the directory-labeling step creates missing labels with the default color and description, while the built-in labeling step passes label names directly to GitHub. With `false`, missing labels are skipped without calling the label creation API in both labeling paths. See [Label Auto-Creation](labeling-rules.md#label-auto-creation) for details.

### Display Name Priority

See [category display names](categories.md#display_name) for language fallback and validation. `display_name` never changes the `label` sent to GitHub.

### Configuration Without File

PR Insights Labeler works immediately with default settings even without `.github/pr-labeler.yml`.

---

## Related Documentation

- [Advanced Usage Guide](advanced-usage.md) - Real-world examples and advanced configurations
- [Troubleshooting Guide](troubleshooting.md) - Common issues and solutions
- [Main README](../../README.md) - Quick start and overview
