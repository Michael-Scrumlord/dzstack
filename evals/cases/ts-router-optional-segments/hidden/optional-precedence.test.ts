import assert from 'node:assert/strict'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const { Router } = await import(pathToFileURL(resolve('src/index.ts')).href)

function register(...patterns: string[]) {
  const router = new Router()
  patterns.forEach((pattern, index) => router.add({ method: 'GET', name: String(index), pattern }))
  return router
}

test('an optional capture ranks between a required parameter and a wildcard', () => {
  const router = register('/*rest', '/:opt?', '/:required', '/home')
  assert.equal(router.match('GET', '/home')?.name, '3')
  assert.equal(router.match('GET', '/misc')?.name, '2')
  assert.equal(router.match('GET', '/')?.name, '1')
  const withoutRequired = register('/*rest', '/:opt?')
  assert.equal(withoutRequired.match('GET', '/misc')?.name, '1')
})

test('a skipped optional contributes no rank at that path position', () => {
  const router = register('/:group/:page', '/:locale?/manual/:page', '/en/:section/:page')
  assert.equal(router.match('GET', '/manual/one')?.name, '1')
  assert.equal(router.match('GET', '/fr/manual/one')?.name, '1')
  assert.equal(router.match('GET', '/en/manual/one')?.name, '2')
})

test('terminal and omission tie breakers run before registration order', () => {
  const router = register('/:locale?/*rest', '/:zone?/manual', '/*other', '/manual', '/:topic?')
  assert.equal(router.match('GET', '/manual')?.name, '3')
  assert.equal(router.match('GET', '/')?.name, '4')
  const tiedWildcards = register('/:locale?/*rest', '/*other')
  assert.equal(tiedWildcards.match('GET', '/')?.name, '1')
  const identical = register('/:first?/manual', '/:second?/manual')
  assert.equal(identical.match('GET', '/manual')?.name, '0')
  assert.equal(identical.match('GET', '/us/manual')?.name, '0')
})

test('a route can skip a consumable optional to improve its shape', () => {
  const router = register('/:locale?/manual/*tail', '/:group/:page/*other')
  assert.deepEqual(router.match('GET', '/manual/manual/setup')?.params, {
    tail: ['manual', 'setup'],
  })
  assert.equal(router.match('GET', '/manual/manual/setup')?.name, '0')
  assert.equal(router.match('GET', '/fr/manual/setup')?.name, '1')
  assert.deepEqual(register('/:a?/:b').match('GET', '/page')?.params, { b: 'page' })
})

test('multiple assignments use the earliest optional only after comparing shapes', () => {
  const router = register('/:a?/:b?/manual/:c?/:d?/*parts')
  assert.deepEqual(router.match('GET', '/en/manual/one/two/three')?.params, {
    a: 'en', c: 'one', d: 'two', parts: ['three'],
  })
  assert.deepEqual(router.match('GET', '/manual/one')?.params, {
    c: 'one', parts: [],
  })
  assert.deepEqual(router.match('GET', '/manual')?.params, { parts: [] })
})

test('equal route shapes respect registration order across candidate groups', () => {
  const router = register('/:p?/book/:q', '/book/:q/:r?')
  assert.equal(router.match('GET', '/book/one')?.name, '0')
  const reverse = register('/book/:q/:r?', '/:p?/book/:q')
  assert.equal(reverse.match('GET', '/book/one')?.name, '0')
})
