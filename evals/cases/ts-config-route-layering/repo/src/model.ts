export interface Listener {
  host: string;
  port: number;
}

export interface DeliveryRetry {
  attempts: number;
  minDelayMs: number;
  maxDelayMs: number;
}

export interface Delivery {
  enabled: boolean;
  batchSize: number;
  tags: string[];
  signingKey: string | null;
  retry: DeliveryRetry;
}

export interface RouteRetry {
  attempts: number;
  delayMs: number;
}

export interface Auth {
  header: string;
  token: string | null;
}

export interface Route {
  id: string;
  target: string;
  enabled: boolean;
  timeoutMs: number;
  headers: Record<string, string>;
  retry: RouteRetry;
  auth: Auth | null;
}

export interface Config {
  listener: Listener;
  delivery: Delivery;
  routes: Route[];
}

export interface RouteSettingsPatch {
  target?: string;
  enabled?: boolean;
  timeoutMs?: number;
  headers?: Record<string, string | null>;
  retry?: Partial<RouteRetry>;
  auth?: Partial<Auth> | null;
}

export type RoutePatch =
  | ({ id: string; remove?: never } & RouteSettingsPatch)
  | { id: string; remove: true };

export interface ConfigPatch {
  listener?: Partial<Listener>;
  delivery?: Partial<Omit<Delivery, "retry">> & { retry?: Partial<DeliveryRetry> };
  routes?: RoutePatch[];
}

// The resolver carries incomplete routes between layers. Only the completed
// configuration is exposed to workers.
export type PendingRoute = Omit<Route, "target"> & { target?: string };

export interface LoadOptions {
  files?: readonly string[];
  env?: Readonly<Record<string, string | undefined>>;
  overrides?: unknown;
}
