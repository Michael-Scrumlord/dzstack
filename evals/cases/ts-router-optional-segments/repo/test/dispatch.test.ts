import assert from 'node:assert/strict'
import test from 'node:test'
import { Router } from '../src/index.ts'

test('registration is chainable and names identify routes across methods', () => {
  const router = new Router()
  assert.equal(router.add({ name: 'status', method: 'GET', pattern: '/health' }), router)
  assert.throws(() => router.add({ name: 'status', method: 'POST', pattern: '/health' }))
  assert.throws(() => router.add({ name: '', method: 'GET', pattern: '/' }))
  assert.equal(router.match('GET', '/health')?.name, 'status')
  assert.equal(router.match('POST', '/health'), null)
})

test('method discovery and HEAD fallback share match semantics', () => {
  const router = new Router()
    .add({ name: 'page', method: 'get', pattern: '/manual/:page' })
    .add({ name: 'edit', method: 'PUT', pattern: '/manual/:page' })
    .add({ name: 'print-head', method: 'head', pattern: '/manual/print' })

  assert.deepEqual(router.allowedMethods('/manual/setup'), ['GET', 'HEAD', 'PUT'])
  assert.deepEqual(router.allowedMethods('/manual/print'), ['GET', 'HEAD', 'PUT'])
  assert.deepEqual(router.allowedMethods('/manual'), [])
  assert.deepEqual(router.match('Head', '/manual/setup'), {
    name: 'page', method: 'GET', params: { page: 'setup' },
  })
  assert.equal(router.match('HEAD', '/manual/print')?.name, 'print-head')
  assert.equal(router.match('POST', '/manual/print'), null)
})

test('precedence compares parts left to right and breaks ties by registration', () => {
  const router = new Router()
    .add({ name: 'generic-print', method: 'GET', pattern: '/:area/print' })
    .add({ name: 'manual-rest', method: 'GET', pattern: '/manual/*parts' })
    .add({ name: 'manual-page', method: 'GET', pattern: '/manual/:page' })
    .add({ name: 'duplicate-shape', method: 'GET', pattern: '/manual/:chapter' })
    .add({ name: 'manual-home', method: 'GET', pattern: '/manual' })

  assert.equal(router.match('GET', '/manual/print')?.name, 'manual-page')
  assert.equal(router.match('GET', '/manual')?.name, 'manual-home')
  assert.equal(router.match('GET', '/manual/a/b')?.name, 'manual-rest')
  assert.equal(router.match('GET', '/policies/print')?.name, 'generic-print')

  const leftmost = new Router()
    .add({ name: 'late-literal', method: 'GET', pattern: '/:first/print' })
    .add({ name: 'early-literal', method: 'GET', pattern: '/manual/:page' })
  assert.equal(leftmost.match('GET', '/manual/print')?.name, 'early-literal')
})

test('strict slash matching filters candidates before ranking', () => {
  const router = new Router({ trailingSlash: 'strict' })
    .add({ name: 'print-slash', method: 'GET', pattern: '/manual/print/' })
    .add({ name: 'page', method: 'GET', pattern: '/manual/:page' })

  assert.equal(router.match('GET', '/manual/print')?.name, 'page')
  assert.equal(router.match('GET', '/manual/print/')?.name, 'print-slash')
  assert.equal(router.match('GET', '/manual/setup/'), null)
})
