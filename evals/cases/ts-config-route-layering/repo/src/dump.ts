import type { Config } from "./model.ts";

const masked = "[redacted]";
const sensitiveHeaders = new Set([
  "authorization",
  "proxy-authorization",
  "x-relay-token",
]);

export function dumpConfig(config: Config): string {
  const delivery = { ...config.delivery };
  if (typeof delivery.signingKey === "string") {
    delivery.signingKey = masked;
  }
  const routes = config.routes.map((route) => {
    const copy = { ...route };
    if (copy.auth !== null && typeof copy.auth.token === "string") {
      copy.auth.token = masked;
    }
    for (const name of Object.keys(copy.headers)) {
      if (sensitiveHeaders.has(name.toLowerCase())) {
        copy.headers[name] = masked;
      }
    }
    return copy;
  });
  return JSON.stringify({ ...config, delivery, routes }, null, 2);
}
