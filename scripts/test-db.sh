#!/usr/bin/env bash
# Database and row-level security tests against the local Supabase stack.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/cloud-env.sh
VITE_CONFIG_NATIVE_IGNORE_WARNING=true pnpm exec vitest run --config vitest.db.config.ts "$@"
