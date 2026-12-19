import { splitPath } from './path.ts'
import type { ParsedPattern, PatternSegment } from './types.ts'

const captureName = /^[A-Za-z_][A-Za-z0-9_]*$/

function parseSegment(raw: string): PatternSegment {
  if (/[?#]/.test(raw)) {
    throw new Error('Use percent escapes for reserved literal characters')
  }

  const marker = raw[0]
  if (marker !== ':' && marker !== '*') {
    return { kind: 'literal', value: decodeURIComponent(raw) }
  }

  const name = raw.slice(1)
  if (!captureName.test(name)) {
    throw new Error('Invalid capture name')
  }

  if (marker === '*') {
    return { kind: 'wildcard', name }
  }

  return { kind: 'parameter', name }
}

export function parsePattern(source: string): ParsedPattern {
  const { segments: rawSegments, trailingSlash } = splitPath(source)
  const segments = rawSegments.map(parseSegment)
  const names = new Set<string>()

  for (const [index, segment] of segments.entries()) {
    if (segment.kind === 'literal') {
      continue
    }

    if (segment.kind === 'wildcard' && index !== segments.length - 1) {
      throw new Error('A wildcard must be the last segment')
    }

    if (names.has(segment.name)) {
      throw new Error('A capture name may appear only once in a pattern')
    }
    names.add(segment.name)
  }

  return { segments, trailingSlash }
}
