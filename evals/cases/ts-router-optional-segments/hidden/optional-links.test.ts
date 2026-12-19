import assert from 'node:assert/strict'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const { Router } = await import(pathToFileURL(resolve('src/index.ts')).href)

test('generates with absent, undefined and supplied optionals in any position', () => {
  const router = new Router({ trailingSlash: 'strict' })
  router.add({ method: 'GET', name: 'manual', pattern: '/:locale?/man%75al/:edition?/:page/:format?/' })
  assert.equal(router.href('manual', { page: 'intro' }), '/manual/intro/')
  assert.equal(
    router.href('manual', { locale: undefined, edition: 'été', page: 'a/b', format: undefined }),
    '/manual/%C3%A9t%C3%A9/a%2Fb/',
  )
  const path = router.href('manual', { locale: 'fr+CA', page: '%2F?#', format: 'pdf/v2' })
  assert.equal(path, '/fr%2BCA/manual/%252F%3F%23/pdf%2Fv2/')
  // Matching independently prefers the required capture at the first position
  // after the literal when an optional and required segment could swap roles.
  assert.deepEqual(router.match('GET', path)?.params, {
    locale: 'fr+CA', page: '%2F?#', format: 'pdf/v2',
  })
})

test('zero-segment expansions use root with or without a final slash in the pattern', () => {
  const router = new Router({ trailingSlash: 'strict' })
  router.add({ method: 'GET', name: 'plain', pattern: '/:a?/:b?' })
  router.add({ method: 'POST', name: 'files', pattern: '/:zone?/*parts/' })
  assert.equal(router.href('plain'), '/')
  assert.equal(router.href('plain', { b: 'west' }), '/west')
  assert.equal(router.href('files', { parts: [], zone: undefined }), '/')
  assert.deepEqual(router.match('POST', '/')?.params, { parts: [] })
  const path = router.href('files', { parts: ['art/work', '🖼'] })
  assert.equal(path, '/art%2Fwork/%F0%9F%96%BC/')
  assert.deepEqual(router.match('POST', path)?.params, { zone: 'art/work', parts: ['🖼'] })
})

test('optional values use required string validation and own-property semantics', () => {
  const router = new Router()
  router.add({ method: 'GET', name: 'file', pattern: '/:locale?/file/:key/*parts' })
  for (const locale of ['', null, false, 3, ['fr'], { value: 'fr' }]) {
    assert.throws(() => router.href('file', { key: 'readme', parts: [], locale }))
  }
  assert.throws(() => router.href('file', { parts: [] }))
  assert.throws(() => router.href('file', { key: 'readme' }))
  assert.throws(() => router.href('file', { key: 'readme', parts: [''] }))
  const inherited = Object.assign(Object.create({ locale: 'fr' }), { key: 'readme', parts: [] })
  assert.equal(router.href('file', inherited), '/file/readme')
})
