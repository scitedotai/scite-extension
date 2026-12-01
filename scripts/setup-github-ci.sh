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
#   are GitHub logins, or team:<slug> for a team of the scitedotai org. On
#   later runs it can be omitted if 'production' already has reviewers.
#
# What this does (idempotent, safe to re-run):
#   1. Creates the deployment environments: production, stage. 'production'
#      gets required reviewers and only deploys from badge-v*-prod tags.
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

# Reviewers: resolve logins / team slugs to the ids the API wants
REVIEWERS_JSON=""
if [ -n "${PROD_REVIEWERS}" ]; then
    IFS=',' read -ra ENTRIES <<< "${PROD_REVIEWERS}"
    for entry in "${ENTRIES[@]}"; do
        if [[ "$entry" == team:* ]]; then
            id=$(gh api "orgs/${ORG}/teams/${entry#team:}" --jq .id)
            type=Team
        else
            id=$(gh api "users/${entry}" --jq .id)
            type=User
        fi
        REVIEWERS_JSON="${REVIEWERS_JSON:+${REVIEWERS_JSON},}{\"type\":\"${type}\",\"id\":${id}}"
    done
else
    EXISTING=$(gh api "repos/${REPO}/environments/production" \
        --jq '[.protection_rules[]? | select(.type == "required_reviewers")] | length' 2>/dev/null || echo 0)
    if [ "${EXISTING}" = "0" ]; then
        echo "Error: 'production' has no required reviewers. Pass --prod-reviewers <user[,user,team:slug]>." >&2
        exit 1
    fi
    echo "  Keeping the existing reviewers on production"
fi

# production: required reviewers + deploys only from badge-v*-prod tags.
# (stage stays open: pushes of non-prod refs and dry runs from branches use it,
# and its role can only reach the stage bucket.)
POLICY_JSON='"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}'
if [ -n "${REVIEWERS_JSON}" ]; then
    BODY="{\"reviewers\":[${REVIEWERS_JSON}],${POLICY_JSON}}"
else
    BODY="{${POLICY_JSON}}"
fi
printf '%s' "${BODY}" | gh api -X PUT "repos/${REPO}/environments/production" --input - --silent
echo "  Ensured environment: production (required reviewers, custom deployment policy)"

POLICY_NAME="badge-v*-prod"
if gh api "repos/${REPO}/environments/production/deployment-branch-policies" \
        --jq '.branch_policies[].name' | grep -Fxq "${POLICY_NAME}"; then
    echo "  Deployment tag policy exists: ${POLICY_NAME}"
else
    gh api -X POST "repos/${REPO}/environments/production/deployment-branch-policies" \
        -f name="${POLICY_NAME}" -f type=tag --silent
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
