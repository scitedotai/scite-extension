#!/usr/bin/env bash
#
# Configure GitHub repo settings for the GitHub Actions CI/CD workflows
#
# Prerequisites:
#   - gh CLI authenticated (gh auth login) with admin access to the repo
#   - The IAM roles from scripts/create-github-actions-role.sh
#
# Usage:
#   bash scripts/setup-github-ci.sh --prod-reviewers <user[,user,team:slug]> \
#       [--stage-role-arn <arn>] [--prod-role-arn <arn>] [--require-checks]
#
#   --prod-reviewers is required the first time (a -prod tag rewrites
#   cdn.scite.ai for every embedder, so it needs a human approval). Entries
#   are GitHub logins, or team:<slug> for a team of the scitedotai org (e.g.
#   team:engineering). If GitHub rejects the team (it needs repo access), its
#   members are added as individual reviewers instead (GitHub allows 6 max).
#   On later runs it can be omitted if 'production' already has reviewers.
#
# What this does (idempotent, safe to re-run):
#   1. Creates the deployment environments: production, stage. 'production'
#      gets required reviewers (no self-review) and only deploys from
#      badge-v*-prod tags.
#   2. Sets AWS_ROLE_ARN as a variable of each environment (stage role for
#      'stage', prod role for 'production') and removes the repo-level one
#   3. Sets missing secrets (MS_TEAMS_WEBHOOK_URL); existing secrets are left
#      untouched. Values are read from same-named env vars, or prompted for.
#   4. With --require-checks: adds "Lint & Test" to master's required status
#      checks (keeps the existing branch protection settings)
#
# Optional, not done here: read-only default workflow permissions:
#   gh api -X PUT repos/scitedotai/scite-extension/actions/permissions/workflow \
#     -f default_workflow_permissions=read -F can_approve_pull_request_reviews=false
#
set -euo pipefail

REPO="${REPO:-scitedotai/scite-extension}"
ORG="${REPO%%/*}"
STAGE_ROLE_ARN="arn:aws:iam::797267538066:role/scite-extension-github-actions-stage"
PROD_ROLE_ARN="arn:aws:iam::797267538066:role/scite-extension-github-actions-prod"
PROD_REVIEWERS=""
REQUIRE_CHECKS=false

while [ $# -gt 0 ]; do
    case "$1" in
        --require-checks)   REQUIRE_CHECKS=true ;;
        --prod-reviewers)   PROD_REVIEWERS="${2:?--prod-reviewers needs a value}"; shift ;;
        --stage-role-arn)   STAGE_ROLE_ARN="${2:?--stage-role-arn needs a value}"; shift ;;
        --prod-role-arn)    PROD_ROLE_ARN="${2:?--prod-role-arn needs a value}"; shift ;;
        *) echo "Unknown argument: $1" >&2; exit 1 ;;
    esac
    shift
done

ENVIRONMENTS=(production stage)
SECRETS=(MS_TEAMS_WEBHOOK_URL)

echo "=== scite-extension GitHub Actions Repo Setup ==="
echo ""
echo "Repo:     ${REPO}"
echo "Stage role: ${STAGE_ROLE_ARN}"
echo "Prod role:  ${PROD_ROLE_ARN}"
echo ""

if ! gh auth status &>/dev/null; then
    echo "Error: gh is not authenticated. Run: gh auth login" >&2
    exit 1
fi

# -------------------------------------------------------------------
# Step 1: Deployment environments
# -------------------------------------------------------------------
echo "--- Step 1: Environments ---"

gh api -X PUT "repos/${REPO}/environments/stage" --silent
echo "  Ensured environment: stage"

# Reviewers: resolve logins / team slugs to the ids the API wants.
# GitHub accepts at most 6 reviewers, and a team only if it has access to the
# repo; if the team is rejected we retry with the team's individual members.
reviewer_json() {  # <type> <id>
    printf '{"type":"%s","id":%s}' "$1" "$2"
}

