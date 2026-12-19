import { renderPath } from './path.ts'
import type { LinkParams, ParsedPattern } from './types.ts'

function ownValue(params: LinkParams, name: string): unknown {
  return Object.hasOwn(params, name) ? params[name] : undefined
}

function requireSegment(name: string, value: unknown): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error('Expected a nonempty segment for ' + name)
  }

  return value
}

function appendWildcard(pieces: string[], name: string, value: unknown): void {
  if (!Array.isArray(value)) {
    throw new Error('Expected an array of segments for ' + name)
  }

  for (const part of value) {
    pieces.push(requireSegment(name, part))
  }
}

export function linkPath(pattern: ParsedPattern, params: LinkParams): string {
  const pieces: string[] = []

  for (const segment of pattern.segments) {
    if (segment.kind === 'literal') {
      pieces.push(segment.value)
      continue
    }

    const value = ownValue(params, segment.name)

    if (segment.kind === 'wildcard') {
      appendWildcard(pieces, segment.name, value)
    } else {
      pieces.push(requireSegment(segment.name, value))
    }
  }

  return renderPath(pieces, pattern.trailingSlash)
}
