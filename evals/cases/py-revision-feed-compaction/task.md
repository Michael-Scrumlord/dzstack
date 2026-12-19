Our revision feed imports are getting slow now that a dump can have around 10,000
rows. It's especially noticeable when the rows cover thousands of different keys.
Can you speed up compaction so the work grows roughly in proportion to the number
of rows?

Please keep the output the same. We replay exports, so both the record that wins
and its position in the output matter, including when a key gets deleted and later
comes back. Some of our Python callers stream the records from a generator and
use keys other than strings.

You can run the project tests with `python3 -m pytest`.
