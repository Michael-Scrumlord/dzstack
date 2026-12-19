import assert from 'node:assert/strict'
import test from 'node:test'
import { Router } from '../src/index.ts'

test('routes see decoded segments after raw slashes and suffixes are handled', () => {
  const router = new Router()
    .add({ name: 'manual', method: 'GET', pattern: '/man%75al/:page' })
    .add({ name: 'chapter', method: 'GET', pattern: '/%3Achapter/%2Aarchive' })

  assert.deepEqual(router.match('GET', '/manual/a%2fb%3F%23+/?bad=%ZZ')?.params, { page: 'a/b?#+' })
  assert.equal(router.match('GET', '/manual/%252F#fragment')?.params.page, '%2F')
  assert.equal(router.match('GET', '/manual/..')?.params.page, '..')
  assert.equal(router.match('GET', '/MANUAL/readme'), null)
  assert.equal(router.match('GET', '/:chapter/*archive')?.name, 'chapter')
})

test('wildcards capture decoded segments and may capture zero segments', () => {
  const router = new Router().add({ name: 'media', method: 'GET', pattern: '/media/*bits' })
  assert.deepEqual(router.match('GET', '/media/x%2Fy/%FF'), null)
  assert.deepEqual(router.match('GET', '/media/x%2Fy/%E2%98%83')?.params, { bits: ['x/y', '☃'] })
  assert.deepEqual(router.match('GET', '/media/')?.params, { bits: [] })
})

test('invalid targets are misses even when a root wildcard exists', () => {
  const router = new Router().add({ name: 'catch', method: 'GET', pattern: '/*parts' })
  for (const target of ['', 'manual/setup', '//', '/manual//', '/a//b', '/%', '/%ED%A0%80']) {
    assert.equal(router.match('GET', target), null, target)
    assert.deepEqual(router.allowedMethods(target), [], target)
  }
  assert.deepEqual(router.match('GET', '/')?.params, { parts: [] })
})

test('invalid patterns do not reserve names', () => {
  const router = new Router()
  for (const pattern of ['a', '/a//b', '/a/*rest/more', '/:id/*id', '/:9id', '/a#b', '/%ZZ']) {
    assert.throws(() => router.add({ name: 'page', method: 'GET', pattern }), pattern)
  }
  router.add({ name: 'page', method: 'GET', pattern: '/a' })
  assert.equal(router.match('GET', '/a')?.name, 'page')
})

test('special JavaScript property names are still capture names', () => {
  const router = new Router()
    .add({ name: 'record', method: 'GET', pattern: '/audit/:__proto__/:constructor' })
  assert.deepEqual(router.match('GET', '/audit/old/new')?.params, {
    ['__proto__']: 'old',
    constructor: 'new',
  })
})
