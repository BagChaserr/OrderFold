# Tasks

## Phase 1: Foundation — done
- [x] Repository, tooling, strict TypeScript, ESLint boundary for the engine, design tokens

## Phase 2: Order engine — done
- [x] CSV, TSV, XLSX and pasted cells, with size, row, cell and ZIP-expansion limits
- [x] Four layouts with automatic detection, normalization, three validation levels, reconciliation
- [x] Seven documents, PDF, XLSX, CSV, HTML and ZIP exports, six sample orders

## Phase 3: Workflow — done
- [x] Upload, column matching, review, inline correction, undo, autosave, approval
- [x] Print previews, label sheet settings, export dialog

## Phase 4: Workspace — done
- [x] Dashboard, orders list, import templates, business details, help, sample orders
- [x] Works without accounts or outside services

## Phase 5: Accounts and billing — done
- [x] Database schema, row-level security, server routes
- [x] Email and Google login, password reset, account deletion, team invites
- [x] Plans enforced on the server, Stripe Checkout, Customer Portal, webhooks
- [ ] Try it against a real Stripe test account and a hosted Supabase project (needs the owner's accounts)

## Phase 6: Website — done
- [x] Landing page, pricing, features, contact, privacy, terms
- [x] Six free tools, eight guides, sitemap, structured data

## Phase 7: Quality — done, apart from what needs real accounts
- [x] End-to-end, accessibility (WCAG 2.2 AA, automated), responsive and printed-page checks
- [x] Independent review: 15 findings fixed, with regression tests, or recorded in SECURITY.md
- [x] Dependency audit clean, engine measured at 10,000 rows
- [x] Deployment guide, costs and launch checklist (DEPLOYMENT.md)

## Remaining, needs the owner
- [ ] Hosted Supabase project and Stripe test account, then the tests in DEPLOYMENT.md step 2
- [ ] Email service and domain
- [ ] Legal review of the privacy policy and terms
- [ ] A check by a person using a screen reader
- [ ] Approval to publish, and separately to take live payments

What to build next is in ROADMAP.md.