build_reviewers() {  # <expand-teams: true|false> <entry>...
    local expand="$1" json="" entry id login members
    shift
    for entry in "$@"; do
        if [[ "$entry" == team:* && "$expand" == true ]]; then
            # Capture first: a failed request must stop the script, not yield
            # an empty loop and a silently partial reviewer list.
            members=$(gh api "orgs/${ORG}/teams/${entry#team:}/members" --paginate --jq '.[].login') || return 1
            for login in ${members}; do
                id=$(gh api "users/${login}" --jq .id) || return 1
                json="${json:+${json},}$(reviewer_json User "$id")"
            done
        elif [[ "$entry" == team:* ]]; then
            id=$(gh api "orgs/${ORG}/teams/${entry#team:}" --jq .id) || return 1
            json="${json:+${json},}$(reviewer_json Team "$id")"
        else
            id=$(gh api "users/${entry}" --jq .id) || return 1
            json="${json:+${json},}$(reviewer_json User "$id")"
        fi
    done
    printf '%s' "$json"
}

# production: required reviewers (the person who pushed the tag cannot approve
# their own deployment) + deploys only from badge-v*-prod tags.
# can_admins_bypass is left at GitHub's default (true), so repo admins can
# still bypass these rules.
# (stage stays open: pushes of non-prod refs and dry runs from branches use it,
# and its role can only reach the stage bucket.)
POLICY_JSON='"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}'

put_production() {  # <reviewers-json, may be empty>
    local body
    if [ -n "$1" ]; then
        body="{\"reviewers\":[$1],\"prevent_self_review\":true,${POLICY_JSON}}"
    else
        body="{\"prevent_self_review\":true,${POLICY_JSON}}"
    fi
    printf '%s' "${body}" | gh api -X PUT "repos/${REPO}/environments/production" --input - --silent
}

if [ -n "${PROD_REVIEWERS}" ]; then
    IFS=',' read -ra ENTRIES <<< "${PROD_REVIEWERS}"
    REVIEWERS_JSON=$(build_reviewers false "${ENTRIES[@]}") \
        || { echo "Error: could not resolve the reviewers (user or team lookup failed)." >&2; exit 1; }
    if ! put_production "${REVIEWERS_JSON}" 2>/dev/null; then
        if [[ "${PROD_REVIEWERS}" != *team:* ]]; then
            echo "Error: GitHub rejected the reviewers (max 6, each with access to ${REPO})." >&2
            exit 1
        fi
        echo "  GitHub rejected the team as reviewer (no repo access?); using its members instead"
        REVIEWERS_JSON=$(build_reviewers true "${ENTRIES[@]}") \
            || { echo "Error: could not list the team members; no reviewers were changed." >&2; exit 1; }
        COUNT=$(grep -o '"type"' <<< "${REVIEWERS_JSON}" | wc -l)
        if [ "${COUNT}" -gt 6 ]; then
            echo "Error: the team has ${COUNT} members but GitHub allows at most 6 reviewers." >&2
            echo "       Pass an explicit list: --prod-reviewers user1,user2,..." >&2
            exit 1
        fi
        put_production "${REVIEWERS_JSON}"
    fi
else
    # The environment PUT replaces the whole configuration, so a PUT without
    # "reviewers" would clear them: read the current ones and send them back.
    CURRENT_JSON=$(gh api "repos/${REPO}/environments/production" \
        --jq '[.protection_rules[]? | select(.type == "required_reviewers") | .reviewers[]
               | "{\"type\":\"\(.type)\",\"id\":\(.reviewer.id)}"] | join(",")')
    if [ -z "${CURRENT_JSON}" ]; then
        echo "Error: 'production' has no required reviewers. Pass --prod-reviewers <user[,user,team:slug]>." >&2
        exit 1
    fi
    echo "  Keeping the existing reviewers on production"
    put_production "${CURRENT_JSON}"
fi
echo "  Ensured environment: production (required reviewers, no self-review, tag-only deploys)"

