# Relaybox configuration

Relaybox forwards event batches to HTTP receivers. The worker and the startup
diagnostics read the same resolved configuration. This package contains the
configuration loader, with no runtime dependencies.

Run the tests with Node 24 or later.

```sh
node --test
```

## Loading a configuration

```ts
import { dumpConfig, loadConfig } from "./src/index.ts";

const config = loadConfig({
  files: ["./shared.json", "./site.json"],
  env: {
    RELAY_LISTENER__PORT: "8080",
    RELAY_ROUTES__REPORTING__TARGET: "https://reports.example.org/events",
  },
  overrides: { delivery: { enabled: false } },
});

console.log(dumpConfig(config));
startWorkers(config);
```

`loadConfig` is synchronous. All options are optional. The built-in configuration
is the base, followed by each JSON file in the given order, the environment, and
finally the in-process overrides. Omit `env` to use `process.env`, or pass
`env: {}` to keep the ambient environment out. Each file and the override object
is a sparse patch. Evaluate each patch against the result of all preceding
layers, including the defaults.

Ordinary objects merge field by field, including the nested `delivery.retry`
object. Omission preserves the lower value, and explicit `false`, `0` where
allowed, and empty strings are values. The `delivery.tags` array replaces the
previous array as a whole, even when empty. `delivery.signingKey` accepts a string
or `null`. Each load is independent. Loading and dumping leave the input
objects untouched.

The listener starts on `127.0.0.1:3000`. Delivery is enabled with batch size 50,
no tags, a null signing key, and retry settings of 3 attempts, 250 ms minimum,
and 5000 ms maximum. The built-in route is `fallback` with target
`https://ingest.example.org/events`, the header `X-Relay-Source: relaybox`, and
auth with header `X-Relay-Token` and a null token.

## Route patches

`routes` is an ordered array. Each entry is addressed by its `id`, which starts
with a lowercase ASCII letter and contains only lowercase ASCII letters and
digits. A patch can contain each ID at most once.

- A patch without `routes` leaves the collection alone. An explicit
  `"routes": []` clears the entire collection.
- In a nonempty patch, process entries in the order given. An existing ID is
  updated in place. A new ID is appended. The entry
  `{"id": "fallback", "remove": true}` removes just that route and is a no-op
  when the route is absent. A removal cannot include settings. If a later layer
  recreates a removed route, append it as a new route with fresh defaults.
- New routes are enabled, have a 5000 ms timeout and no headers, start with
  `auth: null`, and follow the shared retry settings by default. They need a
  target by the end of the load, even if disabled. The built-in fallback uses
  those same settings except for the fields listed above.
- Fields within a route are sparse too. Route `retry.attempts` and
  `retry.delayMs` default to the final `delivery.retry.attempts` and
  `delivery.retry.minDelayMs` respectively. A number pins that field on the
  route even if the shared value changes later. A null field restores
  inheritance for that field. Setting the entire route `retry` to null restores
  inheritance for both fields. Higher retry objects merge field by field.
  Workers always receive numeric route retry settings.
- `headers` is a case-sensitive map of names to strings. An individual null
  header removes that key. An empty header map preserves existing keys.
- `auth` is either null or an object with `header` and `token` fields.
  Setting it to null discards both lower fields. An object patches existing
  auth, or starts from `{ "header": "Authorization", "token": null }` when
  auth is null. The token can be a string or null.

## Environment

The following environment variables are recognized. Variables with value
`undefined` and unrecognized names are ignored. The names are case-sensitive.

| Variable | Type |
| --- | --- |
| `RELAY_LISTENER__HOST` | string |
| `RELAY_LISTENER__PORT` | integer |
| `RELAY_DELIVERY__ENABLED` | boolean |
| `RELAY_DELIVERY__BATCH_SIZE` | integer |
| `RELAY_DELIVERY__TAGS` | comma-separated strings |
| `RELAY_DELIVERY__SIGNING_KEY` | string |
| `RELAY_DELIVERY__RETRY__ATTEMPTS` | integer |
| `RELAY_DELIVERY__RETRY__MIN_DELAY_MS` | integer |
| `RELAY_DELIVERY__RETRY__MAX_DELAY_MS` | integer |
| `RELAY_ROUTES__<ID>__TARGET` | string |
| `RELAY_ROUTES__<ID>__ENABLED` | boolean |
| `RELAY_ROUTES__<ID>__TIMEOUT_MS` | integer |
| `RELAY_ROUTES__<ID>__RETRY__ATTEMPTS` | integer |
| `RELAY_ROUTES__<ID>__RETRY__DELAY_MS` | integer |
| `RELAY_ROUTES__<ID>__AUTH__HEADER` | string |
| `RELAY_ROUTES__<ID>__AUTH__TOKEN` | string |

Write the environment route ID in uppercase, such as
`RELAY_ROUTES__REPORTING__RETRY__ATTEMPTS=0`. All recognized settings for the
same ID form one sparse route patch. The environment can create routes that
didn't exist after applying files, or update just the supplied fields on
existing routes. Existing routes keep their positions, and any new environment
routes are appended in ascending ID order, regardless of environment key order.
The environment cannot clear the route collection or remove an individual ID.

Strings are literal, including empty strings where the field allows them.
Integers use decimal digits and may have surrounding whitespace. Booleans accept
`true`, `false`, `1`, and `0`, ignoring case and surrounding whitespace.
Tags trim each item. A blank tags variable is an empty array and clears
inherited tags. Empty items within a nonblank list are invalid.

## Validation and diagnostic output

JSON files and overrides use typed values and reject unknown fields. Every
layer must have valid patch syntax and valid individual field values, even when
a later patch would supersede them. After all layers, the loader checks that
every remaining route has an HTTP or HTTPS target and that delivery's minimum
retry delay does not exceed its maximum. A target supplied in a patch must
already be a valid HTTP or HTTPS URL. A patch may leave the target to a later
layer, or the incomplete route may be removed before the final check. The
loader throws on invalid input.

Ports range from 1 to 65535, batch sizes from 1 to 1000, and retry attempt counts
from 0 to 10. Delay values range from 0 to 60000 ms and route timeouts from 1 to
120000 ms. The listener host, tag array items, and auth header names are
nonempty strings. Header names use HTTP token characters. Header values,
signing keys, and auth tokens can be empty strings.

`dumpConfig(config)` returns JSON with the same effective settings, with every
string at `delivery.signingKey` and `routes[].auth.token` replaced by
`"[redacted]"`. Route header values for `Authorization`,
`Proxy-Authorization`, and `X-Relay-Token` are also redacted, matching names
case-insensitively and preserving the original keys. Null secrets stay null.
Dumping leaves the resolved object intact for the workers, including when
diagnostics calls it more than once.
