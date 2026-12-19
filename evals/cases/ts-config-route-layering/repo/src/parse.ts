import type {
  Auth,
  ConfigPatch,
  DeliveryRetry,
  RoutePatch,
  RouteRetry,
  RouteSettingsPatch,
} from "./model.ts";

type Fields = Record<string, unknown>;

export class ConfigError extends Error {
  constructor(path: string, expected: string) {
    super(`${path}: ${expected}`);
    this.name = "ConfigError";
  }
}

function fields(value: unknown, path: string): Fields {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new ConfigError(path, "expected an object");
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== null && prototype !== Object.prototype) {
    throw new ConfigError(path, "expected a plain object");
  }
  return value as Fields;
}

function only(value: Fields, path: string, allowed: readonly string[]): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      throw new ConfigError(`${path}.${key}`, "unknown setting");
    }
  }
}

function string(value: unknown, path: string): string {
  if (typeof value !== "string") {
    throw new ConfigError(path, "expected a string");
  }
  return value;
}

function nonempty(value: unknown, path: string): string {
  const result = string(value, path);
  if (result.length === 0) {
    throw new ConfigError(path, "expected a nonempty string");
  }
  return result;
}

function integer(value: unknown, min: number, max: number, path: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    throw new ConfigError(path, `expected an integer between ${min} and ${max}`);
  }
  return value;
}

function boolean(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") {
    throw new ConfigError(path, "expected a boolean");
  }
  return value;
}

function secret(value: unknown, path: string): string | null {
  return value === null ? null : string(value, path);
}

