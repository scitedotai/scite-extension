#!/usr/bin/env bash
#
# Create the GitHub Actions IAM roles for the scite badge release workflow
#
# Prerequisites:
#   - AWS CLI v2 configured with admin-level credentials
#   - The GitHub OIDC provider is created automatically if missing
#
# Usage:
#   bash scripts/create-github-actions-role.sh
#
# What this creates:
#   1. GitHub OIDC identity provider (if it doesn't already exist)
#   2. Two IAM roles, one per GitHub environment, so that a job running in
#      'stage' can never write to the production bucket:
#        scite-extension-github-actions-stage  (trusts environment:stage;
#          S3 badge/* in scitewebassets-stage + its CloudFront distribution)
#        scite-extension-github-actions-prod   (trusts environment:production;
#          S3 badge/* in scitewebassets + its CloudFront distribution)
#   3. An inline policy badge-deploy-workflow on each role
#
# After running, set each ARN as the AWS_ROLE_ARN variable of its environment
# (and require reviewers on 'production'):
#   bash scripts/setup-github-ci.sh --prod-reviewers <user[,user,team:slug]>
#
# If the old single role scite-extension-github-actions exists, the script
# warns at the end: delete it right away (it trusts both environments and can
# write to prod; nothing depends on it).
#
set -euo pipefail

ACCOUNT_ID="797267538066"
REGION="us-west-2"
GITHUB_ORG="scitedotai"
GITHUB_REPO="scite-extension"
OIDC_PROVIDER_URL="token.actions.githubusercontent.com"
OIDC_PROVIDER_ARN="arn:aws:iam::${ACCOUNT_ID}:oidc-provider/${OIDC_PROVIDER_URL}"

STAGE_ROLE_NAME="scite-extension-github-actions-stage"
PROD_ROLE_NAME="scite-extension-github-actions-prod"

echo "=== scite-extension GitHub Actions IAM Role Setup ==="
echo ""
echo "Account:  ${ACCOUNT_ID}"
echo "Region:   ${REGION}"
echo "Roles:    ${STAGE_ROLE_NAME}, ${PROD_ROLE_NAME}"
echo "Repo:     ${GITHUB_ORG}/${GITHUB_REPO}"
echo ""

# -------------------------------------------------------------------
# Step 1: Ensure GitHub OIDC provider exists
# -------------------------------------------------------------------
echo "--- Step 1: GitHub OIDC Provider ---"

if aws iam get-open-id-connect-provider --open-id-connect-provider-arn "${OIDC_PROVIDER_ARN}" &>/dev/null; then
    echo "OIDC provider already exists: ${OIDC_PROVIDER_ARN}"
else
    echo "Creating OIDC provider..."
    # GitHub rotates certs but AWS validates via the root CA, so this
    # thumbprint is accepted per AWS docs.
    aws iam create-open-id-connect-provider \
        --url "https://${OIDC_PROVIDER_URL}" \
        --client-id-list "sts.amazonaws.com" \
        --thumbprint-list "6938fd4d98bab03faadb97b34396831e3780aea1"
    echo "Created OIDC provider: ${OIDC_PROVIDER_ARN}"
fi

echo ""

# -------------------------------------------------------------------
# Step 2: IAM roles (one per GitHub environment)
# -------------------------------------------------------------------
# Each role trusts exactly one environment (the OIDC sub claim) and may only
# touch that environment's bucket and CloudFront distribution. The workflow
# file at the pushed ref chooses the bucket, so the isolation has to live in
# the role, not in the workflow.

