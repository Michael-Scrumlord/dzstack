# AccessDesk

AccessDesk is the in-process permission evaluator for a document workspace.
Memberships grant roles within folders. A role can inherit rules from other
roles, and the document list uses the same policy as the open-document button
and the access explanation shown to administrators.

Run the suite from this directory with `python3 -m pytest`. AccessDesk uses
Python 3.11 and the standard library.

## Loading a policy

Pass a mapping to `accessdesk.AccessDesk(config, cache_size=128)`.

```python
from accessdesk import AccessDesk

desk = AccessDesk({
    "roles": {
        "reader": {
            "rules": [
                {"id": "read-library", "effect": "allow",
                 "action": "read", "scope": "/library"},
            ],
        },
        "editor": {"inherits": ["reader"]},
    },
    "bindings": [
        {"subject": "catalog-team", "role": "editor", "scope": "/library/current"},
    ],
})
assert desk.allows("catalog-team", "read", "/library/current/index")
```

Both top-level keys are required. Role records may omit `rules` and
`inherits` (both default to empty lists). Rule IDs are unique throughout the
policy. An effect is `allow` or `deny`. An action is a nonempty string, and
`*` as a rule action matches any request action. Rules may set the boolean
`terminal` (default false) on denies only. Bindings subscribe one subject to
a role, and a binding whose subject is `*` applies to every subject alongside
their own bindings. Forward references to roles are allowed, but unknown
roles in a binding or inheritance list are config errors. Inheritance follows
all parent roles transitively. Redundant links, diamonds and cycles are
allowed, and traversal stops when it revisits a role along the same binding.

Config is validated at construction and copied into a snapshot. Editing the
input mapping after construction or reload cannot change the active policy.
`reload(config)` replaces the entire policy on success. A validation error
raises `ValueError` and leaves the previous policy and cache in service.

## Requests and matching

`allows(subject, action, resource)` returns a bool.
`explain(subject, action, resource)` returns a `Decision`.
`filter_allowed(subject, action, resources)` takes an iterable of resource
strings, including a one-shot iterable. It returns a list containing the
original allowed strings in input order, with duplicates and alternate
spellings preserved.

Request subjects and actions are nonempty, case-sensitive strings and cannot
be `*`. Resource strings and policy scopes must be absolute slash paths.
Repeated slashes and trailing slashes are ignored, except that the root is
written `/`. Dot and dot-dot segments are invalid. Paths are case-sensitive.
Coverage is by whole path segments and includes the scope itself. For
example, `/library` covers `/library/index` and `/library` but does not cover
`/library-old`. Invalid request subjects, actions, or paths raise
`ValueError`. Batch calls validate the subject and action even for empty
input, and a malformed path anywhere in the iterable raises `ValueError`.

A rule matches if the action matches, the binding scope covers the request
path, and the rule scope also covers the request path. The rule may belong to
the bound role or to any of its inherited roles. Its *effective scope* is the
deeper of the binding and rule scopes. Both scopes are prefixes of the
request whenever the rule matches. A rule reached through several bindings
appears once, using its deepest matching effective scope. This applies
across both subject-specific and wildcard bindings. A binding's scope applies
to every inherited rule.

## Decision order and explanation

For a request, compare matching rules in this order:

1. Terminal denies beat every ordinary rule, even a more specific allow.
2. Deeper effective scopes beat shallower ones.
3. An exact action beats a wildcard action, even when the wildcard is a deny.
4. A deny beats an allow when the earlier criteria tie.
5. The lexicographically smallest rule ID wins a remaining tie.

The same criteria after terminal status also order two terminal denies. A
request with no matches is denied. A nonterminal deny has no special status
until the fourth step.

`Decision.allowed` is the same bool returned by `allows`.
`Decision.winner` is the winning rule ID or `None` if no rule matched.
`Decision.matches` is a tuple of every matching rule, once each, in the
decision order above with the winner first. Each `Match` has `rule_id`,
`effect`, `scope` (the canonical effective path), `action` (the rule action
as written), and `terminal`. Losing rules remain visible, including when a
terminal deny wins.

## Cache and reload

Only `allows` uses the shared decision cache. It stores both allowed and
denied results by subject, action, and normalized path. `cache_size` is a
nonnegative integer. Zero disables storage. A valid lookup counts as a miss
when the entry isn't stored, even at capacity zero. On a hit, the entry
becomes most recently used. Insertion at capacity evicts the least recently
used entry. Invalid requests do not affect cache state.

`cache_info()` returns a snapshot with integer fields `hits`, `misses`,
`size`, and `capacity`. Neither explanations nor batch filtering count as
hits or misses or modify cache contents or recency. A successful reload
clears the cache and resets both counters, retaining its configured capacity.

## Work per request

Boolean checks and list filtering work with policy candidates and need no
`Decision` or `Match` objects. Only explanations build the public trace.
The batch filter takes one policy snapshot before iterating its input. This
matters when an iterable calls back into the service and reloads the policy
between yields. The new policy takes effect for later service calls.

Batch preparation can do one pass over the applicable bindings and rules.
The filter is used for large folder listings and skips unrelated scopes as
it processes each path. For disjoint scope branches, doubling both the rules
and the paths should not quadruple the work. The implementation can use any
index or grouped traversal that preserves this property.
