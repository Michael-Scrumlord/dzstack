import assert from 'node:assert/strict'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const { Router } = await import(pathToFileURL(resolve('src/index.ts')).href)

test('matches both shapes and exposes only the captures for the chosen shape', () => {
  const router = new Router()
  router.add({ method: 'GET', name: 'handbook', pattern: '/:locale?/handbook/:page' })
  assert.deepEqual(router.match('GET', '/handbook/setup'), {
    name: 'handbook', method: 'GET', params: { page: 'setup' },
  })
  assert.deepEqual(router.match('get', '/fr/handbook/setup/'), {
    name: 'handbook', method: 'GET', params: { locale: 'fr', page: 'setup' },
  })
  assert.equal(router.match('GET', '/fr/handbook'), null)
  assert.equal(router.match('GET', '/handbook//setup'), null)
})

test('handles middle segments, decoding once and splitting before decoding', () => {
  const router = new Router()
  router.add({ method: 'GET', name: 'render', pattern: '/renders/:view?/%E2%98%83/*pieces' })
  assert.deepEqual(router.match('GET', '/renders/%E2%98%83')?.params, { pieces: [] })
  assert.deepEqual(
    router.match('GET', '/renders/en%2fGB/%E2%98%83/%252F/%3F%23/a+b/../?raw=%XX')?.params,
    { view: 'en/GB', pieces: ['%2F', '?#', 'a+b', '..'] },
  )
  assert.equal(router.match('GET', '/renders/%C0%AF/☃'), null)
  assert.equal(router.match('GET', '/renders/%ZZ/☃'), null)
  assert.equal(router.match('GET', 'https://example.com/renders/☃'), null)
})

test('strict trailing slashes work with omitted captures and root expansions', () => {
  const router = new Router({ trailingSlash: 'strict' })
  router.add({ method: 'GET', name: 'manual', pattern: '/manual/:edition?/' })
  router.add({ method: 'POST', name: 'root', pattern: '/:edition?/' })
  assert.equal(router.match('GET', '/manual/')?.name, 'manual')
  assert.equal(router.match('GET', '/manual'), null)
  assert.equal(router.match('GET', '/manual/eu/?preview=1')?.params.edition, 'eu')
  assert.equal(router.match('GET', '/manual/eu'), null)
  assert.deepEqual(router.match('POST', '/')?.params, {})
  assert.equal(router.match('POST', '//'), null)
  assert.equal(router.match('POST', '/eu'), null)
  assert.equal(router.match('POST', '/eu/')?.params.edition, 'eu')
})

test('method discovery and HEAD fallback use the same optional matching rules', () => {
  const router = new Router()
  router.add({ method: 'get', name: 'get', pattern: '/manual/:chapter?' })
  router.add({ method: 'head', name: 'head', pattern: '/:shelf?/*rest' })
  router.add({ method: 'post', name: 'post', pattern: '/:locale?/manual' })
  router.add({ method: 'PATCH', name: 'patch', pattern: '/manual/:version?' })
  assert.deepEqual(router.allowedMethods('/manual'), ['GET', 'HEAD', 'PATCH', 'POST'])
  assert.deepEqual(router.allowedMethods('/manual/one'), ['GET', 'HEAD', 'PATCH'])
  assert.deepEqual(router.allowedMethods('/manual/%F0%80%80%80'), [])
  assert.equal(router.match('head', '/manual')?.name, 'head')

  const fallback = new Router()
  fallback.add({ method: 'HEAD', name: 'fixed', pattern: '/other' })
  fallback.add({ method: 'GET', name: 'get', pattern: '/manual/:chapter?' })
  assert.equal(fallback.match('HEAD', '/manual')?.method, 'GET')
  assert.deepEqual(fallback.allowedMethods('/manual'), ['GET', 'HEAD'])
})

test('optional captures obey pattern validation and failed adds leave no route', () => {
  const router = new Router()
  for (const pattern of [
    '/:x?/:x', '/:x?/*x', '/:x/:x?', '/:x?/:x?', '/:9x?', '/:x??',
    '/draft?', '/:x?tail', '/*x?', '/*tail/:x?',
  ]) {
    assert.throws(() => router.add({ method: 'GET', name: 'route', pattern }), pattern)
  }
  router.add({ method: 'GET', name: 'route', pattern: '/:x?/%3F' })
  assert.equal(router.match('GET', '/%3F')?.name, 'route')
  assert.deepEqual(router.match('GET', '/a/%3F')?.params, { x: 'a' })
})
