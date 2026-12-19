We put the link preview worker into a restrictive mode after reviewing its outbound policy. Since then, some of our own links have stopped working. A copied link with a DNS root dot or an explicit default port gets refused, and any link that goes through our redirect service fails. Our newer partner also serves previews from an IPv6 address.

Can you restore the URL and redirect behavior in the README while keeping the outbound restrictions in place? The allowlist applies to the origin, and a redirect can move to another approved origin. Every request still needs an approved address from that hop's DNS lookup. Please check that odd spellings of URLs and redirect targets cannot change where we connect.

The worker uses an injected resolver and fetcher. You can run the tests locally with `python3 -m pytest -q` from the project root. They run offline.