function headerName(value: unknown, path: string): string {
  const result = string(value, path);
  if (!/^[!#$%&'*+.\x60^_|~0-9A-Za-z-]+$/.test(result)) {
    throw new ConfigError(path, "expected an HTTP header name");
  }
  return result;
}

function endpoint(value: unknown, path: string): string {
  const result = nonempty(value, path);
  let url: URL;
  try {
    url = new URL(result);
  } catch {
    throw new ConfigError(path, "expected an HTTP or HTTPS URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new ConfigError(path, "expected an HTTP or HTTPS URL");
  }
  return result;
}

function parseListener(value: unknown, path: string): NonNullable<ConfigPatch["listener"]> {
  const input = fields(value, path);
  const result: NonNullable<ConfigPatch["listener"]> = {};
  only(input, path, ["host", "port"]);
  if (Object.hasOwn(input, "host")) result.host = nonempty(input.host, `${path}.host`);
  if (Object.hasOwn(input, "port")) result.port = integer(input.port, 1, 65535, `${path}.port`);
  return result;
}

function parseTags(value: unknown, path: string): string[] {
  if (!Array.isArray(value)) {
    throw new ConfigError(path, "expected an array of tags");
  }
  return Array.from(value, (tag, index) => nonempty(tag, `${path}[${index}]`));
}

function parseDeliveryRetry(value: unknown, path: string): Partial<DeliveryRetry> {
  const input = fields(value, path);
  const result: Partial<DeliveryRetry> = {};
  only(input, path, ["attempts", "minDelayMs", "maxDelayMs"]);
  if (Object.hasOwn(input, "attempts")) {
    result.attempts = integer(input.attempts, 0, 10, `${path}.attempts`);
  }
  if (Object.hasOwn(input, "minDelayMs")) {
    result.minDelayMs = integer(input.minDelayMs, 0, 60000, `${path}.minDelayMs`);
  }
  if (Object.hasOwn(input, "maxDelayMs")) {
    result.maxDelayMs = integer(input.maxDelayMs, 0, 60000, `${path}.maxDelayMs`);
  }
  return result;
}

function parseDelivery(value: unknown, path: string): NonNullable<ConfigPatch["delivery"]> {
  const input = fields(value, path);
  const result: NonNullable<ConfigPatch["delivery"]> = {};
  only(input, path, ["enabled", "batchSize", "tags", "signingKey", "retry"]);
  if (Object.hasOwn(input, "enabled")) {
    result.enabled = boolean(input.enabled, `${path}.enabled`);
  }
  if (Object.hasOwn(input, "batchSize")) {
    result.batchSize = integer(input.batchSize, 1, 1000, `${path}.batchSize`);
  }
  if (Object.hasOwn(input, "tags")) {
    result.tags = parseTags(input.tags, `${path}.tags`);
  }
  if (Object.hasOwn(input, "signingKey")) {
    result.signingKey = secret(input.signingKey, `${path}.signingKey`);
  }
  if (Object.hasOwn(input, "retry")) {
    result.retry = parseDeliveryRetry(input.retry, `${path}.retry`);
  }
  return result;
}

function parseRouteRetry(value: unknown, path: string): Partial<RouteRetry> {
  const input = fields(value, path);
  const result: Partial<RouteRetry> = {};
  only(input, path, ["attempts", "delayMs"]);
  if (Object.hasOwn(input, "attempts")) {
    result.attempts = integer(input.attempts, 0, 10, `${path}.attempts`);
  }
  if (Object.hasOwn(input, "delayMs")) {
    result.delayMs = integer(input.delayMs, 0, 60000, `${path}.delayMs`);
  }
  return result;
}

function parseAuth(value: unknown, path: string): Partial<Auth> | null {
  if (value === null) return null;
  const input = fields(value, path);
  const result: Partial<Auth> = {};
  only(input, path, ["header", "token"]);
  if (Object.hasOwn(input, "header")) {
    result.header = headerName(input.header, `${path}.header`);
  }
  if (Object.hasOwn(input, "token")) {
    result.token = secret(input.token, `${path}.token`);
  }
  return result;
}

function parseHeaders(value: unknown, path: string): Record<string, string | null> {
  const input = fields(value, path);
  return Object.fromEntries(
    Object.entries(input).map(([name, entry]) => {
      const key = headerName(name, `${path}.${name}`);
      return [key, secret(entry, `${path}.${key}`)];
    }),
  );
}

function parseRoute(value: unknown, path: string): RoutePatch {
  const input = fields(value, path);
  const id = string(input.id, `${path}.id`);
  if (!/^[a-z][a-z0-9]*$/.test(id)) {
    throw new ConfigError(`${path}.id`, "expected a lowercase route ID");
  }
  if (Object.hasOwn(input, "remove")) {
    only(input, path, ["id", "remove"]);
    if (input.remove !== true) throw new ConfigError(`${path}.remove`, "expected true");
    return { id, remove: true };
  }

  only(input, path, ["id", "target", "enabled", "timeoutMs", "headers", "retry", "auth"]);
  const result: RouteSettingsPatch = {};
  if (Object.hasOwn(input, "target")) result.target = endpoint(input.target, `${path}.target`);
  if (Object.hasOwn(input, "enabled")) result.enabled = boolean(input.enabled, `${path}.enabled`);
  if (Object.hasOwn(input, "timeoutMs")) {
    result.timeoutMs = integer(input.timeoutMs, 1, 120000, `${path}.timeoutMs`);
  }
  if (Object.hasOwn(input, "headers")) result.headers = parseHeaders(input.headers, `${path}.headers`);
  if (Object.hasOwn(input, "retry")) result.retry = parseRouteRetry(input.retry, `${path}.retry`);
  if (Object.hasOwn(input, "auth")) result.auth = parseAuth(input.auth, `${path}.auth`);
  return { id, ...result };
}

function parseRoutes(value: unknown, path: string): RoutePatch[] {
  if (!Array.isArray(value)) {
    throw new ConfigError(path, "expected an array of routes");
  }
  const seen = new Set<string>();
  return Array.from(value, (entry, index) => {
    const route = parseRoute(entry, `${path}[${index}]`);
    if (seen.has(route.id)) {
      throw new ConfigError(`${path}[${index}].id`, "duplicate route ID");
    }
    seen.add(route.id);
    return route;
  });
}

export function parsePatch(value: unknown, source: string): ConfigPatch {
  const input = fields(value, source);
  const result: ConfigPatch = {};
  only(input, source, ["listener", "delivery", "routes"]);
  if (Object.hasOwn(input, "listener")) result.listener = parseListener(input.listener, `${source}.listener`);
  if (Object.hasOwn(input, "delivery")) result.delivery = parseDelivery(input.delivery, `${source}.delivery`);
  if (Object.hasOwn(input, "routes")) result.routes = parseRoutes(input.routes, `${source}.routes`);
  return result;
}
