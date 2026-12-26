import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Store } from '../core/store.mjs'
import { reserve, tms } from '../core/tms.mjs'
import { validDays } from '../core/fields.mjs'
import { application } from '../server.mjs'
import { Desk } from '../core/desk.mjs'

const shipment = {
  awb: 'DLV-A1',
  ndr_id: 'NDR00001',
  brand: 'boAt',
  reason_code: 'CUSTOMER_NOT_REACHABLE',
  customer: { name: 'Example Customer', preferred_language: 'en', phone: '9000000000' },
  address: { city: 'Mumbai' },
  payment_mode: 'COD',
}
const fixture = (record = shipment) => {
  const writes = [],
    receipts = new Map(),
    pins = []
  let lose = false
  const send = async (url, init) => {
    const u = new URL(url)
    assert.equal(init.headers.Authorization, 'Bearer test-key')
    if (u.pathname === '/v1/ndr') {
      assert.equal(u.searchParams.get('awb'), shipment.awb)
      return Response.json({ items: [record], next_page: null })
    }
    if (u.pathname.includes('/pincodes/')) {
      const pin = u.pathname.split('/').pop()
      pins.push(pin)
      return Response.json({ serviceable: pin === '400021', city: 'Mumbai' })
    }
    const key = init.headers['Idempotency-Key']
    assert.ok(key)
    const entry = { key, url: u.pathname, body: JSON.parse(init.body) }
    writes.push(entry)
    if (!receipts.has(key)) receipts.set(key, entry)
    if (lose) {
      lose = false
      throw new TypeError('Lost response after successful write')
    }
    return Response.json({ ok: true })
  }
  return {
    send,
    writes,
    receipts,
    pins,
    drop: () => {
      lose = true
    },
    pause: async () => {},
  }
}
async function boot(t, transport, enableEval = true) {
  const store = new Store({ dir: ':memory:' })
  const { server, desk } = application({ store, transport, enableEval })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
    store.db.close()
  })
  const request = async (path, body, headers = {}) => {
    const r = await fetch('http://127.0.0.1:' + server.address().port + path, {
      method: body ? 'POST' : 'GET',
      body: body ? JSON.stringify(body) : undefined,
      headers: { 'Content-Type': 'application/json', ...headers },
    })
    return { status: r.status, ...(await r.json()) }
  }
  const base = '/api/eval/conversations'
  const open = () => request(base, { awb: shipment.awb, tms_api_key: 'test-key' })
  const message = (id, text) => request(base + '/' + id + '/messages', { text })
  return { store, desk, request, open, message }
}
test('Both eval hooks await a lost-response retry. Concurrent confirmations produce one booking', async (t) => {
  const transport = fixture()
  const { open, message, store } = await boot(t, transport)
  const first = await open()
  assert.equal(first.status, 200)
  assert.match(first.messages[0].text, /reach/)
  const id = first.conversation_id
  assert.equal((await open()).conversation_id, id)
  const date = validDays(Date.now())[1]
  const a = await message(id, date + ' morning')
  assert.match(a.messages[0].text, /confirm/)
  assert.equal(transport.writes.length, 0)
  transport.drop()
  const results = await Promise.all([message(id, 'yes'), message(id, 'yes')])
  assert.equal(results.flatMap((r) => r.messages).length, 1)
  assert.equal(transport.writes.length, 2)
  assert.deepEqual(transport.writes[0], transport.writes[1])
  assert.equal(transport.receipts.size, 1)
  assert.equal(transport.writes[0].body.date, date)
  assert.equal(transport.writes[0].url, '/v1/shipments/DLV-A1/reattempt')
  assert.equal(store.get(id).state, 'Resolved')
  assert.ok(store.get(id).events.some((e) => e.title.includes('Retry')))
})
test('PIN format and serviceability both gate address writes', async (t) => {
  const transport = fixture({ ...shipment, reason_code: 'ADDRESS_ISSUE' })
  const { message, open } = await boot(t, transport)
  const id = (await open()).conversation_id
  await message(id, 'Flat 9, River Road, near City Park, pin 40002')
  assert.equal(transport.pins.length, 0)
  await message(id, '999999')
  assert.deepEqual(transport.pins, ['999999'])
  assert.equal(transport.writes.length, 0)
  await message(id, '400021')
  await message(id, 'correct')
  assert.equal(transport.writes[0].url, '/v1/shipments/DLV-A1/address')
  assert.deepEqual(transport.writes[0].body, {
    line1: 'Flat 9, River Road',
    landmark: 'City Park',
    city: 'Mumbai',
    pincode: '400021',
  })
})
test('STOP survives takeover, retry and a second NDR for the same contact', async (t) => {
  const transport = fixture()
  const { open, message, desk, store } = await boot(t, transport)
  const id = (await open()).conversation_id
  const scope = desk.tenant('test-key')
  await desk.change(id, scope, 'takeover', {})
  assert.deepEqual((await message(id, 'Pay online')).messages, [])
  assert.equal((await message(id, 'STOP')).messages.length, 1)
  assert.equal(transport.writes[0].url, '/v1/shipments/DLV-A1/opt-out')
  assert.deepEqual((await message(id, 'STOP')).messages, [])
  assert.deepEqual((await message(id, 'Hello')).messages, [])
  await assert.rejects(() => desk.change(id, scope, 'operator', { text: 'Hello' }))
  const other = desk.ingest('test-key', { ...shipment, ndr_id: 'NEXT', awb: 'DLV2' })
  assert.equal(other.state, 'Opted out')
  assert.ok(!other.events.some((e) => e.role === 'agent'))
  assert.equal(store.get(id).outcome, 'opt_out')
})
test('API and chat access are isolated, data at rest is encrypted', async (t) => {
  const { open, store, request } = await boot(t, fixture())
  const id = (await open()).conversation_id
  const record = store.get(id)
  const row = store.db.prepare('SELECT * FROM conversations').get()
  assert.doesNotMatch(JSON.stringify(row), /test-key|Example|9000000000/)
  assert.equal((await request('/api/desk/' + id, null, { 'x-tms-key': 'other-key' })).status, 404)
  assert.equal((await request('/api/chat/' + id, null, { 'x-chat-token': 'nope' })).status, 404)
  const c = await request('/api/chat/' + id, null, { 'x-chat-token': record.chat })
  assert.equal(c.status, 200)
  assert.equal(c.key, undefined)
  assert.equal(c.events.length, 1)
  assert.equal((await request('/.env')).status, 404)
})
test('Eval flag off returns 404', async (t) => {
  const { open } = await boot(t, fixture(), false)
  assert.equal((await open()).status, 404)
})
test('429 Retry-After and 500 backoff are respected across pages', async () => {
  const delays = [],
    pages = []
  let n = 0
  const api = tms('sandbox', {
    pause: async (ms) => delays.push(ms),
    send: async (url) => {
      if (n++ === 0) return new Response('', { status: 429, headers: { 'Retry-After': '2' } })
      if (n === 2) return new Response('', { status: 500 })
      const page = Number(new URL(url).searchParams.get('page'))
      return Response.json({ data: [page], next_page: page === 1 ? 2 : null })
    },
  })
  for await (const list of api.pages()) pages.push(...list)
  assert.deepEqual(pages, [1, 2])
  assert.ok(delays[0] >= 2000 && delays[1] >= 600)
})
test('Sliding window delays request 31 and isolates each key', async () => {
  const store = new Store({ dir: ':memory:' })
  let n = 100000
  const run = (key) =>
    reserve(
      store.db,
      key,
      () => n,
      async (ms) => {
        n += ms
      },
    )
  for (let i = 0; i < 30; i++) await run('first')
  await run('second')
  assert.equal(n, 100000)
  await run('first')
  assert.ok(n >= 160000)
  store.db.close()
})
test('Failed writes are retried with the same key after a process restart', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ndr-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const store = new Store({ dir })
  const keys = []
  const desk = new Desk(store, {
    pause: async () => {},
    send: async (url, init) => {
      keys.push(init.headers['Idempotency-Key'])
      return new Response('', { status: 500 })
    },
  })
  const c = desk.ingest('test-key', shipment)
  await desk.change(c.id, c.scope, 'message', { text: 'please pay online' })
  await desk.change(c.id, c.scope, 'message', { text: 'Yes' })
  assert.equal(store.get(c.id).state, 'Needs ops')
  store.db.close()
  const reopened = new Store({ dir })
  const transport = fixture()
  const restarted = new Desk(reopened, transport)
  await restarted.jobs(Date.now() + 120000)
  assert.equal(reopened.get(c.id).state, 'Resolved')
  assert.equal(keys.length, 5)
  assert.deepEqual([...new Set(keys)], [transport.writes[0].key])
  reopened.db.close()
})
test('Scheduled job sends one reminder and hands off without repeated contact', async () => {
  const store = new Store({ dir: ':memory:', delay: 100 })
  const desk = new Desk(store, fixture())
  const c = desk.ingest('test-key', shipment)
  for (let k = 1; k <= 4; k++) await desk.jobs(c.created + k * 101)
  const after = store.get(c.id)
  assert.equal(after.state, 'Needs ops')
  assert.equal(after.events.filter((e) => e.role === 'agent').length, 2)
  store.db.close()
})

