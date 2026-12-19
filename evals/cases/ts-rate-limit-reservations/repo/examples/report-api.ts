import { RateLimiter, runWithLimit } from "../src/index.ts";
import type { Clock, Denial, Limits, Request as AdmissionRequest } from "../src/index.ts";

interface ReportSources {
  summary: (account: string) => Promise<unknown>;
  export: (account: string) => Promise<Uint8Array>;
}

interface ApiRequest {
  /** The transport layer supplies the account after authenticating the caller. */
  readonly account: string;
  readonly path: string;
  readonly method: string;
}

interface ApiResponse {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string | Uint8Array;
}

interface Endpoint {
  readonly path: string;
  readonly policy: string;
  readonly units: number;
  readonly run: (account: string) => Promise<ApiResponse>;
}

const general: Limits = {
  burst: 10,
  refillEveryMs: 100,
  quota: 60,
  windowMs: 10_000,
};

const exports: Limits = {
  burst: 8,
  refillEveryMs: 500,
  quota: 12,
  windowMs: 30_000,
};

function json(status: number, payload: unknown): ApiResponse {
  return {
    status,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  };
}

function throttle(denial: Denial, now: number): ApiResponse {
  const response = json(429, { error: "rate limited" });
  if (denial.retryAtMs === null) {
    return response;
  }
  const seconds = Math.ceil(Math.max(0, denial.retryAtMs - now) / 1000);
  return {
    ...response,
    headers: { ...response.headers, "retry-after": String(seconds) },
  };
}

function endpoints(sources: ReportSources): Map<string, Endpoint> {
  const list: Endpoint[] = [
    {
      path: "/reports/summary",
      policy: "summary",
      units: 1,
      async run(account) {
        const summary = await sources.summary(account);
        return json(200, summary);
      },
    },
    {
      path: "/reports/export",
      policy: "export",
      units: 4,
      async run(account) {
        const archive = await sources.export(account);
        return {
          status: 200,
          headers: {
            "content-type": "application/zip",
            "content-disposition": 'attachment; filename="reports.zip"',
          },
          body: archive,
        };
      },
    },
  ];
  return new Map(list.map((endpoint) => [endpoint.path, endpoint]));
}

/**
 * Framework-neutral example of wiring shared limits into a reporting API.
 * Build this once per worker, then reuse the returned handler for requests.
 */
export function createReportApi(sources: ReportSources, clock: Clock = Date.now) {
  const limiter = new RateLimiter({
    account: general,
    routes: { export: exports },
    fallback: general,
  }, clock);
  const table = endpoints(sources);

  return async function handle(request: ApiRequest): Promise<ApiResponse> {
    const endpoint = table.get(request.path);
    if (endpoint === undefined) {
      return json(404, { error: "unknown endpoint" });
    }
    if (request.method !== "GET") {
      const response = json(405, { error: "method not allowed" });
      return { ...response, headers: { ...response.headers, allow: "GET" } };
    }

    const admission: AdmissionRequest = {
      key: request.account,
      route: endpoint.policy,
      units: endpoint.units,
    };

    try {
      const result = await runWithLimit(limiter, admission, () => endpoint.run(request.account));
      return result.allowed ? result.value : throttle(result, clock());
    } catch {
      return json(503, { error: "report source unavailable" });
    }
  };
}
