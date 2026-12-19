/** Route definitions can be shared by the server and link-generating clients. */
export interface RouteDefinition {
  name: string
  method: string
  pattern: string
}

export interface RouterOptions {
  trailingSlash?: 'ignore' | 'strict'
}

export type Captures = Record<string, string | string[]>
export type LinkParams = Record<string, unknown>

export interface RouteMatch {
  name: string
  method: string
  params: Captures
}

export interface RequestPath {
  segments: readonly string[]
  trailingSlash: boolean
}

export interface LiteralSegment {
  kind: 'literal'
  value: string
}

export interface ParameterSegment {
  kind: 'parameter'
  name: string
}

export interface WildcardSegment {
  kind: 'wildcard'
  name: string
}

export type PatternSegment = LiteralSegment | ParameterSegment | WildcardSegment

export interface ParsedPattern {
  segments: readonly PatternSegment[]
  trailingSlash: boolean
}

export interface RouteEntry {
  name: string
  method: string
  pattern: ParsedPattern
  precedence: readonly number[]
  /** Ordinal across all methods and dispatch buckets. */
  ordinal: number
}

export interface CandidateMatch {
  route: RouteEntry
  captures: Captures
}
