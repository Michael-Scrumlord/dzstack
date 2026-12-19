import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { loadConfig } from "../src/index.ts";

function file(t: TestContext, layer: unknown): string {
  const dir = mkdtempSync(join(tmpdir(), "relaybox-env-"));
  t.after(() => rmSync(dir, { recursive: true }));
  const path = join(dir, "site.json");
  writeFileSync(path, JSON.stringify(layer));
  return path;
}

test("route environment is sparse, groups sibling settings, and allows overrides to win", (t) => {
  const site = file(t, {
    listener: { port: 9200 },
    delivery: {
      enabled: true,
      signingKey: "site-example",
      tags: ["site"],
      retry: { attempts: 2, minDelayMs: 500 },
    },
    routes: [{
      id: "fallback",
      headers: { "X-Local": "site" },
      auth: null,
      retry: { attempts: 7, delayMs: 1800 },
    }],
  });
  const config = loadConfig({
    files: [site],
    env: {
      RELAY_LISTENER__PORT: " 09000 ",
      RELAY_DELIVERY__ENABLED: " FALSE ",
      RELAY_DELIVERY__SIGNING_KEY: "",
      RELAY_DELIVERY__TAGS: "  ",
      RELAY_DELIVERY__RETRY__ATTEMPTS: "0",
      RELAY_DELIVERY__RETRY__MAX_DELAY_MS: "1200",
      RELAY_ROUTES__FALLBACK__TARGET: "https://edge.example.net/events",
      RELAY_ROUTES__FALLBACK__RETRY__ATTEMPTS: " 0 ",
      RELAY_ROUTES__FALLBACK__RETRY__DELAY_MS: "20",
      RELAY_ROUTES__FALLBACK__AUTH__TOKEN: "  sample whitespace  ",
      RELAY_ROUTES__FALLBACK__AUTH__HEADER: "X-Site-Auth",
      RELAY_ROUTES__FALLBACK__ENABLED: "0",
      RELAY_ROUTES__FALLBACK__TIMEOUT_MS: "6400",
      RELAY_ROUTES__FALLBACK__HEADERS: "{ignored}",
      RELAY_ROUTES__UNKNOWN__TARGET: undefined,
      relay_routes__wrongcase__target: "ignored",
    },
    overrides: {
      listener: { port: 9300 },
      routes: [{ id: "fallback", retry: { delayMs: 400 }, timeoutMs: 7200 }],
    },
  });

  assert.equal(config.listener.port, 9300);
  assert.equal(config.delivery.enabled, false);
  assert.equal(config.delivery.signingKey, "");
  assert.deepEqual(config.delivery.tags, []);
  assert.deepEqual({ ...config.delivery.retry }, { attempts: 0, minDelayMs: 500, maxDelayMs: 1200 });
  assert.equal(config.routes.length, 1);
  const [route] = config.routes;
  assert.equal(route.target, "https://edge.example.net/events");
  assert.equal(route.enabled, false);
  assert.equal(route.timeoutMs, 7200);
  assert.deepEqual({ ...route.headers }, { "X-Relay-Source": "relaybox", "X-Local": "site" });
  assert.deepEqual({ ...route.retry }, { attempts: 0, delayMs: 400 });
  assert.deepEqual({ ...route.auth }, { header: "X-Site-Auth", token: "  sample whitespace  " });
});

test("environment route insertion is independent of key order and fills only fresh defaults", (t) => {
  const site = file(t, { routes: [
    { id: "later", target: "https://later.example.org/events" },
    { id: "earlier", target: "https://earlier.example.org/events" },
  ] });
  const entries = [
    ["RELAY_ROUTES__Z19__AUTH__TOKEN", ""],
    ["RELAY_ROUTES__Z19__TARGET", "https://z.example.org/events"],
    ["RELAY_ROUTES__A2__RETRY__DELAY_MS", "0"],
    ["RELAY_ROUTES__A2__TARGET", "https://a.example.org/events"],
    ["RELAY_ROUTES__EARLIER__ENABLED", "0"],
    ["RELAY_DELIVERY__TAGS", " blue, green "],
  ];
  for (const order of [entries, entries.slice().reverse()]) {
    const config = loadConfig({ files: [site], env: Object.fromEntries(order) });
    assert.deepEqual(config.delivery.tags, ["blue", "green"]);
    assert.deepEqual(config.routes.map(({ id }) => id), ["fallback", "later", "earlier", "a2", "z19"]);
    assert.equal(config.routes[2].enabled, false);
    const [, , , a, z] = config.routes;
    assert.deepEqual({ ...a.retry }, { attempts: 3, delayMs: 0 });
    assert.equal(a.timeoutMs, 5000);
    assert.equal(a.enabled, true);
    assert.equal(a.target, "https://a.example.org/events");
    assert.equal(a.auth, null);
    assert.deepEqual({ ...z.auth }, { header: "Authorization", token: "" });
    assert.equal(z.target, "https://z.example.org/events");
  }
});

test("only the final effective configuration needs targets and consistent retry bounds", (t) => {
  const site = file(t, {
    delivery: { retry: { minDelayMs: 9000 } },
    routes: [{ id: "legacysink", enabled: false }, { id: "forward", timeoutMs: 900 }],
  });
  const config = loadConfig({
    files: [site],
    env: {
      RELAY_DELIVERY__RETRY__MAX_DELAY_MS: "10000",
      RELAY_ROUTES__FORWARD__TARGET: "https://forward.example.org/events",
      RELAY_ROUTES__ENVONLY__TIMEOUT_MS: "600",
    },
    overrides: {
      routes: [
        { id: "legacysink", remove: true },
        { id: "envonly", target: "https://finished.example.org/events" },
      ],
    },
  });
  assert.deepEqual({ ...config.delivery.retry }, { attempts: 3, minDelayMs: 9000, maxDelayMs: 10000 });
  assert.deepEqual(config.routes.map(({ id }) => id), ["fallback", "forward", "envonly"]);
  assert.equal(config.routes[1].target, "https://forward.example.org/events");
  assert.equal(config.routes[1].timeoutMs, 900);
  assert.equal(config.routes[2].timeoutMs, 600);
  assert.equal(config.routes[2].target, "https://finished.example.org/events");

  assert.throws(() => loadConfig({ env: { RELAY_ROUTES__UNFINISHED__ENABLED: "false" } }));
  assert.throws(() => loadConfig({
    env: { RELAY_DELIVERY__RETRY__MAX_DELAY_MS: "100" },
  }));
});

test("invalid field values are rejected even when a layer would overwrite them", (t) => {
  assert.throws(() => loadConfig({
    env: { RELAY_ROUTES__NEW__TIMEOUT_MS: "120001" },
    overrides: { routes: [{ id: "new", remove: true }] },
  }));
  assert.throws(() => loadConfig({
    env: { RELAY_ROUTES__FALLBACK__ENABLED: "probably" },
    overrides: { routes: [{ id: "fallback", enabled: false }] },
  }));
  assert.throws(() => loadConfig({
    env: { RELAY_DELIVERY__TAGS: "one,,two" },
    overrides: { delivery: { tags: [] } },
  }));
  const invalidSite = file(t, { routes: [{ id: "fallback", target: "file:///var/events" }] });
  assert.throws(() => loadConfig({
    files: [invalidSite],
    env: { RELAY_ROUTES__FALLBACK__TARGET: "https://valid.example.org/events" },
  }));
});