# create_role <role-name> <github-environment> <bucket> <distribution-id>
create_role() {
    local role_name="$1" gh_env="$2" bucket="$3" distribution_id="$4"

    local trust_policy
    trust_policy=$(cat <<EOT
{
    "Version": "2012-10-17",
    "Statement": [
        {
            "Effect": "Allow",
            "Principal": {
                "Federated": "${OIDC_PROVIDER_ARN}"
            },
            "Action": "sts:AssumeRoleWithWebIdentity",
            "Condition": {
                "StringEquals": {
                    "${OIDC_PROVIDER_URL}:aud": "sts.amazonaws.com",
                    "${OIDC_PROVIDER_URL}:sub": "repo:${GITHUB_ORG}/${GITHUB_REPO}:environment:${gh_env}"
                }
            }
        }
    ]
}
EOT
)

    local deploy_policy
    deploy_policy=$(cat <<EOT
{
    "Version": "2012-10-17",
    "Statement": [
        {
            "Sid": "S3BadgeObjects",
            "Effect": "Allow",
            "Action": [
                "s3:PutObject",
                "s3:AbortMultipartUpload"
            ],
            "Resource": "arn:aws:s3:::${bucket}/badge/*"
        },
        {
            "Sid": "CloudFrontInvalidation",
            "Effect": "Allow",
            "Action": [
                "cloudfront:CreateInvalidation",
                "cloudfront:GetInvalidation"
            ],
            "Resource": "arn:aws:cloudfront::${ACCOUNT_ID}:distribution/${distribution_id}"
        }
    ]
}
EOT
)

    echo "--- Role: ${role_name} (environment: ${gh_env}) ---"
    if aws iam get-role --role-name "${role_name}" &>/dev/null; then
        echo "Role already exists, updating trust policy..."
        aws iam update-assume-role-policy \
            --role-name "${role_name}" \
            --policy-document "${trust_policy}"
    else
        echo "Creating role..."
        aws iam create-role \
            --role-name "${role_name}" \
            --assume-role-policy-document "${trust_policy}" \
            --description "GitHub Actions OIDC role for ${GITHUB_ORG}/${GITHUB_REPO} badge releases (${gh_env})"
    fi

    aws iam put-role-policy \
        --role-name "${role_name}" \
        --policy-name "badge-deploy-workflow" \
        --policy-document "${deploy_policy}"
    echo "  Policy badge-deploy-workflow: s3://${bucket}/badge/*, CloudFront ${distribution_id}"
    echo ""
}

create_role "${STAGE_ROLE_NAME}" stage      scitewebassets-stage EE31527A00YNS
create_role "${PROD_ROLE_NAME}"  production scitewebassets       ERIXC9NB9NEX7

# -------------------------------------------------------------------
# Old single role
# -------------------------------------------------------------------
# The previous version of this script created one role for both environments.
# If it exists it is still a hole: it trusts stage and production and can write
# the production bucket, and any workflow can put its ARN in role-to-assume.
# Nothing uses it (CircleCI deploys with IAM user keys), so delete it now.
OLD_ROLE_NAME="scite-extension-github-actions"
OLD_ROLE_EXISTS=false
if aws iam get-role --role-name "${OLD_ROLE_NAME}" &>/dev/null; then
    OLD_ROLE_EXISTS=true
fi

# -------------------------------------------------------------------
# Summary
# -------------------------------------------------------------------
echo "=== Done ==="
echo ""
echo "Stage role ARN: arn:aws:iam::${ACCOUNT_ID}:role/${STAGE_ROLE_NAME}"
echo "Prod role ARN:  arn:aws:iam::${ACCOUNT_ID}:role/${PROD_ROLE_NAME}"
echo ""
echo "The release-badge workflow reads the ARN from the AWS_ROLE_ARN variable of"
echo "the job's environment. Set them (plus reviewers and secrets) with:"
echo "  bash scripts/setup-github-ci.sh --prod-reviewers <user[,user,team:slug]>"

if [ "${OLD_ROLE_EXISTS}" = true ]; then
    echo ""
    echo "!!! WARNING: the old role ${OLD_ROLE_NAME} still exists !!!"
    echo "It trusts both environments and can write the production badge bucket."
    echo "Delete it now (nothing depends on it):"
    echo "  aws iam list-role-policies --role-name ${OLD_ROLE_NAME}"
    echo "  aws iam delete-role-policy --role-name ${OLD_ROLE_NAME} --policy-name badge-deploy-workflow"
    echo "  aws iam delete-role --role-name ${OLD_ROLE_NAME}"
fi
