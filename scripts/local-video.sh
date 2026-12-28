#!/bin/sh
# Temporary S3-compatible bucket for the Onset development server.
set -eu
unset AMPLIFY_BACKEND_URL AMPLIFY_BACKEND_PUBLISHABLE_KEY BEDROCK_REGION BEDROCK_MODEL_ID AI_MODEL_ID
ONSET_LOCAL_ACCESS_KEY="onset$(openssl rand -hex 8)"
ONSET_LOCAL_SECRET_KEY=$(openssl rand -hex 24)
export ONSET_LOCAL_ACCESS_KEY ONSET_LOCAL_SECRET_KEY
export BUCKET_NAME=onset-test-private BUCKET_REGION=us-east-1
server=$(AWS_ACCESS_KEY_ID="$ONSET_LOCAL_ACCESS_KEY" AWS_SECRET_ACCESS_KEY="$ONSET_LOCAL_SECRET_KEY" \
  docker run -d --rm --tmpfs /data:rw,size=650m -p 127.0.0.1::8333 \
    -e AWS_ACCESS_KEY_ID -e AWS_SECRET_ACCESS_KEY -e S3_BUCKET="$BUCKET_NAME" \
    docker.io/chrislusf/seaweedfs:4.51 mini -dir=/data -admin.ui=false)
trap 'docker stop "$server" >/dev/null' EXIT
trap 'exit 130' INT TERM
ONSET_LOCAL_S3_ENDPOINT="http://$(docker port "$server" 8333/tcp)"
export ONSET_LOCAL_S3_ENDPOINT
# The tests stand in for Stripe on this port (tests/api/payout-account.test.mjs). Never uses the real account.
export ONSET_LOCAL_STRIPE_URL=http://127.0.0.1:12112 STRIPE_SECRET_KEY=sk_test_local
export STRIPE_WEBHOOK_SECRET=whsec_onset_local STRIPE_CONNECT_WEBHOOK_SECRET=whsec_onset_local_connect
echo "Temporary local video storage. Stopping this command discards the test clips."
aws amplifygen3 local run
