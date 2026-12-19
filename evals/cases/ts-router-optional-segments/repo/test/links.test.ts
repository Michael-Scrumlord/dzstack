import assert from 'node:assert/strict'
import test from 'node:test'
import { Router } from '../src/index.ts'

test('generation encodes each segment and uses the declared trailing slash', () => {
  const router = new Router({ trailingSlash: 'strict' })
    .add({ name: 'browse', method: 'GET', pattern: '/man%75al/:page/*parts/' })
  const path = router.href('browse', { page: 'first/second', parts: ['é', '#?+'] })

  assert.equal(path, '/manual/first%2Fsecond/%C3%A9/%23%3F%2B/')
  assert.deepEqual(router.match('GET', path)?.params, {
    page: 'first/second', parts: ['é', '#?+'],
  })
})

test('generation validates captures and ignores unused values', () => {
  const router = new Router()
    .add({ name: 'media', method: 'GET', pattern: '/media/:page/*bits' })

  assert.equal(router.href('media', { page: 'a', bits: [], unused: null }), '/media/a')
  for (const params of [
    { page: '', bits: [] },
    { page: 1, bits: [] },
    { page: 'a', bits: [false] },
    { page: 'a', bits: [''] },
    { page: 'a' },
    Object.assign(Object.create({ page: 'a' }), { bits: [] }),
  ]) {
    assert.throws(() => router.href('media', params))
  }
  assert.throws(() => router.href('missing'))
})

test('root has one canonical spelling', () => {
  const router = new Router({ trailingSlash: 'strict' })
    .add({ name: 'root', method: 'GET', pattern: '/' })
    .add({ name: 'files', method: 'GET', pattern: '/*parts/' })

  assert.equal(router.href('root'), '/')
  assert.equal(router.href('files', { parts: [] }), '/')
  assert.equal(router.match('GET', '/')?.name, 'root')
  assert.equal(router.match('GET', '/a/')?.name, 'files')
})
