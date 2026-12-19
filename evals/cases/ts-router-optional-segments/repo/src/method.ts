// Accept HTTP token characters, but keep method dispatch case insensitive.
const methodToken = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/

export function normalizeMethod(method: string): string {
  if (typeof method !== 'string' || !methodToken.test(method)) {
    throw new Error('Invalid HTTP method')
  }

  return method.toUpperCase()
}

export function methodPreference(method: string): readonly string[] {
  return method === 'HEAD' ? ['HEAD', 'GET'] : [method]
}

export function advertisedMethods(matchingMethods: Iterable<string>): string[] {
  const methods = new Set(matchingMethods)

  if (methods.has('GET')) {
    methods.add('HEAD')
  }

  return [...methods].sort()
}
