import { slashMatches } from './path.ts'
import { compareRoutes } from './precedence.ts'
import type { CandidateMatch, Captures, RequestPath, RouteEntry } from './types.ts'

function capturePath(route: RouteEntry, target: RequestPath): Captures | undefined {
  const fields: [string, string | string[]][] = []
  let offset = 0

  for (const segment of route.pattern.segments) {
    if (segment.kind === 'wildcard') {
      fields.push([segment.name, target.segments.slice(offset)])
      offset = target.segments.length
      break
    }

    const value = target.segments[offset]
    if (value === undefined) {
      return undefined
    }

    if (segment.kind === 'literal') {
      if (segment.value !== value) {
        return undefined
      }
    } else {
      fields.push([segment.name, value])
    }

    offset++
  }

  if (offset !== target.segments.length) {
    return undefined
  }

  // Object.fromEntries treats capture names as data, including __proto__.
  return Object.fromEntries(fields)
}

export function bestMatch(
  candidates: Iterable<RouteEntry>,
  target: RequestPath,
  policy: 'ignore' | 'strict',
): CandidateMatch | undefined {
  let best: CandidateMatch | undefined

  for (const route of candidates) {
    if (best && compareRoutes(route, best.route) <= 0) {
      continue
    }

    if (!slashMatches(target, route.pattern.trailingSlash, policy)) {
      continue
    }

    const captures = capturePath(route, target)
    if (captures) {
      best = { route, captures }
    }
  }

  return best
}