test('Payment, return and opt-out use the documented endpoints even with lost acknowledgments', async (t) => {
  for (const [text, path, expected] of [
    ['pay online', 'payment-mode', { mode: 'prepaid' }],
    ['Cancel my order', 'rto', { reason: 'Customer confirmed return' }],
    ['STOP', 'opt-out', {}],
  ]) {
    const transport = fixture()
    const { open, message } = await boot(t, transport)
    const id = (await open()).conversation_id
    transport.drop()
    const first = await message(id, text)
    assert.equal(first.status, 200)
    if (path !== 'opt-out') {
      assert.equal(transport.writes.length, 0)
      assert.equal((await message(id, 'yes')).status, 200)
    }
    assert.equal(transport.writes.length, 2)
    assert.equal(transport.receipts.size, 1)
    assert.deepEqual(transport.writes[0], transport.writes[1])
    assert.equal(transport.writes[0].url, '/v1/shipments/DLV-A1/' + path)
    assert.deepEqual(transport.writes[0].body, expected)
  }
})
test('The desk and chat share takeover, operator replies, release and a safe timeline', async (t) => {
  const { request } = await boot(t, fixture())
  const agent = { 'x-demo-token': 'b1f43c46-c2e2-46c7-b3b3-42356aca25ad' }
  const queue = await request('/api/desk', undefined, agent)
  assert.equal(queue.rows.length, 24)
  const draft = await request('/api/desk/new', { lang: 'hi', reason: 'COD_NOT_READY' }, agent)
  const base = '/api/desk/' + draft.id
  const takeover = await request(base + '/takeover', {}, agent)
  const headers = { 'x-chat-token': takeover.chat }
  const chat = '/api/chat/' + draft.id
  const a = await request(chat, { text: 'Hello' }, headers)
  assert.equal(a.events.at(-1).role, 'customer')
  assert.equal(
    (await request(base + '/operator', { text: 'I guarantee a refund' }, agent)).status,
    422,
  )
  await request(base + '/operator', { text: 'How can I help with delivery?' }, agent)
  const b = await request(chat, undefined, headers)
  assert.equal(b.events.at(-1).role, 'operator')
  assert.ok(b.events.every((e) => e.role !== 'system'))
  await request(base + '/release', {}, agent)
  const proposal = await request(chat, { text: 'ऑनलाइन भुगतान' }, headers)
  assert.equal(proposal.state, 'Confirming')
  await request(chat, { text: 'हाँ, सही है' }, headers)
  const result = await request(base, undefined, agent)
  assert.equal(result.state, 'Resolved')
  assert.equal(result.payment, 'Prepaid')
  assert.ok(result.events.some((e) => e.title === 'Demo TMS acknowledged · payment-mode'))
  assert.equal((await request('/api/desk', undefined, agent)).rows.length, 25)
})
test('Invalid input, missing credentials and unknown conversations do not write', async (t) => {
  const transport = fixture()
  const { request, open, message } = await boot(t, transport)
  const id = (await open()).conversation_id
  assert.equal((await message(id, ' ')).status, 400)
  assert.equal((await message(id, 'x'.repeat(1501))).status, 400)
  assert.equal((await message('unknown', 'yes')).status, 404)
  assert.equal((await request('/api/eval/conversations', { awb: 'DLV-A1' })).status, 400)
  assert.equal((await request('/api/desk')).status, 401)
  assert.equal(transport.writes.length, 0)
})
test('TMS access failure cannot silently create a demo conversation', async (t) => {
  let calls = 0
  const { open, store } = await boot(t, {
    send: async () => {
      calls++
      return Response.json({ error: { code: 'UNAUTHORIZED' } }, { status: 401 })
    },
  })
  assert.equal((await open()).status, 401)
  assert.equal(calls, 1)
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM conversations').get().n, 0)
})
