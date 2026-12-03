/**
 * Trust boundary for labeling policy files (`.github/pr-labeler.yml`,
 * `.github/directory-labeler.yml`).
 *
 * Under `pull_request_target` the head ref is fork-controlled while the workflow runs with
 * base repository permissions, so reading policy from head would let a PR rewrite its own
 * policy (e.g. disable `runtime.dry_run`, alter risk paths, relabel its own files). Policy is
 * therefore read from base, and never falls back to head: an unavailable base SHA falls back
 * to the repository default branch instead.
 *
 * The resolver stays a pure function (no env access, no logging) so the trust decision can be
 * tested without environment variables or i18n; callers read `GITHUB_EVENT_NAME` and log the
 * outcome themselves.
 */

export const PULL_REQUEST_TARGET_EVENT = 'pull_request_target';
export const WORKFLOW_DISPATCH_EVENT = 'workflow_dispatch';

/**
 * Events that run with base repository permissions and do not check out the PR head by default.
 * A manual `workflow_dispatch` run names its PR through the `pr_number` input, so it can target a
 * fork PR with a write token exactly like `pull_request_target`, and shares its trust rules.
 */
export function isBasePrivilegedEvent(eventName: string | undefined): boolean {
  return eventName === PULL_REQUEST_TARGET_EVENT || eventName === WORKFLOW_DISPATCH_EVENT;
}

/**
 * Where the policy file must be read from.
 *
 * - `head`: the local checkout is trusted for this event; read the PR head (preview semantics)
 * - `base`: read the trusted base commit over the API
 * - `default`: base SHA unavailable; read the repository default branch over the API
 */
export type PolicyConfigRefSource = 'head' | 'base' | 'default';

export interface PolicyConfigRefResolution {
  source: PolicyConfigRefSource;
  ref: string | undefined;
}

export function resolvePolicyConfigRef(
  eventName: string | undefined,
  prContext: { baseSha: string; headSha: string },
): PolicyConfigRefResolution {
  if (!isBasePrivilegedEvent(eventName)) {
    return { source: 'head', ref: prContext.headSha };
  }

  if (prContext.baseSha) {
    return { source: 'base', ref: prContext.baseSha };
  }

  return { source: 'default', ref: undefined };
}
