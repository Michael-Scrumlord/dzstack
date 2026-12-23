# tillsettle

The nightly settlement for the market's card-and-cash tills. During the day each till (`T01`, `T02`, ...) uploads its
sales in small batches. At night the job replays the day's uploads into a ledger, checks the ledger against each
till's end-of-day report (the Z report), and only if every till balances sends the takings to the bank.

## Run it

```bash
python3 -m tillsettle --date 2026-12-18     # one line per sale on stdout; exit status 1 if a till does not balance
python3 -m pytest -q
```

There is no upload server here: `tillsettle/feed.py` stands in for it and rebuilds a day's uploads from the date, the
same way every time. Last night's output is in `logs/`.

## What a till sends

An upload (`Upload`) is one batch of sales from one till:

| field | meaning |
|---|---|
| `upload_id` | the server's number for this batch |
| `terminal` | the till |
| `boot` | how many times the till had been switched on when it sent the batch |
| `received` | when the server got it |
| `sales` | the sales in it, oldest first |

Each sale (`Sale`):

| field | meaning |
|---|---|
| `seq` | receipt number, counted by the till since it was switched on |
| `sold_at` | when the sale was rung up (the till's clock, to the second) |
| `pence` | amount |
| `method` | `card` or `cash` |

The till keeps a batch until the server acknowledges it. With no acknowledgement it sends those sales again later,
also if it has been switched off and on in between. A sale that is sent again is identical to the first time
(`seq`, `sold_at`, `pence`, `method`); the batch around it gets a new `upload_id`.

A till's Z report (`ZReport`) gives its number of sales and their total for the whole day.

## Rules

- Every sale is charged once: a sale that arrives again is skipped, and no sale is left out.
- A till whose ledger count or total differs from its Z report makes the run fail, and nothing goes to the bank.

## Code

`settle.settle_day(uploads, z_reports, log)` does the whole run and returns a `Report` (`ok`, `ledger`, `short_lines`).
`ledger.py` holds the sales that were accepted, `reconcile.py` compares them with the Z reports, `fees.py` works out
the card fee on the bank transfer and `money.py` formats amounts.
