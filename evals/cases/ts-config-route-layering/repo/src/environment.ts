import type { ConfigPatch } from "./model.ts";
import { ConfigError, parsePatch } from "./parse.ts";

type Env = Readonly<Record<string, string | undefined>>;
type Table = ReadonlyMap<string, Field>;

interface Field {
  path: readonly string[];
  type: "integer" | "boolean" | "string" | "tags";
}

const prefix = "RELAY_";
const routePattern = /^ROUTES__([A-Z][A-Z0-9]*)__([A-Z_]+)$/;

const globalFields: Table = new Map<string, Field>([
  ["LISTENER__HOST", { path: ["listener", "host"], type: "string" }],
  ["LISTENER__PORT", { path: ["listener", "port"], type: "integer" }],
  ["DELIVERY__ENABLED", { path: ["delivery", "enabled"], type: "boolean" }],
  ["DELIVERY__BATCH_SIZE", { path: ["delivery", "batchSize"], type: "integer" }],
  ["DELIVERY__TAGS", { path: ["delivery", "tags"], type: "tags" }],
  ["DELIVERY__SIGNING_KEY", { path: ["delivery", "signingKey"], type: "string" }],
  ["DELIVERY__RETRY__ATTEMPTS", { path: ["delivery", "retry", "attempts"], type: "integer" }],
  ["DELIVERY__RETRY__MIN_DELAY_MS", { path: ["delivery", "retry", "minDelayMs"], type: "integer" }],
  ["DELIVERY__RETRY__MAX_DELAY_MS", { path: ["delivery", "retry", "maxDelayMs"], type: "integer" }],
]);

const routeFields: Table = new Map<string, Field>([
  ["TARGET", { path: ["target"], type: "string" }],
  ["ENABLED", { path: ["enabled"], type: "boolean" }],
  ["TIMEOUT_MS", { path: ["timeoutMs"], type: "integer" }],
  ["RETRY__ATTEMPTS", { path: ["retry", "attempts"], type: "integer" }],
  ["RETRY__DELAY_MS", { path: ["retry", "delayMs"], type: "integer" }],
  ["AUTH__HEADER", { path: ["auth", "header"], type: "string" }],
  ["AUTH__TOKEN", { path: ["auth", "token"], type: "string" }],
]);

function coerce(name: string, value: string, field: Field): string | number | boolean | string[] {
  const trimmed = value.trim();
  switch (field.type) {
    case "string":
      return value;
    case "integer":
      if (!/^\d+$/.test(trimmed)) throw new ConfigError(name, "expected decimal digits");
      return Number(trimmed);
    case "boolean":
      switch (trimmed.toLowerCase()) {
        case "true":
        case "1":
          return true;
        case "false":
        case "0":
          return false;
        default:
          throw new ConfigError(name, "expected true, false, 1, or 0");
      }
    case "tags":
      return trimmed === "" ? [] : trimmed.split(",").map((tag) => tag.trim());
  }
}

type Branch = { [key: string]: string | number | boolean | string[] | Branch };

function setField(root: Branch, field: Field, name: string, value: string): void {
  const parents = field.path.slice(0, -1);
  let branch = root;
  for (const key of parents) {
    branch[key] ??= {};
    branch = branch[key] as Branch;
  }
  branch[field.path[field.path.length - 1]] = coerce(name, value, field);
}

export function environmentPatch(env: Env, knownRoutes: readonly string[]): ConfigPatch {
  const global: Branch = {};
  const routePatches = new Map<string, Branch>();
  for (const [name, value] of Object.entries(env)) {
    if (!name.startsWith(prefix) || value === undefined) continue;
    const suffix = name.slice(prefix.length);
    const globalField = globalFields.get(suffix);
    if (globalField) {
      setField(global, globalField, name, value);
      continue;
    }

    const routeMatch = routePattern.exec(suffix);
    if (routeMatch === null) continue;
    const id = routeMatch[1].toLowerCase();
    const routeField = routeFields.get(routeMatch[2]);
    if (routeField === undefined || !knownRoutes.includes(id)) continue;
    const entry: Branch = { id };
    setField(entry, routeField, name, value);
    routePatches.set(id, entry);
  }

  const input: Record<string, unknown> = global;
  if (routePatches.size > 0) {
    input.routes = [...routePatches.values()];
  }
  return parsePatch(input, "environment");
}
