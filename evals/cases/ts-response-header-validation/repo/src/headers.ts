export type HeaderValue = string | readonly string[];

/** One entry per supplied spelling, which may include case variants. */
export type HeaderInput = Readonly<Record<string, HeaderValue>>;

/** Headers on a response descriptor, with array values kept separate. */
export type ResponseHeaders = Record<string, string | string[]>;

export type HeaderLayer = ReadonlyMap<string, HeaderValue>;

function normalizeName(name: string): string {
  return name.trim().toLowerCase();
}

function normalizeValue(value: HeaderValue): HeaderValue {
  if (typeof value === 'string') {
    return value.trim();
  }

  // Arrays describe repeated fields, so normalize each member independently.
  return value.map((item) => item.trim());
}

export function normalizeHeaders(input: HeaderInput = {}): HeaderLayer {
  const layer = new Map<string, HeaderValue>();
  for (const [name, value] of Object.entries(input)) {
    layer.set(normalizeName(name), normalizeValue(value));
  }
  return layer;
}

/** Merge from least to most specific so route headers win over defaults. */
export function mergeHeaders(...layers: HeaderLayer[]): ResponseHeaders {
  const merged = new Map<string, HeaderValue>();

  for (const layer of layers) {
    for (const [name, value] of layer) {
      merged.set(name, value);
    }
  }

  const entries = Array.from(merged, ([name, value]) => {
    // Every descriptor gets its own arrays, including for inherited headers.
    const output = typeof value === 'string' ? value : [...value];
    return [name, output] as const;
  });

  return Object.fromEntries(entries);
}
