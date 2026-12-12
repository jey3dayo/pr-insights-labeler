# 🏷️ Labeling Rules Quick Reference

**Audience**: Developers, Contributors
**Tags**: `category/documentation`, `audience/developer`, `audience/contributor`

**Languages**: English | [日本語](../ja/labeling-rules.md)

This guide summarizes how PR Insights Labeler assigns each label family. Use it as the first place to check what will be applied to a pull request.

## Label Families

| Family            | Label Prefix   | What It Explains                                      |
| ----------------- | -------------- | ----------------------------------------------------- |
| Size              | `size/*`       | Additions-based PR size labels                        |
| Category          | `category/*`   | Path-based classification of changed files            |
| Risk              | `risk/*`       | Safety assessment based on CI state and change intent |
| Complexity        | `complexity/*` | ESLint cyclomatic complexity evaluation               |
| Policy Violations | `auto/*`       | Workflow limit breaches (file count/size/etc.)        |

Enable or disable the size, category, risk, and complexity checks with `size_enabled`, `category_enabled`, `risk_enabled`, and `complexity_enabled`. Each limit has its own `*_limit_enabled` input. Multiple label families can apply to the same PR.

## Size Labels (`size/*`)

- Based on total additions after filters (ignores lock files, generated code, docs metadata, and tests).
- Default thresholds:
  - `< 200` → `size/small`
  - `200-499` → `size/medium`
  - `500-999` → `size/large`
  - `1000-2999` → `size/xlarge`
  - `>= 3000` → `size/xxlarge`
- Customize with `size_thresholds` input. Only one size label is applied per PR.

## Category Labels (`category/*`)

- Determined by file path globs. Multiple categories can be set because matching is additive.
- Default mappings (see the [Category Guide](categories.md) for full details):
  - Tests (`__tests__/**`, `**/*.test.ts`, `**/*.test.tsx`) → `category/tests`
  - CI/CD (`.github/workflows/**`, `.gitlab-ci.yml`) → `category/ci-cd`
  - Documentation (`docs/**`, `**/*.md` excluding specs) → `category/documentation`
  - Config (`*.config.*`, `tsconfig.json`, `action.yml`, etc.) → `category/config`
  - Specs (`.kiro/**`, `specs/**`) → `category/spec`
  - Dependencies (`package.json`, lockfiles) → `category/dependencies`
  - Feature code (`src/features/**`, `src/components/**`) → `category/feature`
  - Infrastructure (`Dockerfile*`, `terraform/**`, `k8s/**`) → `category/infrastructure`
  - Security (`**/auth*/**`, `.env*`, `secrets/**`) → `category/security`
- Define your own entries in `categories` in `.github/pr-labeler.yml`.

## Risk Labels (`risk/*`)

- Evaluate change impact using CI signals, core path coverage, and commit intent.
- `risk/high` triggers when a monitored CI check fails or when a PR changes a core file (default `src/**`) without any recognized test files, with the corresponding checks enabled.
- `risk/medium` triggers for configuration-heavy updates (e.g., `.github/workflows/**`, `package.json`, `tsconfig.json`, or any `config_files` glob).
- When `risk.use_ci_status` is enabled, refactoring with reported success for all four monitored CI check types takes precedence over path-based risk rules. Other changes receive no risk label when none of the rules match.
- When risk labeling is enabled and the current evaluation selects no label, the action removes any existing `risk/high` and `risk/medium` labels. Custom risk labels stay in place during this cleanup.
- Configure the `risk` block in `.github/pr-labeler.yml`. See [Risk Labels](configuration.md#risk-labels) for the full rules.

## Complexity Labels (`complexity/*`)

- Disabled by default; turn on with `complexity_enabled: "true"`.
- Powered by ESLint cyclomatic complexity analysis.
- Defaults:
  - `15-29` → `complexity/medium`
  - `>= 30` → `complexity/high`
- When complexity labeling is enabled, the action removes existing `complexity/medium` and `complexity/high` labels if the result is below the medium threshold or there are no files to analyze. Custom complexity labels stay in place during this cleanup.
- Customize thresholds with `complexity_thresholds` input.

## Policy Violation Labels (`auto/*`)

- Guardrails for workflow policies. Examples include:
  - `auto/large-files` – a single file exceeds `file_size_limit` (set `file_size_limit_enabled: "false"` to skip).
  - `auto/too-many-files` – changed file count exceeds `pr_files_limit` (set `pr_files_limit_enabled: "false"` to skip).
  - `auto/too-many-lines` – a file breaks `file_lines_limit` (set `file_lines_limit_enabled: "false"` to skip).
  - `auto/excessive-changes` – total additions exceed `pr_additions_limit` (set `pr_additions_limit_enabled: "false"` to skip).
- Violation cleanup removes stale labels by exact name, using the four defaults and the names configured for the current run. Other labels such as `auto/my-label` stay in place unless an explicit namespace policy such as `"auto/*": replace` replaces them.
- Combine with `fail_on_*` inputs to stop workflows when these labels appear.

## Label Auto-Creation

- The built-in labeling step passes label names directly to GitHub's add-labels API. Create the repository labels in GitHub if they are missing.
- The directory-labeling step tries to create a missing label with the default color and description when GitHub returns a validation error (HTTP 422) for that label. Existing label colors and descriptions are preserved.

## Where to Go Next

- [Configuration Guide](configuration.md) – All inputs and label customization options.
- [Category Guide](categories.md) – In-depth explanations and pattern tables for every category label.
- [Advanced Usage Guide](advanced-usage.md) – Fork PRs, strict policies, and localization.
