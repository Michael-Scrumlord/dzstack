# Usage Ledger

Usage Ledger turns a month's metered service activity into an invoice. The preview
screen and monthly billing export both call `buildInvoice(request)` from
`src/invoice.ts`. The request and return types are exported there too. The
calculator returns the invoice without changing the request or its entries.

Run `node --test` from the project root with Node 24 or later. There are no
dependencies to install.

## Activity included on the invoice

- Each invoice is for one account and one UTC calendar month. `period` is
  `YYYY-MM`, and entry timestamps are UTC ISO strings such as
  `2024-02-29T23:59:59Z`.
- An entry appears only when its account and timestamp match the request and its
  status is `posted`. Rows stay in input order. IDs are copied verbatim, and
  repeated IDs each get their own row.
- Each row includes the entry ID as `id`, along with its `kind`, `meter`,
  `description`, `amountCents`, and `taxCents`. The descriptions are
  `Storage` and `Delivery`, with ` credit` appended for credit rows.

## Rates, proration, and tax

- Storage costs 125 cents per unit and delivery costs 75 cents per unit.
  Quantities are nonnegative whole units. An omitted `activeDays` means the
  whole month. A supplied value is a whole number from zero through the number
  of calendar days in the requested month, including leap days.
- Multiply quantity by the unit price and by the fraction of the month active.
  Round each row to whole cents, with half a cent rounding up. Apply the credit
  sign after rounding. A zero amount stays zero and still produces a row.
- Domestic invoices tax storage at 10%. Delivery and all activity on exempt
  invoices have zero tax. For taxable rows, calculate tax from the rounded row
  amount, round its magnitude to whole cents with halves up, then apply the row
  sign. Tax is rounded separately on each row, including credit rows.

## Invoice totals and balance

- `accountId` and `period` come from the request. `subtotalCents` and
  `taxCents` are the separate sums of the row amounts and row taxes.
  `totalCents` is their sum before applying any account credit. These totals
  can be negative. An invoice with no matching activity has empty `lines`
  and zero totals.
- `openingCreditCents` is the available account credit in whole cents. It
  defaults to zero. Apply at most the positive invoice total, recording the
  amount as `creditAppliedCents` and the remaining payable amount as
  `amountDueCents`. Both are zero when the total is zero or negative.
- `closingCreditCents` is the unused opening credit plus the magnitude of
  any negative invoice total. A credit row reduces the invoice itself, while
  opening credit is a balance carried in from a previous invoice.
