# 🐛 Troubleshooting Guide

**Audience**: Users, Developers
**Tags**: `category/operations`, `audience/user`, `audience/developer`

**Languages**: English | [日本語](../ja/troubleshooting.md)

Common issues and solutions for PR Insights Labeler.

## Table of Contents

- [Diagnose a run](#diagnose-a-run)
- [Permission Errors](#permission-errors)
- [Labels Not Applied](#labels-not-applied)
- [Configuration File Not Taking Effect](#configuration-file-not-taking-effect)
- [Draft PR Skipped](#draft-pr-skipped)
- [File Count Mismatch](#file-count-mismatch)
- [Summary Output Missing](#summary-output-missing)
- [Debug Tips](#debug-tips)
- [Support](#support)

## Diagnose a run

First check whether analysis started. Invalid inputs and missing PR context stop initialization. Use a PR event or [pass a PR number for a manual run](advanced-usage.md#manual-pr-analysis).

- **`ConfigurationError`**: For `GitHub token is required`, pass `github_token` under `with:`. For a non-numeric line or file limit, use an integer such as `"500"`. Check [the input table](configuration.md#basic-limits) before rerunning.
- **`ParseError`**: Use a single size such as `"10KB"`, not `"10KB 20MB"`. For [size thresholds](configuration.md#customization), check JSON syntax, all four numeric keys and their order. Equal thresholds are invalid.
- **`GitHubAPIError`**: For `Resource not accessible by integration`, check [permissions](#permission-errors). For a rate limit, wait for the reset and reduce repeated runs. For network errors, check [GitHub Status](https://www.githubstatus.com/) before retrying.
- **`FileAnalysisError`**: A failed file read (for example, `ENOENT`) does not stop the other files. Check that the path exists at the checked-out PR head. Binary files are skipped separately; see [File Count Mismatch](#file-count-mismatch).

If analysis finished, distinguish warnings from [quality gate failures](configuration.md#label-based-workflow-failure-control). A failed comment or summary write logs a warning; check the failing step for a gate or a separate [merge check](advanced-usage.md#notifications-and-merge-checks). On large PRs, check the [summary limits](configuration.md#size-limits-and-behavior) before retrying.

## Permission Errors

### Problem

Workflow fails with error: `"Resource not accessible by integration"`

### Error Example

```
Error: Resource not accessible by integration
HttpError: Resource not accessible by integration
```

### Cause

The GitHub token does not have sufficient permissions to perform label operations or comment posting.

### Solutions

#### 1. Add Required Permissions

Ensure your workflow has the necessary permissions:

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

#### 2. Fork PR Handling

For PRs from forks, use `pull_request_target` event:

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

⚠️ **Security Note**: `pull_request_target` runs in the base repository context with write permissions. Only use when necessary. Policy configuration (`.github/pr-labeler.yml`, `.github/directory-labeler.yml`) is always read from the base ref via the GitHub API under this event, regardless of the local checkout. See [Fork PR Handling](advanced-usage.md#fork-pr-handling) for why the PR head is still checked out locally for analysis.

The checkout step above intentionally fails if the PR was updated after the workflow was queued — it only ever analyzes the head SHA recorded in the event payload, and a fresh `synchronize` run picks up the new head. **Do not add `continue-on-error` to this step**: skipping past a failed checkout leaves the job on the base checkout, so local-file analysis (such as line counts) would run against the base revision instead of the PR head. As a second line of defense, the action itself verifies the local `HEAD` against the event's head SHA before analyzing anything under `pull_request_target`, and fails outright on a mismatch. See [Fork PR Handling](advanced-usage.md#fork-pr-handling) for the full explanation.

#### 3. Repository Settings

Check the default token permissions and any restrictions on fork workflows.

1. Go to **Settings** → **Actions** → **General**
2. Review **Workflow permissions** and compare the effective token permissions in the job log with the permissions requested above.
3. Leave **Allow GitHub Actions to create and approve pull requests** disabled if you only need labels and comments.

### Related

- [Advanced Usage - Fork PR Handling](advanced-usage.md#fork-pr-handling)
- [Configuration Guide - Input Parameters](configuration.md#input-parameters)

## Labels Not Applied

### Problem

PR Insights Labeler runs successfully but labels are not applied to the PR.

### Cause

Missing repository labels or insufficient workflow permissions can prevent labels from being applied. The built-in labeling step passes label names directly to GitHub, and with `labels.create_missing: false` missing labels are skipped in both labeling paths. [Label Auto-Creation](labeling-rules.md#label-auto-creation)

### Solutions

Check that the workflow grants `pull-requests: write` and `issues: write` and verify that the labels exist in the repository.

#### Create Missing Repository Labels

Create labels manually in your repository:

1. Go to **Issues** → **Labels**
2. Click **New label**
3. Create the following labels:

### Size Labels

- `size/small` (e.g., green `#28a745`)
- `size/medium` (e.g., yellow `#ffc107`)
- `size/large` (e.g., orange `#fd7e14`)
- `size/xlarge` (e.g., red `#dc3545`)
- `size/xxlarge` (e.g., dark red `#bd2130`)

### Category Labels

- `category/tests`
- `category/ci-cd`
- `category/documentation`
- `category/config`
- `category/spec`
- `category/dependencies`
- `category/feature`
- `category/infrastructure`
- `category/security`

### Risk Labels

- `risk/high` (e.g., red `#d93f0b`)
- `risk/medium` (e.g., orange `#fbca04`)

### Violation Labels

- `auto/large-files`
- `auto/too-many-lines`
- `auto/excessive-changes`
- `auto/too-many-files`

### Verification

After creating labels, check:

1. GitHub Actions Summary: Verify labels are listed in the summary output
2. PR Page: Check that labels appear on the PR
3. Workflow Logs: Look for label application messages

### Related

- [Configuration Guide - Label Settings](configuration.md#label-settings)

## Configuration File Not Taking Effect

### Problem

You added or edited `.github/pr-labeler.yml`, but the action behaves as if the file does not exist: default thresholds and labels are used and your settings are ignored.

### Cause

Set size label thresholds in the workflow's `with` block using `size_thresholds`. The action uses those inputs for label thresholds even when it loads a valid configuration file. [Threshold settings](configuration.md#label-thresholds-defaults)

When the configuration file cannot be loaded or fails validation, the action falls back to the built-in default configuration. This includes:

- Invalid values (for example, size thresholds in the wrong order, an unsupported `language`, or malformed category patterns)
- Fetch failures other than "file not found" (for example, GitHub API permission or rate-limit errors)
- YAML syntax errors and empty files

### Solutions

#### 1. Check the workflow log for a warning

Load and validation failures are reported as a warning in the workflow log:

```text
Failed to load configuration file: <reason>. Using default configuration.
```

Fix the reported problem in `.github/pr-labeler.yml` and re-run the workflow. (YAML syntax errors and empty files log their own specific warnings.)

#### 2. Verify the file location and which ref is read

- The file must be at `.github/pr-labeler.yml`.
- Under `pull_request_target`, the configuration is read from the base ref, so edits inside the PR itself are not applied. See [Fork PR Handling](advanced-usage.md#fork-pr-handling).

### Related

- [Configuration Guide](configuration.md)

## Draft PR Skipped

### Problem

PR Insights Labeler does not run on draft PRs.

### Cause

By default, `skip_draft_pr` is set to `"true"`, causing the action to skip draft PRs.

### Solution

To run analysis when the PR is marked ready for review, add `ready_for_review` to the workflow's `pull_request.types`.

To analyze while the PR is still a draft, set `skip_draft_pr` to `"false"`:

```yaml
- uses: jey3dayo/pr-insights-labeler@v2
  with:
    github_token: ${{ secrets.GITHUB_TOKEN }}
    skip_draft_pr: "false"  # Run on draft PRs
```

### Verification

1. Create or convert a PR to draft
2. Trigger the workflow (push a commit)
3. Check GitHub Actions Summary for analysis results

### When to Skip Draft PRs

### Skip (`skip_draft_pr: "true"`, default)

- ✅ Draft PRs are work-in-progress and labels may change
- ✅ Reduce CI noise for incomplete work
- ✅ Save GitHub Actions minutes

### Don't Skip (`skip_draft_pr: "false"`)

- ✅ Need immediate feedback on PR size/quality
- ✅ Enforce strict limits even for drafts
- ✅ Track metrics for all PRs

### Related

- [Configuration Guide - Action Settings](configuration.md#action-settings)

## File Count Mismatch

### Problem

The file count reported by PR Insights Labeler differs from the file count shown in the GitHub PR UI.

### Example

- GitHub PR UI: "15 files changed"
- PR Insights Labeler Summary: "10 files analyzed"

### Cause

The Summary distinguishes **Files changed** from **Files analyzed**. The analyzed count omits files that are skipped by filters, binary detection, the file count limit, or analysis errors. Default exclusion patterns include:

- Lock files (`package-lock.json`, `yarn.lock`, etc.)
- Dependencies (`node_modules/**`, `vendor/**`, etc.)
- Build artifacts (`dist/**`, `build/**`, etc.)
- Minified files (`*.min.js`, `*.min.css`)

### Solutions

#### 1. Understand Default Excludes

Review the [Default Exclude Patterns](configuration.md#default-exclude-patterns) to understand which files are automatically excluded.

#### 2. Disable Default Excludes

To include paths normally skipped by default exclusion patterns, disable those patterns:

```yaml
- uses: jey3dayo/pr-insights-labeler@v2
  with:
    github_token: ${{ secrets.GITHUB_TOKEN }}
    use_default_excludes: "false"
```

⚠️ **Warning**: This may significantly increase analysis time and include irrelevant files (lock files, build artifacts).

#### 3. Verify Excluded Files

Compare **Files changed**, **Files analyzed**, and the skipped-file counts in the GitHub Actions Summary. Expand the excluded-files list to see the matching paths.

### Related

- [Configuration Guide - Default Exclude Patterns](configuration.md#default-exclude-patterns)
- [Configuration Guide - Exclusion Settings](configuration.md#exclusion-settings)

## Summary Output Missing

### Problem

GitHub Actions Summary is not displaying PR Insights Labeler output.

### Cause

Possible causes:

1. `enable_summary` is set to `"false"`
2. Summary exceeds GitHub's 1 MiB size limit
3. The action failed before or while writing the summary. A skipped draft PR still produces a skip notice when summaries are enabled.

### Solutions

#### 1. Enable Summary Output

Ensure `enable_summary` is set to `"true"` (default):

```yaml
- uses: jey3dayo/pr-insights-labeler@v2
  with:
    github_token: ${{ secrets.GITHUB_TOKEN }}
    enable_summary: "true"  # Enable summary output
```

#### 2. Handle Oversized Summaries

If the summary exceeds the limit, split the PR to reduce its size. To skip the upload entirely for large PRs, disable summary output:

```yaml
- uses: jey3dayo/pr-insights-labeler@v2
  with:
    github_token: ${{ secrets.GITHUB_TOKEN }}
    enable_summary: "false"  # Disable for large PRs
```

#### 3. Check Workflow Logs

Look for summary-related errors in workflow logs:

```
Failed to write GitHub Actions Summary: <reason>
```

### Related

- [Configuration Guide - GitHub Actions Summary Output](configuration.md#github-actions-summary-output)
- [Configuration Guide - Action Settings](configuration.md#action-settings)

## Debug Tips

### Enable Debug Logging

Set the repository secret or variable `ACTIONS_STEP_DEBUG` to `true` and rerun the workflow. See [Enabling step debug logging](https://docs.github.com/en/actions/how-tos/monitor-workflows/enable-debug-logging#enabling-step-debug-logging).

### Check GitHub Actions Summary

The GitHub Actions Summary provides comprehensive analysis results:

1. Go to the workflow run
2. Scroll to the **Summary** section
3. Review:
   - Basic metrics (additions, files, excluded files)
   - Violation details (if any)
   - Large files list
   - Applied labels

### Validate Workflow Syntax

Ensure your workflow YAML is valid:

```bash
# Install actionlint (workflow syntax validator)
brew install actionlint

# Validate workflow files
actionlint .github/workflows/*.yml
```

### Test Locally

Test PR Insights Labeler behavior locally:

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

### Check Repository Settings

Verify repository settings:

1. Actions Permissions: Settings → Actions → General → Workflow permissions
2. Branch Protection: Settings → Branches → Branch protection rules
3. Labels: Issues → Labels (verify labels exist)

### Common Issues Checklist

- [ ] Required permissions are granted (`pull-requests: write`, `issues: write`, `contents: read`)
- [ ] Labels exist in the repository
- [ ] `skip_draft_pr` setting matches your intent
- [ ] Default exclude patterns are understood
- [ ] Workflow syntax is valid
- [ ] GitHub Actions Summary is enabled

## Support

If you encounter issues not covered in this guide:

### GitHub Issues

Report bugs, request features, or ask questions:

**🐛 Bug Report**: [Create an issue](https://github.com/jey3dayo/pr-insights-labeler/issues)

**✨ Feature Request**: [Create an issue](https://github.com/jey3dayo/pr-insights-labeler/issues)

**💬 Questions**: [View existing issues](https://github.com/jey3dayo/pr-insights-labeler/issues)

### Before Reporting

Remove secrets and sensitive information before sharing the following details:

1. Workflow Configuration: Full YAML workflow file
2. Error Message: Complete error output from workflow logs
3. Expected Behavior: What you expected to happen
4. Actual Behavior: What actually happened
5. PR Insights Labeler version (tag or commit SHA)
6. Repository Context: Public/private, fork PR, etc.

---

## Related Documentation

- [Configuration Guide](configuration.md) - Complete input parameters reference
- [Advanced Usage Guide](advanced-usage.md) - Real-world examples and advanced configurations
- [Main README](../../README.md) - Quick start and overview
