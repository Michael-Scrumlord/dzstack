import { normalizeMethod } from './method.ts'
import { parsePattern } from './pattern.ts'
import { shapeOf } from './precedence.ts'
import type { RequestPath, RouteDefinition, RouteEntry } from './types.ts'

class MethodRoutes {
  #byLeadingLiteral = new Map<string, RouteEntry[]>()
  #atRoot: RouteEntry[] = []
  #dynamic: RouteEntry[] = []

  add(route: RouteEntry): void {
    const first = route.pattern.segments[0]

    if (!first) {
      this.#atRoot.push(route)
      return
    }

    if (first.kind !== 'literal') {
      this.#dynamic.push(route)
      return
    }

    let bucket = this.#byLeadingLiteral.get(first.value)
    if (!bucket) {
      bucket = []
      this.#byLeadingLiteral.set(first.value, bucket)
    }
    bucket.push(route)
  }

  // Buckets only narrow the search. The caller applies global precedence,
  // including registration order across entries in different buckets.
  *candidates(target: RequestPath): IterableIterator<RouteEntry> {
    const first = target.segments[0]
    const exact = first === undefined ? this.#atRoot : this.#byLeadingLiteral.get(first)

    if (exact) {
      yield* exact
    }

    yield* this.#dynamic
  }
}

export class RouteCatalog {
  #byName = new Map<string, RouteEntry>()
  #byMethod = new Map<string, MethodRoutes>()

  add(definition: RouteDefinition): void {
    const { name, method: inputMethod, pattern: source } = definition

    if (typeof name !== 'string' || name.length === 0 || this.#byName.has(name)) {
      throw new Error('Route name must be nonempty and unique')
    }

    // Construct and validate the entry before updating either index.
    const method = normalizeMethod(inputMethod)
    const pattern = parsePattern(source)
    const route: RouteEntry = {
      name,
      method,
      pattern,
      precedence: shapeOf(pattern),
      ordinal: this.#byName.size,
    }

    let routes = this.#byMethod.get(method)
    if (!routes) {
      routes = new MethodRoutes()
      this.#byMethod.set(method, routes)
    }
    routes.add(route)
    this.#byName.set(name, route)
  }

  byName(name: string): RouteEntry | undefined {
    return this.#byName.get(name)
  }

  methods(): IterableIterator<string> {
    return this.#byMethod.keys()
  }

  candidates(method: string, target: RequestPath): Iterable<RouteEntry> {
    return this.#byMethod.get(method)?.candidates(target) ?? []
  }
}
