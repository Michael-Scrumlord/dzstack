We're getting the wrong settings out of Relaybox when we start it with the shared JSON config, a site file, and environment overrides. A route that a site removed came back, and a site that cleared and later rebuilt its routes still had the built-in fallback. We've also seen a retired auth header survive a reset.

A route that's supposed to follow the shared retry policy kept its old delay after a site reset the route's retry settings. If I set two environment variables for the same route, one seems to disappear, and I can't bring up a new route entirely from the environment.

Can you fix the loader so the layers compose the way the README describes? Please also check the startup dump. We log it before starting the workers, and writing it seems to change the credentials or headers the workers get. Keep the existing public API. You can run the suite with `node --test`.
