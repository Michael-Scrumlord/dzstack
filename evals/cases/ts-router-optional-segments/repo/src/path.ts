import type { RequestPath } from './types.ts'

interface RawPath {
  segments: string[]
  trailingSlash: boolean
}

function targetPath(target: string): string {
  const delimiter = target.search(/[?#]/)
  return delimiter === -1 ? target : target.slice(0, delimiter)
}

export function splitPath(path: string): RawPath {
  if (!path.startsWith('/')) {
    throw new Error('Paths must start with a slash')
  }

  if (path === '/') {
    return { segments: [], trailingSlash: false }
  }

  const trailingSlash = path.endsWith('/')
  const end = trailingSlash ? -1 : undefined
  const segments = path.slice(1, end).split('/')

  if (segments.includes('')) {
    throw new Error('Empty path segment')
  }

  return { segments, trailingSlash }
}

export function readTarget(target: string): RequestPath | undefined {
  try {
    const { segments, trailingSlash } = splitPath(targetPath(target))
    return {
      segments: segments.map(segment => decodeURIComponent(segment)),
      trailingSlash,
    }
  } catch {
    // Invalid request targets are handled the same as a path with no route.
    return undefined
  }
}

export function slashMatches(
  target: RequestPath,
  patternTrailingSlash: boolean,
  policy: 'ignore' | 'strict',
): boolean {
  if (policy === 'ignore' || target.segments.length === 0) {
    return true
  }

  return target.trailingSlash === patternTrailingSlash
}

export function renderPath(segments: string[], trailingSlash: boolean): string {
  if (segments.length === 0) {
    return '/'
  }

  return '/' + segments.map(segment => encodeURIComponent(segment)).join('/')
    + (trailingSlash ? '/' : '')
}
