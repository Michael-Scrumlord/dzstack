import assert from "node:assert/strict";
import { test } from "node:test";
import { dumpConfig, loadConfig } from "../src/index.ts";

function freeze<T>(object: T): T {
  if (object !== null && typeof object === "object") {
    for (const value of Object.values(object)) freeze(value);
    Object.freeze(object);
  }
  return object;
}

test("startup diagnostics redact credential strings and retain the settings workers receive", () => {
  const overrides = freeze({
    delivery: { signingKey: "", tags: ["dispatch"] },
    routes: [
      {
        id: "fallback",
        auth: { token: "route-example" },
        headers: {
          aUtHoRiZaTiOn: "header-example",
          "PROXY-AUTHORIZATION": "proxy-example",
          "x-ReLaY-tOkEn": "",
          "X-Trace": "public-value",
        },
      },
      {
        id: "mirror",
        target: "https://mirror.example.net/events",
        auth: { token: null },
        headers: { "X-Trace": "mirror-trace" },
      },
      { id: "plain", target: "https://plain.example.org/events" },
    ],
  });
  const baselineOverrides = structuredClone(overrides);
  const config = loadConfig({ env: {}, overrides });
  const effective = structuredClone(config);
  const expected = structuredClone(effective);
  expected.delivery.signingKey = "[redacted]";
  expected.routes[0].auth!.token = "[redacted]";
  expected.routes[0].headers.aUtHoRiZaTiOn = "[redacted]";
  expected.routes[0].headers["PROXY-AUTHORIZATION"] = "[redacted]";
  expected.routes[0].headers["x-ReLaY-tOkEn"] = "[redacted]";

  assert.deepEqual(JSON.parse(dumpConfig(config)), expected);
  assert.deepEqual(structuredClone(config), effective, "generating diagnostics changed the effective settings");
  assert.deepEqual(JSON.parse(dumpConfig(config)), expected);
  assert.deepEqual(structuredClone(loadConfig({ env: {}, overrides })), effective);
  assert.deepEqual(overrides, baselineOverrides);
});
