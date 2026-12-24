# Security and privacy

Report a problem to the contact address on the site. Don't open a public issue.

## Protections

| Risk | What stops it |
| --- | --- |
| One shop reading another's orders | Row-level security, plus a membership check in every server function. Covered by `pnpm test:db` and the cloud browser tests |
| Browser writing data directly | No table can be written by the browser's key |
| Skipping plan limits | The server decides every export and holds the usage count under a lock |
| Forged or repeated webhooks | Signature and age are checked. State is always read back from Stripe |
| Accidental real charges | Live Stripe keys are refused unless `ALLOW_LIVE_BILLING=yes` |
| Cross-site requests | Changes need a header that other sites can't send, and cookies are SameSite |
| Hostile spreadsheets | Limits on file size, expanded size, sheets, rows and cells. Formulas and macros are never run |
| Formula injection in exports | Cells that start with `=`, `+`, `-`, `@`, tab or return are neutralized in CSV and Excel |
| Script injection | React and the HTML exporter escape everything. Previews run in a frame that blocks scripts. A content security policy is set |
| Password guessing | Supabase Auth limits, a 10-character minimum, and the same answer whether or not an email exists |
| Abuse | Rate limits per account or visitor. Visitor addresses are stored only as a keyed hash |

## Privacy

- Uploaded files are read in the browser and never sent. In cloud mode the parsed order is stored in the
  owner's Supabase project once the person has an account. A visitor's order is sent only to make an export and isn't kept.
- No order contents, names or file names appear in logs or analytics events. No analytics provider is connected.
- No order data goes to any AI service.
- People can download all their data, delete any order and delete their account. Deleting an account
  deletes the Stripe customer, which ends every subscription, and the workspaces the person owns.

## Known limits

- **Inline scripts are allowed by the content security policy.** Next.js needs them for static pages. A nonce
  would make every page dynamic. Scripts from other sites are still blocked.
- **Monthly usage follows the order's ID.** Someone calling the API by hand could replace an order's contents
  and export it again under the same count or one-time purchase. The app has no way to import a file into an existing order.
- **Visitor limits follow the network address**, so people behind one office connection share them. Accounts don't have this limit.
- **`x-forwarded-for` is trusted.** This is right on Vercel. Behind another host, make sure it overwrites that header.
- Two-factor login and an audit log of who changed an order in a team are not built.
- An independent review of the code was done during the build (not a professional penetration test). Its 15 findings are fixed or listed here.

## Secrets

Only `.env.example` is in Git. `SUPABASE_SECRET_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` and
`VISITOR_HASH_SECRET` belong in the host's environment settings. If one leaks, replace it at the provider first,
then in the host.
