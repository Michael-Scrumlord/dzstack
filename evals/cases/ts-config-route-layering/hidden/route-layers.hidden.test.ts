import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { loadConfig } from "../src/index.ts";

function files(t: TestContext, ...layers: unknown[]): string[] {
  const dir = mkdtempSync(join(tmpdir(), "relaybox-route-layers-"));
  t.after(() => rmSync(dir, { recursive: true }));
  return layers.map((layer, index) => {
    const path = join(dir, `layer-${index}.json`);
    writeFileSync(path, JSON.stringify(layer));
    return path;
  });
}

test("a file can remove a built-in route without clearing other routes", (t) => {
  const config = loadConfig({
    files: files(t,
      { routes: [{ id: "audit", target: "https://audit.example.org/events" }] },
      { routes: [{ id: "fallback", remove: true }, { id: "obsolete", remove: true }] },
      { listener: { port: 4680 } },
    ),
    env: {},
  });
  assert.deepEqual(config.routes.map(({ id }) => id), ["audit"]);
  assert.equal(config.listener.port, 4680);
});

test("an empty route list clears both built-in and file routes before a later file", (t) => {
  const layers = files(t,
    { routes: [{ id: "shared", target: "https://shared.example.org/events" }] },
    { routes: [], delivery: { tags: [] } },
    { routes: [{ id: "site", target: "https://site.example.net/events" }] },
  );
  assert.deepEqual(loadConfig({ files: layers.slice(0, 2), env: {} }).routes, []);
  const config = loadConfig({ files: layers, env: {} });
  assert.deepEqual(config.routes.map(({ id }) => id), ["site"]);
});

test("removing and recreating a route loses the old settings and appends it", (t) => {
  const config = loadConfig({
    files: files(t,
      {
        routes: [
          { id: "fallback", enabled: false, retry: { attempts: 7 }, auth: { token: "old-example" } },
          { id: "other", target: "https://other.example.com/inbox" },
        ],
      },
      { routes: [{ id: "fallback", remove: true }] },
      { routes: [{ id: "fallback", target: "https://new.example.com/events", timeoutMs: 7100 }] },
    ),
    env: {},
  });
  assert.deepEqual(config.routes.map(({ id }) => id), ["other", "fallback"]);
  const fallback = config.routes[1];
  assert.equal(fallback.target, "https://new.example.com/events");
  assert.equal(fallback.enabled, true);
  assert.equal(fallback.timeoutMs, 7100);
  assert.deepEqual({ ...fallback.retry }, { attempts: 3, delayMs: 250 });
  assert.deepEqual({ ...fallback.headers }, {});
  assert.equal(fallback.auth, null);
});

test("one patch can interleave removals, updates, and appends", (t) => {
  const config = loadConfig({
    files: files(t, {
      routes: [
        { id: "first", target: "https://a.example.org/events" },
        { id: "second", target: "https://b.example.org/events" },
        { id: "last", target: "https://c.example.org/events" },
      ],
    }),
    env: {},
    overrides: {
      routes: [
        { id: "fallback", remove: true },
        { id: "extra", target: "https://d.example.org/events" },
        { id: "second", remove: true },
        { id: "last", retry: { attempts: 0 } },
        { id: "first", enabled: false },
      ],
    },
  });
  assert.deepEqual(config.routes.map(({ id }) => id), ["first", "last", "extra"]);
  assert.equal(config.routes[0].enabled, false);
  assert.equal(config.routes[1].target, "https://c.example.org/events");
  assert.deepEqual({ ...config.routes[1].retry }, { attempts: 0, delayMs: 250 });
});

test("nullable auth and null header patches reset inherited fields without resetting the route", (t) => {
  const layers = files(t,
    {
      routes: [{
        id: "fallback",
        retry: { attempts: 6 },
        headers: { "X-Local": "edge", "X-Trace": "shared" },
        auth: { token: "retired-example" },
      }],
    },
    {
      routes: [{
        id: "fallback",
        headers: { "X-Local": null, "X-Relay-Source": null },
        auth: null,
      }],
    },
    { routes: [{ id: "fallback", auth: { token: "next-example" }, headers: {} }] },
  );
  assert.equal(loadConfig({ files: layers.slice(0, 2), env: {} }).routes[0].auth, null);
  const [route] = loadConfig({
    files: layers,
    env: {},
    overrides: { routes: [{ id: "fallback", retry: { delayMs: 0 } }] },
  }).routes;
  assert.equal(route.target, "https://ingest.example.org/events");
  assert.deepEqual({ ...route.headers }, { "X-Trace": "shared" });
  assert.deepEqual({ ...route.retry }, { attempts: 6, delayMs: 0 });
  assert.deepEqual({ ...route.auth }, { header: "Authorization", token: "next-example" });
});

test("unpinned route retry follows the final shared policy, including on the built-in route", (t) => {
  const config = loadConfig({
    files: files(t, {
      delivery: { retry: { attempts: 5, minDelayMs: 600 } },
      routes: [
        { id: "follow", target: "https://follow.example.org/events" },
        { id: "pinned", target: "https://pinned.example.org/events", retry: { attempts: 5 } },
      ],
    }),
    env: {
      RELAY_DELIVERY__RETRY__ATTEMPTS: "8",
      RELAY_ROUTES__FOLLOW__RETRY__DELAY_MS: "50",
    },
    overrides: { delivery: { retry: { minDelayMs: 1000 } } },
  });
  assert.deepEqual(config.routes.map(({ id, retry }) => [id, retry.attempts, retry.delayMs]), [
    ["fallback", 8, 1000],
    ["follow", 8, 50],
    ["pinned", 5, 1000],
  ]);
});

test("retry resets restore inheritance without losing untouched pins or swallowing later pins", (t) => {
  const config = loadConfig({
    files: files(t,
      {
        routes: [
          { id: "fallback", retry: { attempts: 2, delayMs: 700 } },
          { id: "sink", target: "https://sink.example.org/events", retry: { attempts: 1, delayMs: 900 } },
          { id: "retired", target: "https://retired.example.org/events", retry: { attempts: 0, delayMs: 99 } },
        ],
      },
      {
        routes: [
          { id: "fallback", retry: null },
          { id: "sink", retry: { attempts: null } },
          { id: "retired", remove: true },
        ],
      },
      {
        routes: [
          { id: "fallback", retry: { attempts: 0 } },
          { id: "retired", target: "https://current.example.org/events" },
        ],
      },
    ),
    env: {
      RELAY_DELIVERY__RETRY__ATTEMPTS: "6",
      RELAY_ROUTES__RETIRED__RETRY__ATTEMPTS: "4",
    },
    overrides: {
      delivery: { retry: { minDelayMs: 1200 } },
      routes: [{ id: "retired", retry: { attempts: null } }],
    },
  });
  assert.deepEqual(config.routes.map(({ id, retry }) => [id, retry.attempts, retry.delayMs]), [
    ["fallback", 0, 1200],
    ["sink", 6, 900],
    ["retired", 6, 1200],
  ]);
});
