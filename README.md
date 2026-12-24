# OrderFold

Upload a messy custom-apparel order spreadsheet, settle the questions it raises, and get purchasing
lists, production worksheets, packing slips, bag labels and personalization lists whose counts agree.

## Run it on Ubuntu

```bash
# 1. Node.js 22 (skip if `node -v` already shows v22.12 or later)
sudo apt-get update && sudo apt-get install -y curl git
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
. "$HOME/.nvm/nvm.sh"
nvm install 22
corepack enable

# 2. The code
git clone -b build/orderfold-v1 https://github.com/BagChaserr/OrderFold.git
cd OrderFold
pnpm install

# 3. Start
pnpm dev
```

Open http://localhost:3000. With no configuration the app runs in **local mode**: no accounts, no
billing, every feature on, and orders stay in your browser. Choose **Try a Sample Order** first.

To try a production build the same way: `NEXT_PUBLIC_APP_MODE=local pnpm build && NEXT_PUBLIC_APP_MODE=local pnpm start`.

## Try each feature

| Feature | How |
| --- | --- |
| Import | New order, then drop a file or paste cells. Files to try are on the *Order spreadsheet template* tool page |
| Column matching | After upload, change any column, the header row or the layout |
| Review and corrections | Open the *High school spirit wear* sample. Fix or accept each item in the side panel |
| Approval and documents | *Approve and see documents*, then use the tabs: Purchasing, Production, Packing slips, Labels, Names & numbers, Report |
| Exports | *Export* on any document: PDF, Excel, CSV, web page, or a ZIP with everything |
| Bag labels | Labels tab: common Avery sheets for Letter and A4, or your own size. Use the offsets if a sheet prints out of line |
| Dashboard, orders, templates | The side menu |
| Logo and business details | Settings, Business |
| Free tools and guides | `/tools` and `/guides` |
| Accounts, plans, teams | Need Supabase and Stripe. See below |

## Accounts and billing on your own computer

Needs [Docker](https://docs.docker.com/engine/install/ubuntu/). Nothing here reaches a real service or charges a card.

```bash
pnpm exec supabase start        # Local database, logins and a mailbox at http://127.0.0.1:54324
bash scripts/cloud-server.sh    # Builds the app with a stand-in for Stripe, on http://localhost:3200
```

Emails point to http://localhost:3000, so change the port to 3200 when you open their links.
To use a real Stripe test account instead, follow [DEPLOYMENT.md](DEPLOYMENT.md).

## Checks

```bash
pnpm typecheck && pnpm lint && pnpm format:check
pnpm test                       # Unit and integration
pnpm test:db                    # Database rules and webhooks. Needs `supabase start`
pnpm exec playwright install chromium
pnpm test:e2e                   # Browser, local mode
E2E_CLOUD=1 pnpm test:e2e       # Adds accounts, plans and teams. Needs `supabase start`
pnpm bench                      # Engine speed at 100, 1,000 and 10,000 rows
```

## Documentation

- [PRODUCT.md](PRODUCT.md): who it is for, what it does, plans
- [ARCHITECTURE.md](ARCHITECTURE.md): structure, data flow, decisions
- [DEPLOYMENT.md](DEPLOYMENT.md): Supabase, Stripe, hosting, costs, launch checklist
- [SECURITY.md](SECURITY.md): protections, known limits, privacy
- [ROADMAP.md](ROADMAP.md): what to build next
- [TASKS.md](TASKS.md), [CHANGELOG.md](CHANGELOG.md), [CLAUDE.md](CLAUDE.md)

Copyright Nexovo Software LLC. All rights reserved. Noto Sans is under the SIL Open Font License.
