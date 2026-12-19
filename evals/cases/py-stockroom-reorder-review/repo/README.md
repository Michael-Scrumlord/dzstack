# Stockroom

Stockroom is a command-line parts counter for a small shop. It keeps the item catalog and movement log in one SQLite file. Keep using the same database file when updating the tool. An update must preserve the catalog, balances, and movement history without a manual export or reset.

Run the commands from this directory with Python 3.11 or newer. No application dependencies are needed.

```sh
python3 -m stockroom --db parts.sqlite3 add SPACER "Nylon spacer"
python3 -m stockroom --db parts.sqlite3 adjust SPACER 24 "supplier delivery"
python3 -m stockroom --db parts.sqlite3 adjust SPACER -3 "assembly bench"
python3 -m stockroom --db parts.sqlite3 list
python3 -m stockroom --db parts.sqlite3 history SPACER
```

Each SKU is unique. Registering an item adds it to the catalog with an on-hand count of zero and creates no movement. Each adjustment adds a signed, nonzero integer to the movement log. A negative on-hand count is allowed when a withdrawal gets logged before the matching delivery is entered.

`list` prints all registered items in SKU order, including items with no movement history. `history` prints one item's movements in entry order. Both commands print a header followed by tab-separated rows. Each write command is silent on success. An unknown SKU or other invalid operation exits with an error.

Run the test suite with `python3 -m pytest`.
