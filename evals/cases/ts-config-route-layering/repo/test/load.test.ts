import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ConfigError, loadConfig } from "../src/index.ts";

test("loads a standalone development configuration", () => {
  const config = loadConfig({ env: {} });
  assert.deepEqual(config.listener, { host: "127.0.0.1", port: 3000 });
  assert.equal(config.delivery.enabled, true);
  assert.equal(config.routes[0].id, "fallback");
  assert.equal(config.routes[0].target, "https://ingest.example.org/events");
});

test("applies nested file settings before environment and service overrides", (t) => {
  const directory = mkdtempSync(join(tmpdir(), "relaybox-config-"));
  t.after(() => rmSync(directory, { recursive: true }));
  const shared = join(directory, "shared.json");
  const site = join(directory, "site.json");
  writeFileSync(shared, JSON.stringify({
    listener: { host: "relay.example.org", port: 4000 },
    delivery: { retry: { attempts: 5, minDelayMs: 300 }, tags: ["shared"] },
  }));
  writeFileSync(site, JSON.stringify({
    listener: { port: 4500 },
    delivery: { tags: ["site"] },
  }));

  const config = loadConfig({
    files: [shared, site],
    env: {
      RELAY_LISTENER__PORT: " 6000 ",
      RELAY_DELIVERY__ENABLED: " FALSE ",
      RELAY_DELIVERY__RETRY__MAX_DELAY_MS: "750",
      RELAY_UNUSED: "ignored",
    },
    overrides: { delivery: { retry: { attempts: 0 } } },
  });

  assert.deepEqual(config.listener, { host: "relay.example.org", port: 6000 });
  assert.deepEqual(config.delivery.retry, { attempts: 0, minDelayMs: 300, maxDelayMs: 750 });
  assert.deepEqual(config.delivery.tags, ["site"]);
  assert.equal(config.delivery.enabled, false);
});

test("updates a route while inheriting the rest of the same route", () => {
  const config = loadConfig({
    env: { RELAY_ROUTES__FALLBACK__TIMEOUT_MS: "8000" },
    overrides: { routes: [{ id: "fallback", retry: { attempts: 5 } }] },
  });
  const [route] = config.routes;
  assert.equal(route.target, "https://ingest.example.org/events");
  assert.equal(route.timeoutMs, 8000);
  assert.deepEqual(route.retry, { attempts: 5, delayMs: 250 });
});

test("rejects malformed environment settings and invalid final retry bounds", () => {
  assert.throws(() => loadConfig({
    env: { RELAY_LISTENER__PORT: "3e3" },
  }), ConfigError);
  assert.throws(() => loadConfig({
    env: {},
    overrides: { delivery: { retry: { minDelayMs: 2000, maxDelayMs: 1000 } } },
  }), ConfigError);
});

test("rejects duplicate route IDs and malformed overrides", () => {
  assert.throws(() => loadConfig({
    env: {},
    overrides: { routes: [{ id: "fallback" }, { id: "fallback", enabled: false }] },
  }), ConfigError);
  assert.throws(() => loadConfig({
    env: {},
    overrides: { delivery: { enabled: "false" } },
  }), ConfigError);
});
