# Deployment

The app needs a host that runs Next.js (these steps use Vercel), a Supabase project and a Stripe account.
**Nothing here has been done yet.** The code was tested with a local Supabase stack and a stand-in for
Stripe. No real account was used, and publishing or taking live payments needs the owner's approval.

Work through the steps with Stripe in test mode first.

## 1. Supabase

1. Create a project at https://supabase.com/dashboard. Pick a region near your customers and keep the database password.
2. Create the tables from this repository:
   ```bash
   pnpm exec supabase login
   pnpm exec supabase link --project-ref YOUR_PROJECT_REF
   pnpm exec supabase db push --remote --dry-run   # Shows what will run
   pnpm exec supabase db push --remote
   ```
   Don't push `config.jsonc`: its addresses are for your own computer.
3. **Authentication, URL configuration.** Site URL: `https://YOUR_DOMAIN`. Redirect URLs: `https://YOUR_DOMAIN/**`.
4. **Authentication, Email provider.** Keep *Confirm email* on. Set the minimum password length to 10.
5. **Authentication, Email templates.** Paste `supabase/templates/confirmation.html` into *Confirm signup* and
   `supabase/templates/recovery.html` into *Reset password*. The links don't work with the default templates.
6. **Authentication, SMTP.** Connect an email service such as Resend and verify your domain. Supabase's built-in
   sender is only for trying things out and stops after a few emails an hour.
7. Optional: **Google login.** Create an OAuth client in Google Cloud with the callback address Supabase shows,
   paste its ID and secret into Supabase, and set `NEXT_PUBLIC_GOOGLE_LOGIN=on`.

## 2. Stripe, in test mode

1. Turn on test mode (or open a sandbox) at https://dashboard.stripe.com.
2. Create four products, each with one USD price:

   | Product | Price | Variable |
   | --- | --- | --- |
   | Starter | $9.00 monthly | `STRIPE_PRICE_STARTER` |
   | Professional | $19.00 monthly | `STRIPE_PRICE_PROFESSIONAL` |
   | Business | $39.00 monthly | `STRIPE_PRICE_BUSINESS` |
   | Order unlock | $4.99 one time | `STRIPE_PRICE_ORDER_PASS` |

   Use the IDs that start with `price_`. If you change a price, change `src/core/billing/plans.ts` too.
3. **Settings, Billing, Customer portal.** Allow customers to update cards, see invoices, cancel, and switch
   between the three monthly plans. Without this last one, upgrades from a paid plan have nowhere to go.
4. **Developers, Webhooks.** Add an endpoint at `https://YOUR_DOMAIN/api/billing/webhook` with these events:
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`,
   `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.paused`,
   `customer.subscription.resumed`. Copy its signing secret.

To test on your own computer, put the Supabase and Stripe test values in `.env.local`, run `pnpm dev`, then:

```bash
stripe listen --forward-to localhost:3000/api/billing/webhook   # Prints the webhook secret to use
```

Pay with card `4242 4242 4242 4242`, any future date and any CVC. Then check each of these: subscribe, switch
plan in the portal, cancel, a failing card (`4000 0000 0000 0341`), and a one-time unlock.

## 3. Environment variables

| Variable | Secret | Value |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | | `https://YOUR_DOMAIN`, no slash at the end |
| `NEXT_PUBLIC_CONTACT_EMAIL` | | A mailbox someone reads |
| `NEXT_PUBLIC_SUPABASE_URL` | | Supabase, Project settings, API |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | | Same page, the publishable key |
| `NEXT_PUBLIC_GOOGLE_LOGIN` | | `on`, only after step 1.7 |
| `SUPABASE_SECRET_KEY` | Yes | Same page, the secret key |
| `VISITOR_HASH_SECRET` | Yes | `openssl rand -hex 32` |
| `STRIPE_SECRET_KEY` | Yes | Starts with `sk_test_` for now |
| `STRIPE_WEBHOOK_SECRET` | Yes | From step 2.4 |
| `STRIPE_PRICE_*` | | From step 2.2 |
| `ALLOW_LIVE_BILLING` | | Leave unset. `yes` lets live keys work |

