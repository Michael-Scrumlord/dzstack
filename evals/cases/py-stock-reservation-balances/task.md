We're seeing stock become available in the wrong warehouses after a hold has
had a partial shipment. One report came from a warehouse shipping its own
part of a split order before the warehouse we'd normally pick first. The
numbers went wrong on the next shipment or when the unshipped stock was put
back.

We've also had renewed holds drop out at their old expiry, and some stock
stay held past its new expiry. Some of these orders reuse the same reference
after an earlier hold closes. Please fix both issues and make sure the
balances are right when we restart from a journal we already have. The
warehouse routing, hold lifecycle, and journal contracts are in the README.

Run the suite from the repo root with `python3 -m pytest`.