# Reconcile the deployment policies so that the only one left is the exact tag
# policy badge-v*-prod: a leftover branch policy (or a branch policy with the
# same name) would still let other refs deploy to production.
POLICY_NAME="badge-v*-prod"
POLICIES_URL="repos/${REPO}/environments/production/deployment-branch-policies"
POLICIES=$(gh api "${POLICIES_URL}" --paginate --jq '.branch_policies[] | "\(.id)\t\(.type)\t\(.name)"')
HAVE_TAG_POLICY=false
while IFS=$'\t' read -r pid ptype pname; do
    [ -z "${pid}" ] && continue
    if [ "${ptype}" = "tag" ] && [ "${pname}" = "${POLICY_NAME}" ]; then
        HAVE_TAG_POLICY=true
    else
        gh api -X DELETE "${POLICIES_URL}/${pid}" --silent
        echo "  Removed deployment policy: ${ptype} ${pname}"
    fi
done <<< "${POLICIES}"
if [ "${HAVE_TAG_POLICY}" = true ]; then
    echo "  Deployment tag policy exists: ${POLICY_NAME}"
else
    gh api -X POST "${POLICIES_URL}" -f name="${POLICY_NAME}" -f type=tag --silent
    echo "  Added deployment tag policy: ${POLICY_NAME}"
fi

echo ""

# -------------------------------------------------------------------
# Step 2: AWS_ROLE_ARN, one per environment
# -------------------------------------------------------------------
echo "--- Step 2: Actions variables ---"

gh variable set AWS_ROLE_ARN --repo "${REPO}" --env stage --body "${STAGE_ROLE_ARN}"
echo "  Set: stage/AWS_ROLE_ARN=${STAGE_ROLE_ARN}"
gh variable set AWS_ROLE_ARN --repo "${REPO}" --env production --body "${PROD_ROLE_ARN}"
echo "  Set: production/AWS_ROLE_ARN=${PROD_ROLE_ARN}"

# A repo-level value would only be a stale fallback; remove it if present
if gh variable list --repo "${REPO}" --json name --jq '.[].name' | grep -qx AWS_ROLE_ARN; then
    gh variable delete AWS_ROLE_ARN --repo "${REPO}"
    echo "  Removed repo-level AWS_ROLE_ARN"
fi

echo ""

# -------------------------------------------------------------------
# Step 3: Secrets (skip existing; env var or interactive prompt)
# -------------------------------------------------------------------
echo "--- Step 3: Secrets ---"

EXISTING_SECRETS=$(gh secret list --repo "${REPO}" --json name --jq '.[].name')

for secret in "${SECRETS[@]}"; do
    if echo "${EXISTING_SECRETS}" | grep -qx "${secret}"; then
        echo "  Exists, skipping: ${secret}"
        continue
    fi

    value="${!secret:-}"
    if [ -z "$value" ]; then
        read -rsp "  Enter value for ${secret} (empty to skip): " value
        echo ""
    fi

    if [ -z "$value" ]; then
        echo "  WARNING: ${secret} not set, Teams notifications will be skipped"
        continue
    fi

    gh secret set "${secret}" --repo "${REPO}" --body "${value}"
    echo "  Set: ${secret}"
done

echo ""

# -------------------------------------------------------------------
# Step 4 (optional): Require "Lint & Test" on master
# -------------------------------------------------------------------
if [ "$REQUIRE_CHECKS" = true ]; then
    echo "--- Step 4: Required status checks on master ---"
    # PATCH replaces the whole list, so merge with the existing checks and
    # keep each check's app_id (null means any app, which the API calls -1)
    gh api "repos/${REPO}/branches/master/protection/required_status_checks" \
        --jq '.checks | map({context, app_id: (.app_id // -1)}) as $existing
              | {strict: true, checks: (if any($existing[]; .context == "Lint & Test")
                                        then $existing
                                        else $existing + [{context: "Lint & Test"}] end)}' \
        | gh api -X PATCH "repos/${REPO}/branches/master/protection/required_status_checks" \
            --input - --silent
    echo "  Required check added: Lint & Test"
    echo ""
fi

# -------------------------------------------------------------------
# Summary
# -------------------------------------------------------------------
echo "=== Done ==="
echo ""
echo "Environments: $(gh api "repos/${REPO}/environments" --jq '[.environments[].name] | join(", ")')"
for env in stage production; do
    echo "Variables (${env}):"
    gh variable list --repo "${REPO}" --env "${env}" | sed 's/^/  /'
done
echo "Secrets:"
gh secret list --repo "${REPO}" | sed 's/^/  /'
