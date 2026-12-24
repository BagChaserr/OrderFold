# Product

**Who it is for.** Small custom-apparel shops, team and club organizers, schools and fundraisers who
collect orders in spreadsheets and then rebuild them by hand into paperwork.

**The promise.** One spreadsheet in. Every document out, with the same count on each.

## What it does

1. **Import** .xlsx, .csv, .tsv or pasted cells. Four layouts are detected: one garment per row, a size
   grid, several products per person, and a personalization roster.
2. **Review.** Errors must be fixed. Warnings must be fixed or accepted. Notes are for information.
   The spreadsheet's own values are kept beside every correction.
3. **Approve.** Possible only when no errors remain, every warning is settled and the counts agree.
   Any later edit asks for approval again.
4. **Produce** seven documents: order summary, purchasing list, production worksheet, packing slips, bag
   labels, personalization list and discrepancy report. The quantity check is shown on the order.
5. **Keep** orders, import templates and business details for next time.

## Rules the product never breaks

- A garment with two prints is one garment to buy and two print jobs.
- People who share a name stay separate until an email, phone, order number or the user joins them.
- Every row in the file is accounted for: imported, blank, heading, total or empty.
- Quantities, sizes and products are never guessed. The app suggests and the user confirms.
- Jersey numbers and names print exactly as written, zeros, accents and capitals included.

## Plans

Prices and limits live in `src/core/billing/plans.ts`. They are starting points to test, not validated prices.

| | Free | Starter | Professional | Business |
| --- | --- | --- | --- | --- |
| Per month | $0 | $9 | $19 | $39 |
| Garments per order | 15 | 100 | 1,000 | 10,000 |
| Orders exported per month | 5 | 10 | 100 | 500 |
| Saved orders | 3 | 50 | 1,000 | 10,000 |
| Documents | Summary, purchasing, production, report | + packing slips | All | All |
| Formats | PDF | + Excel, CSV | + web page, ZIP | Same |
| Logo, import templates | | | Yes | Yes |
| Team, business profiles, bulk actions | | | | 10 people, 10 profiles |

A single order can be unlocked for $4.99, up to 1,000 garments. Sample orders are always free.

## Not in scope today

Artwork proofs, inventory, supplier ordering, customer storefronts, shipping labels and accounting.
