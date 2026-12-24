# Architecture

One Next.js application. The order engine is a separate layer with no framework in it, so the browser,
the server and the tests all run the same code.

```
src/
  core/         The engine. Pure TypeScript, enforced by ESLint
    import/       Files and pasted text to raw cells, with size limits
    build/        Layout and column detection, raw cells to order items
    normalize/    Sizes, colors, quantities, text
    validate/     Errors, warnings, notes and their one-click fixes
    aggregate.ts, reconcile.ts, people.ts   Counts, cross-checks, who is who
    documents/    Order to document (a neutral description of tables and labels)
    export/       Document to PDF, XLSX, CSV, HTML, ZIP
    billing/      Plans, limits and the export decision
    samples/, tools/, order.ts, schema.ts, types.ts
  server/       Server-only: accounts, orders, billing, rate limits
  lib/          Browser: storage, account state, engine worker
  app/          Routes: (site) public, (app) application, (auth) login, api
  components/   Interface
  content/      Text of the guides and tools
supabase/       Database migration, email templates, local configuration
tests/          unit, db, e2e (local and cloud), support (stand-in for Stripe)
```

## How an order moves

```
file -> RawSheet -> ImportConfig (detected, then confirmed) -> Order
Order -> validateOrder / reconcile -> approval
Order -> buildDocument -> preview, PDF, XLSX, CSV, HTML
```

- `Order.items` is the only source of counts. Nothing stores a total that could go stale. Validation issues,
  recipients and documents are computed each time.
- `order.ledger` has one entry per spreadsheet row, so a skipped row always has a reason.
- `item.raw` keeps what the spreadsheet said. `order.changes` keeps what the user changed.
- An accepted warning is stored by an ID that depends on the data, so it comes back if the data changes.
- Reading a file runs in a web worker. In cloud mode uploads are still read in the browser. The server
  receives the parsed order, never the file.

## Two modes

| | Local | Cloud |
| --- | --- | --- |
| Turned on by | No Supabase variables in development, or `NEXT_PUBLIC_APP_MODE=local` | Supabase variables |
| Orders kept in | The browser (IndexedDB) | Postgres. A visitor who isn't logged in uses the browser |
| Exports made in | The browser | The server, after the plan check |
| Limits | None | By plan |

A production build without Supabase variables fails unless local mode is asked for by name. Local mode
refuses to build with a Stripe key or as a Vercel production deployment.

## Accounts, data and billing

- The browser talks to Supabase Auth directly to log in, so its rate limits see each person's address.
  Everything else goes through `/api`.
- Each request loads the person's workspaces with one database function (`account_context`). The active
  workspace comes first. People can switch between their own workspace and teams they joined.
- Tables allow members to read through row-level security, and nobody to write. Writes run in functions
  that only the server may call and that check membership again.
- Saving an order sends the version it was based on. A stale version gets a conflict message instead of
  overwriting a teammate.
- `POST /api/exports` validates, checks approval and counts, applies `decideExport`, counts the order once
  a month (`claim_export`, under a lock) and renders the file. Nothing about a plan is decided in the browser.
- Stripe is the source of truth for subscriptions. A webhook only says *look again*: the server reads the
  customer's subscriptions from Stripe and stores the result, so late, repeated and out-of-order events are
  harmless. Checkout refuses a second subscription and closes checkout pages open in other tabs.

## Decisions and departures from the original brief

| Decision | Why |
| --- | --- |
| Own PDF layout on jsPDF | Repeated headings, label grids and Unicode names need exact control, and it avoids another dependency |
| ExcelJS 4.4 with two overridden dependencies | Its own versions have published advisories (see `pnpm-workspace.yaml`) |
| shadcn-style components written by hand on Radix | Same patterns, fewer files and no unused variants |
| TypeScript 6 and ESLint 9, not 7 and 10 | The lint plugins didn't support the newer versions when this was built |
| No `proxy.ts` | Public pages stay static. Sessions refresh in route handlers |
| Recipients and validation issues are not tables | They are derived. Storing them would create a second source of truth |
| No separate job queue | The largest supported order exports in seconds. Revisit above 10,000 garments |

## Speed

`pnpm bench` on a 4-core container: 10,000 rows are read, imported and checked in about 0.5 s. 10,000-row
packing slips take about 2.3 s and bag labels 2.8 s.
