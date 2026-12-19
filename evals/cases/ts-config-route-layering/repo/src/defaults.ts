import type { Auth, Config, PendingRoute } from "./model.ts";

export function defaultAuth(): Auth {
  return {
    header: "Authorization",
    token: null,
  };
}

export function newRoute(id: string): PendingRoute {
  return {
    id,
    enabled: true,
    timeoutMs: 5000,
    headers: {},
    retry: {
      attempts: 3,
      delayMs: 250,
    },
    auth: null,
  };
}

export function defaults(): Config {
  const fallback = {
    ...newRoute("fallback"),
    target: "https://ingest.example.org/events",
    headers: { "X-Relay-Source": "relaybox" },
    auth: { header: "X-Relay-Token", token: null },
  };

  return {
    listener: {
      host: "127.0.0.1",
      port: 3000,
    },
    delivery: {
      enabled: true,
      batchSize: 50,
      tags: [],
      signingKey: null,
      retry: {
        attempts: 3,
        minDelayMs: 250,
        maxDelayMs: 5000,
      },
    },
    routes: [fallback],
  };
}
