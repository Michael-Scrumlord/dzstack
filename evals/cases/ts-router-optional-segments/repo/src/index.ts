import { RouteCatalog } from './catalog.ts'
import { linkPath } from './link.ts'
import { bestMatch } from './match.ts'
import { advertisedMethods, methodPreference, normalizeMethod } from './method.ts'
import { readTarget } from './path.ts'
import type { LinkParams, RouteDefinition, RouteMatch, RouterOptions } from './types.ts'

export type { Captures, LinkParams, RouteDefinition, RouteMatch, RouterOptions } from './types.ts'

export class Router {
  #catalog = new RouteCatalog()
  #trailingSlash: 'ignore' | 'strict'

  constructor(options: RouterOptions = {}) {
    this.#trailingSlash = options.trailingSlash ?? 'ignore'
  }

  add(definition: RouteDefinition): this {
    this.#catalog.add(definition)
    return this
  }

  match(method: string, target: string): RouteMatch | null {
    const normalized = normalizeMethod(method)
    const path = readTarget(target)

    if (!path) {
      return null
    }

    for (const preferred of methodPreference(normalized)) {
      const candidates = this.#catalog.candidates(preferred, path)
      const winner = bestMatch(candidates, path, this.#trailingSlash)

      if (winner) {
        return {
          name: winner.route.name,
          method: winner.route.method,
          params: winner.captures,
        }
      }
    }

    return null
  }

  allowedMethods(target: string): string[] {
    const path = readTarget(target)
    if (!path) {
      return []
    }

    const matching: string[] = []
    for (const method of this.#catalog.methods()) {
      const candidates = this.#catalog.candidates(method, path)
      if (bestMatch(candidates, path, this.#trailingSlash)) {
        matching.push(method)
      }
    }

    return advertisedMethods(matching)
  }

  href(name: string, params: LinkParams = {}): string {
    const route = this.#catalog.byName(name)
    if (!route) {
      throw new Error('Unknown route ' + name)
    }

    return linkPath(route.pattern, params)
  }
}
