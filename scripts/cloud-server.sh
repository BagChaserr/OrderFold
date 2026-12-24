#!/usr/bin/env bash
# Builds and runs the app in cloud mode against local Supabase and a stand-in for Stripe.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/cloud-env.sh
node tests/support/fake-stripe.mjs &
trap 'kill $(jobs -p) 2>/dev/null || true' EXIT
[ "${SKIP_BUILD:-}" = "1" ] || pnpm exec next build
pnpm exec next start -p 3200
