import assert from "node:assert/strict";
import { test } from "node:test";
import { dumpConfig, loadConfig } from "../src/index.ts";

test("the dump keeps public settings and masks a configured signing key", () => {
  const config = loadConfig({
    env: { RELAY_DELIVERY__SIGNING_KEY: "local-example" },
    overrides: { delivery: { tags: ["preview"] } },
  });

  const diagnostic = JSON.parse(dumpConfig(config));
  assert.equal(diagnostic.delivery.signingKey, "[redacted]");
  assert.deepEqual(diagnostic.delivery.tags, ["preview"]);
  assert.equal(diagnostic.routes[0].target, config.routes[0].target);
  assert.equal(config.delivery.signingKey, "local-example");
});

test("unset secrets stay null in diagnostics", () => {
  const diagnostic = JSON.parse(dumpConfig(loadConfig({ env: {} })));
  assert.equal(diagnostic.delivery.signingKey, null);
  assert.equal(diagnostic.routes[0].auth.token, null);
});
