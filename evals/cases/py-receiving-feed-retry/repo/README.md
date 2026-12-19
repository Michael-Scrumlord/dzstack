# Dock Ledger

Dock Ledger records carton receipts at a warehouse and exports a CSV for the
inventory desk. It uses a local SQLite journal and runs with the Python 3.11
standard library. The desk keeps one CSV and one checkpoint for each feed.

## Record receipts

```sh
python3 -m dockledger record --journal receipts.db R1 north 12
python3 -m dockledger record --journal receipts.db R2 north 8
```

Each receipt has an ID, a dock code, and a positive carton count. The journal
keeps one entry per receipt ID. Recording an ID again leaves its original
entry in place. The journal assigns a sequence number in recording order.

## Export the feed

Save a JSON object such as `{"north": "North dock"}` to `docks.json`. Receiving
staff can record a receipt before the desk adds its dock code to this file.
An export reports an error if it encounters a receipt whose dock code has
no configured name.

```sh
python3 -m dockledger export --journal receipts.db --dock-names docks.json \
    --csv receiving.csv --checkpoint receiving.json --page-size 2
```

The CSV contains `receipt_id,dock,cartons`. Export visits receipts in journal
sequence order, appends rows to the CSV, and writes a header when the CSV is
empty. The checkpoint stores the last completed sequence in a JSON file.
Export starts after that sequence, or at the beginning if the checkpoint is
absent, and saves progress after each completed page. The command prints the
number of rows exported on a successful run. Run one export at a time for a
given CSV and checkpoint.

## Run the tests

```sh
python3 -m pytest
```
