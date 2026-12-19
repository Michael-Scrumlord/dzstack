import { readFileSync } from "node:fs";
import { defaults } from "./defaults.ts";
import { environmentPatch } from "./environment.ts";
import { completeConfig, mergeLayers } from "./merge.ts";
import type { Config, ConfigPatch, LoadOptions } from "./model.ts";
import { ConfigError, parsePatch } from "./parse.ts";

export { dumpConfig } from "./dump.ts";
export { ConfigError } from "./parse.ts";
export type { Config, LoadOptions } from "./model.ts";

function readPatch(path: string): ConfigPatch {
  let input: unknown;
  try {
    input = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new ConfigError(path, error instanceof Error ? error.message : "could not read JSON");
  }
  return parsePatch(input, path);
}

export function loadConfig(options: LoadOptions = {}): Config {
  const { files = [], env = process.env, overrides } = options;
  let fromFiles: ConfigPatch = {};
  for (const path of files) {
    fromFiles = mergeLayers(fromFiles, readPatch(path));
  }

  let result = mergeLayers(defaults(), fromFiles);
  const knownRoutes = result.routes.map((route) => route.id);
  result = mergeLayers(result, environmentPatch(env, knownRoutes));
  if (overrides !== undefined) {
    result = mergeLayers(result, parsePatch(overrides, "overrides"));
  }
  return completeConfig(result);
}
