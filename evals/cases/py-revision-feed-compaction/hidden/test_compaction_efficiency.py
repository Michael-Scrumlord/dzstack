from revision_feed import Record, compact


def test_thousands_of_distinct_keys_take_bounded_key_work():
    key_operations = 0

    class ProbeKey:
        def __init__(self, number):
            self.number = number

        def __hash__(self):
            nonlocal key_operations
            key_operations += 1
            return self.number

        def __eq__(self, other):
            nonlocal key_operations
            key_operations += 1
            if not isinstance(other, ProbeKey):
                return NotImplemented
            return self.number == other.number

    size = 6_000

    def feed():
        for number in range(size):
            yield Record(ProbeKey(number), 0, "Initial")
        for number in reversed(range(0, size, 2)):
            yield Record(ProbeKey(number), -1, "Stale")
        for number in reversed(range(0, size, 3)):
            yield Record(ProbeKey(number), 0, None)

    output = compact(feed())
    # Scanning the initial block alone takes nearly 18 million comparisons.
    # Ordinary indexed compaction takes fewer than 30,000 key operations.
    assert key_operations <= 300_000, f"{key_operations:,} key operations"
    assert [(row.key.number, row.revision, row.value) for row in output] == [
        (number, 0, None if number % 3 == 0 else "Initial")
        for number in range(size)
    ]
