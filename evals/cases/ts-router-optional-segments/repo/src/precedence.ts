import type { ParsedPattern, RouteEntry } from './types.ts'

const specificity = {
  literal: 2,
  parameter: 1,
  wildcard: 0,
} as const

export function shapeOf(pattern: ParsedPattern): number[] {
  return pattern.segments.map(segment => specificity[segment.kind])
}

/** A positive result means left has priority. */
function compareShapes(left: readonly number[], right: readonly number[]): number {
  const sharedLength = Math.min(left.length, right.length)

  for (let index = 0; index < sharedLength; index++) {
    const difference = left[index] - right[index]
    if (difference !== 0) {
      return difference
    }
  }

  // For two matches on the same path, a leftover part at the end of a
  // compared shape can only be a wildcard that captured nothing.
  return right.length - left.length
}

export function compareRoutes(left: RouteEntry, right: RouteEntry): number {
  return compareShapes(left.precedence, right.precedence) || right.ordinal - left.ordinal
}
