# Waypost

Waypost routes HTTP request paths and generates links from named routes. It works
with a server's raw request target, before framework-level URL decoding. It has
no dependencies. Run the suite with `node --test` from the project directory
using Node 24.

```ts
import { Router } from './src/index.ts'

const router = new Router()
router.add({ name: 'edition', method: 'GET', pattern: '/editions/:volume' })
router.add({ name: 'asset', method: 'GET', pattern: '/assets/*parts' })

router.match('GET', '/editions/next') // { name: 'edition', method: 'GET', params: { volume: 'next' } }
router.allowedMethods('/editions/next') // ['GET', 'HEAD']
router.href('asset', { parts: ['print', 'cover.svg'] }) // '/assets/print/cover.svg'
```

## Patterns

- A pattern starts with `/`. The root pattern is `/`. Interior empty segments
  are invalid. A final slash is permitted and is recorded on the route.
- Segments are case sensitive. A literal is decoded once when it is
  registered. Percent-encode a literal leading `:` or `*`, or literal
  `?` or `#` anywhere in a segment. Raw `?` and `#` are reserved syntax.
- `:name` captures exactly one segment as a string. `*name` captures the
  remaining segments as an array of strings, possibly empty, and must appear
  last. Names match `[A-Za-z_][A-Za-z0-9_]*` and can appear only once in a
  pattern, across all types of captures.
- `add({ name, method, pattern })` registers one route and returns the router.
  Route names must be nonempty and unique across methods. Overlapping routes
  and identical patterns with different route names are allowed. A rejected
  registration leaves the router as it was before the call.

## Request targets and methods

- `match(method, target)` returns `{ name, method, params }` for the winning
  route, or `null`. `params` contains only captures from that route.
- Supply an origin-form target such as `/books/a?preview=1`. Waypost ignores
  text from the first raw `?` or `#` onward. It splits the remaining path at
  raw slashes and then decodes each segment exactly once. An encoded slash
  belongs to its original segment. Encoded `?` and `#` are data, and `+`
  stays a plus. Dot segments are treated as ordinary segments.
- Paths that lack a leading slash, contain interior empty segments, or
  have malformed percent escapes or encoded UTF-8 do not match any route.
- By default, a single final slash on a nonroot path makes no difference to
  matching. With `new Router({ trailingSlash: 'strict' })`, a nonroot path
  must have the final slash exactly when the pattern has one. If a pattern
  expands to zero segments, its path is `/` in both modes regardless of
  whether the pattern ends with a slash.
- Method names are case insensitive and normalized to uppercase. A HEAD
  request uses matching HEAD routes if there are any, and falls back to
  matching GET routes otherwise. The returned method is the registered
  method in uppercase.
- `allowedMethods(target)` returns the distinct registered methods that can
  match the target, sorted in ascending order. A matching GET guarantees HEAD
  in the result. A bad or unmatched target returns an empty array.

## Route precedence

Within the chosen method, compare the parts that match the path from left to
right. A literal beats a named parameter, which beats a wildcard. The first
difference decides, regardless of how many literals come later. A wildcard
occupies one position in this comparison, including when it captures zero
segments. Ending the route beats an otherwise identical match with a leftover
empty wildcard. When the compared shapes tie, the earlier registration wins.

## Link generation

- `href(name, params = {})` expands that named route. It throws for unknown
  names or invalid values. Required parameters must be own properties of
  `params` with nonempty string values. Wildcards must be own properties with
  an array of nonempty strings, with `[]` valid. Unused properties are ignored.
- Every segment is encoded individually using `encodeURIComponent`, including
  registered literals. Slashes in parameter values become `%2F`, and a literal
  percent sign in a value is encoded too. There is no query string in the
  result. The result uses the pattern's declared final slash, except that a
  zero-segment result is always `/`.
- Generation expands the named pattern with the supplied values. When different
  expansions yield the same path, matching still follows the precedence
  rules and may select a different route or assign the captures differently.
