# Relay Replies

Relay Replies builds response descriptors for gateway routes. The gateway adapter
uses the descriptor's status, headers, and body to send the HTTP response. The
helper is independent of the adapter and needs no package installs.

```ts
import { createResponder } from './src/index.ts';

const reply = createResponder({ headers: { 'Cache-Control': 'no-store' } });
const response = reply.json({ ok: true }, {
  status: 201,
  headers: { 'X-Relay-Region': 'west' },
});
```

Run the test suite with Node 24 or later and `node --test` from this directory.

## Responses

`createResponder` accepts optional default `headers`. The returned responder has
three methods. Each returns `{ status, headers, body }`.

- `json(data, options?)` serializes JSON with `JSON.stringify`, uses status 200 by
  default, and provides `application/json; charset=utf-8` as the content type.
- `text(body, options?)` uses the given string as the body, uses status 200 by
  default, and provides `text/plain; charset=utf-8` as the content type.
- `empty(options?)` uses an empty string as the body, uses status 204 by default,
  and supplies no content type.

All three methods accept optional `status` and `headers` in `options`. Header names
are lowercased in the descriptor. Matching is case-insensitive. Method headers
override responder defaults, which override the content type supplied by the
method. Within a single input record, the last entry for a case-insensitive name
wins. A value is a string or an array of strings. A repeated header such as
`Set-Cookie` keeps its values in array form and in input order. Each string value
is trimmed with `String.prototype.trim()` for output. Header values may be empty.

## Header input rules

A name must be nonempty. It can contain ASCII letters, digits, and the punctuation
in this line, with no whitespace:

```text
!#$%&'*+-.^_`|~
```

A value may contain horizontal tab (U+0009), printable ASCII (U+0020 through
U+007E), and Latin-1 characters U+0080 through U+00FF. This byte-oriented contract
allows spaces, punctuation, and existing Latin-1 values such as `café`. Reject
other characters, including carriage return, line feed, NUL, and DEL.

Check the original names and strings in both the responder defaults and the
per-response headers, including every member of an array. Invalid input must
throw before a response descriptor is returned, even if trimming or a later
header with the same name would have discarded the invalid characters or value.