Never set `NEXT_PUBLIC_APP_MODE` on a real deployment. Without the Stripe values the site works and says that
paid plans aren't available yet.

## 4. Vercel

1. Import the GitHub repository. The defaults are right: Next.js, `pnpm build`, Node.js 22.
2. Add the variables above to **Production**. For **Preview**, use a second Supabase project or leave previews off.
3. In project settings, set the function region close to the Supabase region.
4. Deploy, add your domain, then deploy again so `NEXT_PUBLIC_SITE_URL` is built in.

Another host works if it runs `pnpm build && pnpm start`, streams responses, and replaces `x-forwarded-for`
with the visitor's real address.

**Database changes later:** add a file with `pnpm exec supabase migration new NAME`, test it with
`supabase db reset` and `pnpm test:db`, then push it before deploying code that needs it.
**Going back:** promote the previous deployment in Vercel. Restore data from a Supabase backup.

## 5. Monthly cost

List prices in USD on December 24, 2026, before tax.

| Service | Trying it out | Launch | About 500 active shops |
| --- | --- | --- | --- |
| [Vercel](https://vercel.com/pricing) | Free | $20 (Pro, one seat, includes $20 of usage) | $20 to $40 |
| [Supabase](https://supabase.com/pricing) | Free (pauses after a week without use) | $25 (Pro, daily backups) | $25 to $50 |
| [Resend](https://resend.com/pricing) | Free | Free (3,000 emails a month, 100 a day) | $0 to $20 |
| Domain | $0 | About $1 | About $1 |
| **Total** | **$0** | **About $46** | **About $46 to $111** |

The last column is an estimate. It assumes 20 orders a month per shop, about 100 KB per saved order (1 GB a month
at most) and under a second of server time per export. Vercel's free plan is meant for personal projects, so check its fair-use terms before
using it for a business.

[Stripe](https://stripe.com/pricing) takes 2.9% + $0.30 per US card payment, plus 0.7% on subscriptions:

| Sale | Fees | You keep |
| --- | --- | --- |
| Starter, $9 | $0.62 | $8.38 |
| Professional, $19 | $0.98 | $18.02 |
| Business, $39 | $1.70 | $37.30 |
| One order, $4.99 | $0.44 | $4.55 |

So three Professional customers cover the launch cost. Stripe Tax, if you need it, starts at 0.5% per sale.

## 6. Launch checklist

**Owner**
- [ ] Confirm that the name OrderFold is free to use, and register a domain
- [ ] Have a lawyer review the privacy policy and terms. The current text is a draft
- [ ] Choose a contact mailbox
- [ ] Decide on prices and a refund rule
- [ ] Ask an accountant whether you must collect sales tax. No tax is added today
- [ ] Try three real orders from real shops, and compare every count by hand
- [ ] Print the labels on real label sheets

**Setup**
- [ ] Steps 1 to 4 done with Stripe in test mode
- [ ] Sign up, reset a password and delete an account on the real site
- [ ] Run every Stripe test in step 2, and check that no webhook failed
- [ ] Two accounts can't see each other's orders
- [ ] Supabase: run the Security Advisor, turn on backups
- [ ] Two-factor login on GitHub, Vercel, Supabase, Stripe and the domain registrar
- [ ] An uptime check on `/help`, and an alert for errors in Vercel's logs. Search them for `TwoSubscriptions`

**Going live, only with the owner's explicit approval**
- [ ] Create the products, portal settings and webhook again in live mode
- [ ] Replace the Stripe values, set `ALLOW_LIVE_BILLING=yes` and redeploy
- [ ] Buy a plan with a real card, then refund it
- [ ] Submit `https://YOUR_DOMAIN/sitemap.xml` to Google Search Console
