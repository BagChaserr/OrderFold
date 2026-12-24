# Sourced by the cloud tests. Reads the keys of the local Supabase stack. Nothing here reaches a real service.
status="$(pnpm exec supabase status -o json 2>/dev/null)" || { echo "Start Supabase first: pnpm exec supabase start" >&2; exit 1; }
key() { node -pe "JSON.parse(process.argv[1])[process.argv[2]] ?? ''" "$status" "$1"; }

export NEXT_PUBLIC_APP_MODE=""
export NEXT_PUBLIC_SITE_URL="http://localhost:3200"
export NEXT_PUBLIC_SUPABASE_URL="$(key API_URL)"
export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="$(key PUBLISHABLE_KEY)"
export SUPABASE_SECRET_KEY="$(key SECRET_KEY)"
export MAILPIT_URL="$(key MAILPIT_URL)"
export VISITOR_HASH_SECRET="local-test-only"
export STRIPE_SECRET_KEY="sk_test_stand_in"
export STRIPE_WEBHOOK_SECRET="whsec_local_test_only"
export STRIPE_PRICE_STARTER="price_starter"
export STRIPE_PRICE_PROFESSIONAL="price_professional"
export STRIPE_PRICE_BUSINESS="price_business"
export STRIPE_PRICE_ORDER_PASS="price_order_pass"
export STRIPE_API_HOST="http://localhost:3299"
export ORDERFOLD_DIST_DIR=".next-cloud"
