We use Relay Replies to build responses for our gateway. A route passed a newline in a header value and the helper handed it through to the gateway. We also found that malformed names and some control characters get quietly trimmed or overwritten, which makes the problem hard to spot at the source.

Can you make the helper reject invalid header names and values under the README's rules? This needs to work for the responder's defaults and for headers a route passes in, including each value in a repeated header. Please reject invalid input even if normalization or a later header would hide it. Existing valid responses, including repeated `Set-Cookie` headers, should keep working.

Run the tests with `node --test`.
