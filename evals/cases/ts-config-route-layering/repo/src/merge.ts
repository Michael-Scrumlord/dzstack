import { defaultAuth, newRoute } from "./defaults.ts";
import type { Config, ConfigPatch, Delivery, Listener, Route, RoutePatch } from "./model.ts";
import { ConfigError } from "./parse.ts";

// Root settings are complete once the built-in configuration is present.
// Routes can still be incomplete until all of the layer operations have run.
export interface SettingsWithDefaults extends ConfigPatch {
  listener: Listener;
  delivery: Delivery;
  routes: RoutePatch[];
}

type RouteUpdate = Exclude<RoutePatch, { remove: true }>;

function mergeHeaders(
  base: Record<string, string | null>,
  patch: Record<string, string | null>,
): Record<string, string> {
  const result = new Map<string, string>();
  for (const layer of [base, patch]) {
    for (const [key, value] of Object.entries(layer)) {
      if (value === null) result.delete(key);
      else result.set(key, value);
    }
  }
  return Object.fromEntries(result);
}

function mergeRoute(base: RouteUpdate, patch: RouteUpdate): RouteUpdate {
  const result = { ...base, ...patch };
  if (patch.headers !== undefined) {
    result.headers = mergeHeaders(base.headers ?? {}, patch.headers);
  }
  if (patch.retry !== undefined) {
    result.retry = { ...base.retry, ...patch.retry };
  }
  if (patch.auth !== undefined && patch.auth !== null) {
    result.auth = { ...base.auth, ...patch.auth };
  }
  return result;
}

function mergeRoutes(base: RoutePatch[] | undefined, patch: RoutePatch[]): RoutePatch[] {
  if (patch.length === 0) return [];

  const result = [...(base ?? [])];
  const positions = new Map(result.map((route, index) => [route.id, index]));
  for (const entry of patch) {
    const position = positions.get(entry.id);
    if (entry.remove === true) {
      if (position !== undefined) result.splice(position, 1);
      continue;
    }

    if (position === undefined) {
      result.push(mergeRoute({ id: entry.id }, entry));
    } else {
      const existing = result[position];
      result[position] = existing.remove === true ? entry : mergeRoute(existing, entry);
    }
  }
  return result;
}

export function mergeLayers(base: SettingsWithDefaults, patch: ConfigPatch): SettingsWithDefaults;
export function mergeLayers(base: ConfigPatch, patch: ConfigPatch): ConfigPatch;
export function mergeLayers(base: ConfigPatch, patch: ConfigPatch): ConfigPatch {
  const result = { ...base };
  if (patch.listener !== undefined) {
    result.listener = { ...base.listener, ...patch.listener };
  }
  if (patch.delivery !== undefined) {
    result.delivery = {
      ...base.delivery,
      ...patch.delivery,
      retry: { ...base.delivery?.retry, ...patch.delivery.retry },
    };
  }
  if (patch.routes !== undefined) {
    result.routes = mergeRoutes(base.routes, patch.routes);
  }
  return result;
}

function completeRoute(route: RoutePatch): Route {
  if (route.remove === true || route.target === undefined) {
    throw new ConfigError(`routes.${route.id}.target`, "missing route target");
  }
  const original = newRoute(route.id);
  return {
    id: route.id,
    target: route.target,
    enabled: route.enabled ?? original.enabled,
    timeoutMs: route.timeoutMs ?? original.timeoutMs,
    headers: mergeHeaders(original.headers, route.headers ?? {}),
    retry: { ...original.retry, ...route.retry },
    auth: route.auth == null ? null : { ...defaultAuth(), ...route.auth },
  };
}

export function completeConfig(settings: SettingsWithDefaults): Config {
  const { minDelayMs, maxDelayMs } = settings.delivery.retry;
  if (minDelayMs > maxDelayMs) {
    throw new ConfigError("delivery.retry", "minimum delay exceeds maximum delay");
  }
  return {
    listener: settings.listener,
    delivery: settings.delivery,
    routes: settings.routes.map(completeRoute),
  };
}
