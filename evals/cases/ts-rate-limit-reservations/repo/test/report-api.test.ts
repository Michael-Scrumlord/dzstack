import assert from "node:assert/strict";
import test from "node:test";
import { createReportApi } from "../examples/report-api.ts";

test("the report API can retry an export after a failed source call", async () => {
  let exportCalls = 0;
  const archive = Uint8Array.of(1, 2, 3);
  const api = createReportApi({
    summary: async () => ({ reports: 2 }),
    async export() {
      exportCalls++;
      if (exportCalls === 1) {
        throw new Error("storage unavailable");
      }
      return archive;
    },
  }, () => 0);

  const request = { account: "north", method: "GET", path: "/reports/export" };
  assert.equal((await api(request)).status, 503);
  const retried = await api(request);
  assert.equal(retried.status, 200);
  assert.deepEqual(retried.body, archive);
  assert.equal(exportCalls, 2);
  const summary = await api({ ...request, path: "/reports/summary" });
  assert.deepEqual(JSON.parse(String(summary.body)), { reports: 2 });
});
