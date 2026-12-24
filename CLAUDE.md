# OrderFold

B2B web app that turns messy custom-apparel order spreadsheets into purchasing lists, production
worksheets, packing slips, bag labels, personalization lists and discrepancy reports. Owner: Nexovo
Software LLC. Read PRODUCT.md for scope, ARCHITECTURE.md for structure, TASKS.md for status.

## Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Development server on http://localhost:3000. Without Supabase variables it runs in local mode |
| `pnpm typecheck` / `pnpm lint` / `pnpm format:check` | Static checks |
| `pnpm test` | Unit and integration tests (Vitest) |
| `pnpm test:db` | Database, row-level security and webhook tests. Needs Docker and `pnpm exec supabase start` |
| `pnpm test:e2e` | Browser tests in local mode. `E2E_CLOUD=1` adds accounts and plans against local Supabase |
| `pnpm build` | Production build. Fails on purpose without Supabase variables or `NEXT_PUBLIC_APP_MODE=local` |

## Rules that must hold

1. `Order.items` is the only source of counts. Every document, preview and export is computed from it.
   Never store or edit a document's numbers separately.
2. `src/core` is pure TypeScript. No React, Next.js, Supabase or browser APIs (ESLint enforces it).
3. Never drop a spreadsheet row silently. Each one is in `order.ledger` with a reason.
4. Never merge two people because of a name alone. Ask the user.
5. Never guess a quantity, size or product. Suggest, and let the user confirm.
6. Editing an approved order clears `finalizedAt`. Exports need an approved order, except the discrepancy report.
7. Text that starts with `=`, `+`, `-`, `@`, tab or return is neutralized in CSV and XLSX (`neutralizeFormula`).
8. Plan limits live in `src/core/billing/plans.ts` and are decided by `decideExport`. The server calls it. Hiding a button is never the check.
9. The browser can read its own rows through RLS but can't write any table. Writes go through API routes and `service_role` functions that check membership again.
10. No customer data in logs, analytics, error reports or third-party services. No external AI.
11. Never add a production bypass for accounts or billing. Local mode refuses to build with Stripe keys or on Vercel production.
12. Live Stripe keys, a public launch and customer contact all need the owner's explicit approval.

## Standards

- TypeScript strict with `noUncheckedIndexedAccess`. No `any`.
- Validate everything that crosses a boundary with Zod (`src/core/schema.ts`): request bodies, stored orders, webhooks.
- User-facing text: plain, specific, says what to do next. No made-up statistics, testimonials or customers.
- WCAG 2.2 AA: real labels, visible focus, never color alone. Test at 390 px and 1360 px, light and dark.
- Dates typed by users are plain `YYYY-MM-DD` strings. Timestamps are ISO UTC.
- Next.js 16: there is no `proxy.ts` on purpose (see ARCHITECTURE.md). `params` and `searchParams` are promises. Its docs are in `node_modules/next/dist/docs`.
- Small commits. Update TASKS.md and CHANGELOG.md with the change. Never claim a test passed without running it.
