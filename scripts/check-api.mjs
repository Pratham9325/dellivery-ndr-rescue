// Loopback HTTP replay. Use the real HTTP server, scheduler and TMS adapter.
// The network boundary of the sandbox is replaced with a fault-injecting stub.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFileSync, existsSync } from 'node:fs'
import { Store } from '../core/store.mjs'
import { application } from '../server.mjs'
import { pilot } from './pilot.mjs'

const file = 'pilot/sample_conversations.jsonl'
if (!existsSync(file)) await pilot()
const rows = readFileSync(file, 'utf8')
  .trim()
  .split(/\r?\n/)
  .map((l) => JSON.parse(l))
const monday = Date.parse('2026-12-21T04:00:00Z')
const realNow = Date.now
const store = new Store({ dir: ':memory:' })
const ledger = new Map()
let current,
  lost = 0,
  posts = 0,
  requests = 0
const transport = {
  pause: async () => {},
  send: async (url, init) => {
    const dest = new URL(url)
    if (init.headers.Authorization !== 'Bearer mock-' + current.awb)
      return new Response('', { status: 401 })
    if (dest.pathname === '/v1/ndr' && dest.searchParams.get('awb') === current.awb)
      return Response.json({ items: [current], next_page: null })
    if (dest.pathname.startsWith('/v1/pincodes/')) {
      current.pin = dest.pathname.split('/').pop()
      return Response.json({ serviceable: /^[1-9]\d{5}$/.test(current.pin) })
    }
    if (init.method !== 'POST') return new Response('', { status: 404 })
    posts++
    const key = init.headers['Idempotency-Key']
    const receipt = { path: dest.pathname, body: JSON.parse(init.body) }
    if (!key) return new Response('', { status: 400 })
    if (!ledger.has(key)) {
      ledger.set(key, receipt)
      current.saved = receipt
      lost++
      throw new TypeError('Simulate lost acknowledgment after commit')
    }
    if (JSON.stringify(receipt) !== JSON.stringify(ledger.get(key)))
      return new Response('', { status: 409 })
    return Response.json({ ok: true })
  },
}
const { server, desk } = application({ store, enableEval: true, transport })
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const base = 'http://127.0.0.1:' + server.address().port + '/api/eval/conversations'
async function post(suffix, body) {
  requests++
  const r = await fetch(base + suffix, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  assert.equal(r.status, 200)
  const data = await r.json()
  assert.ok(
    Array.isArray(data.messages) &&
      data.messages.every((m) => typeof m.text === 'string' && m.text.length > 0),
  )
  return data
}
const expectedPaths = {
  reattempt: 'reattempt',
  address_update: 'address',
  rto: 'rto',
  opt_out: 'opt-out',
  prepaid: 'payment-mode',
}
let checked = 0,
  expectedWrites = 0
try {
  Date.now = () => monday
  for (const row of rows) {
    const awb = 'EXAMPLE-' + row.conversation_id
    current = {
      awb,
      ndr_id: awb,
      customer: { preferred_language: row.language },
      address: { city: row.city },
      reason_code: row.reason_code,
      brand: row.brand,
    }
    const first = await post('', { awb, tms_api_key: 'mock-' + awb })
    assert.equal(first.messages.length, 1)
    const id = first.conversation_id
    assert.ok(id)
    const suffix = '/' + id + '/messages'
    for (const text of row.customer_turns) {
      assert.equal(current.saved, undefined, 'Write before final customer turn')
      await post(suffix, { text })
    }
    if (row.customer_turns.length === 0)
      for (const step of [1, 2, 3]) await desk.jobs(monday + step * 1800000)
    const c = store.get(id)
    const gold = row.gold
    assert.equal(c.outcome || c.lastIntent, gold.action, row.conversation_id)
    assert.equal(c.lang, row.language)
    const path = expectedPaths[gold.action]
    if (path) {
      expectedWrites++
      assert.equal(current.saved?.path, '/v1/shipments/' + awb + '/' + path)
      const p = current.saved.body
      if (path === 'address') {
        assert.equal(current.pin, gold.pincode)
        assert.deepEqual(p, {
          line1: gold.line1,
          landmark: gold.landmark,
          pincode: gold.pincode,
          city: row.city,
        })
      }
      if (path === 'payment-mode') assert.equal(p.mode, 'prepaid')
      if (path === 'reattempt') {
        assert.equal(p.slot, gold.slot)
        assert.equal(
          p.date,
          new Date(monday + gold.day_offset * 86400000).toISOString().slice(0, 10),
        )
      }
      if (path === 'opt-out') assert.deepEqual((await post(suffix, { text: 'hello' })).messages, [])
    } else assert.equal(current.saved, undefined)
    if (gold.action === 'no_reply') {
      assert.equal(c.state, 'Needs ops')
      assert.equal(c.events.filter((e) => e.role === 'agent').length, 2)
    }
    checked++
  }
  assert.equal(ledger.size, expectedWrites)
  assert.equal(posts, 2 * expectedWrites)
  console.log(
    JSON.stringify(
      {
        mode: 'Local HTTP with simulated TMS',
        checked,
        requests,
        expectedWrites,
        lost,
        posts,
        uniqueWrites: ledger.size,
        duplicates: ledger.size - expectedWrites,
      },
      null,
      2,
    ),
  )
} finally {
  Date.now = realNow
  server.close()
  store.db.close()
}
