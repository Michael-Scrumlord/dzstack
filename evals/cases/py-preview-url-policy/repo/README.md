# Link preview worker

This package builds a title and description card for links submitted to an
editorial dashboard. The dashboard owns the DNS resolver and the HTTP adapter.
The worker decides whether each request is permitted and tells the adapter
which address to use. The adapters handle all network access.

Run the suite at the repository root with `python3 -m pytest -q`. The tests
use in-memory DNS answers and responses.

## Using the worker

```python
from linkpreview import Origin, PreviewClient, Response

def resolve(host):
    return {"articles.example.com": ["192.0.2.18"]}[host]

def fetch(url, address):
    # A production adapter connects to address and uses the URL host for
    # HTTP authority and HTTPS verification. Each call makes one request.
    return Response(200, {"Content-Type": "text/html"}, b"<title>Daily Brief</title>")

client = PreviewClient(
    origins=[Origin("https", "articles.example.com")],
    networks=["192.0.2.0/24"],
    resolver=resolve,
    fetcher=fetch,
)
card = client.preview("https://articles.example.com/brief")
assert card.title == "Daily Brief"
assert card.url == "https://articles.example.com/brief"
```

`Origin` takes a scheme, a bare DNS host, and an optional integer port.
`PreviewClient` takes the trusted origin and network configuration, the two
adapters, and an optional `max_redirects` (default 3, a nonnegative integer).
Invalid configuration raises `ValueError`. The result has `url`, `title`, and
`description` fields. The URL identifies the final fetched resource.

Policy decisions raise `PreviewRejected`. A resolver or fetcher `OSError`
or an unusable final HTTP response raises `PreviewUnavailable`. Both extend
`PreviewError`. The text of an exception is for logging.

## URL and origin policy

Only absolute HTTP and HTTPS URLs with a DNS name are accepted as submissions.
Origin matching is exact on the scheme, normalized host and effective port.
Only explicitly configured subdomains match. Configuration and submitted
URLs use the same DNS-name rules. Scheme and DNS host case are ignored. A single
terminal DNS root dot is equivalent to its absence.

International names use Python's built-in IDNA codec, label by label. The
separator is the ASCII period. After IDNA encoding and lowercasing, each label
has 1 to 63 ASCII letters, digits or hyphens, and begins and ends with a letter
or digit. The full DNS name is at most 253 characters after removing the root
dot. The last label must contain an ASCII letter and cannot be a hexadecimal
number (`0x` followed by zero or more hex digits). Empty labels, literal IPs (including
bracketed addresses), and DNS names encoded with percent escapes are rejected.

Explicit ports in URLs must consist of one to five ASCII decimal digits and
have a value from 1 to 65535. A leading zero is allowed. The default ports
are 80 for HTTP and 443 for HTTPS. An explicit default port and an omitted
port identify the same origin. A configured non-default port must be matched
exactly. Empty ports and user information, even an empty username, are rejected.

Reject a URL containing literal ASCII controls (including DEL), any Unicode
whitespace or a backslash anywhere in the string before parsing. The same
rule applies to raw redirect locations before any resolution takes place.
There is no percent decoding in the authority or during this raw-input check.

The URL given to the fetcher and reported in the card uses the lowercase
scheme, ASCII normalized host and numeric port (omitted for the default).
Use `/` for an empty path, drop fragments, and omit an empty query. Keep
nonempty paths and queries verbatim after resolving any redirect reference.
This preserves percent escapes, duplicate parameters and query ordering.

## Address policy

For each permitted URL, invoke the resolver with the normalized ASCII host.
The resolver returns an iterable of address strings. It may return a mix of
IPv4 and IPv6. Read and validate the complete answer before calling the
fetcher. The answer must be nonempty and every entry must be an IP literal
in at least one configured network of the same family. Supply networks in
CIDR notation with host bits clear. Reject scoped IPv6 addresses and
IPv4-mapped IPv6 addresses
even when a configured range contains them. Hostnames and alternate IPv4
spellings are invalid resolver answers.

Use the first answer in resolver order, in standard `ipaddress` string form,
as the second argument to `fetcher(url, address)`. The address is pinned to
that request. The adapter must connect to it without resolving the host
again or following redirects. Every new hop needs a fresh lookup, including
a hop on the same origin. A denied URL must reach neither adapter. A denied
DNS answer must never reach the fetcher.

## Redirects

Follow 301, 302, 303, 307 and 308. Read the Location header case-insensitively.
A missing or empty Location is a policy rejection. Locations may be absolute,
network-path references (`//host/path`), root-relative paths, relative paths
or query-only references. Resolve them against the canonical URL of the current
request. Absolute and network-path references supply their own authority. A
path beginning with a slash replaces the current path, and a relative path
starts in the current path's directory. During resolution, process literal
dot segments (`.` stays in the directory, `..` moves up one level, bounded by
the root) and preserve empty segments and percent escapes. A new path uses
the reference's query, if any. A query-only reference replaces the query,
including clearing it when the reference is just `?`. A fragment-only
reference retains the path and query. A reference with a scheme must be an
absolute URL, and a reference beginning with `//` must have an authority.

Apply the full URL and address policy on every hop. A redirect from HTTPS
to HTTP is rejected even if the HTTP destination is allowlisted. Redirects
across approved origins and upgrades from HTTP to HTTPS are permitted.
Location attached to another response status has no effect.

The redirect limit counts followed hops, so a terminal response at exactly
the limit is accepted. A redirect that would exceed the limit is rejected
before the next lookup. A repeated canonical URL in a single preview is
a policy rejection before another lookup, including when the repeat differs
only in DNS case, root dot, default port or fragment. Each preview starts
with a fresh limit and visited set.

## Rendering the card

The final response must have a 2xx status, the `text/html` media type and no
more than 256 KiB of body data. Use a declared charset when Python recognizes
it and otherwise decode as UTF-8, replacing undecodable bytes. Use the
first nonempty title and the first nonempty meta description, collapsing
runs of whitespace. Both fields default to the empty string. Only the final
response contributes card content.
