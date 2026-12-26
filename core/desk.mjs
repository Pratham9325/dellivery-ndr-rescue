import { start, tick, commit, receive, event, finished } from './agent.mjs'
import { unsafe, abusive, stop } from './intent.mjs'
import { demo, simulated, reasons } from './demo.mjs'
import { reserve, tms } from './tms.mjs'
import { view } from './store.mjs'

export class DeskError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}
export function check(condition, status = 400, message = 'Invalid request') {
  if (!condition) throw new DeskError(status, message)
}
export const validKey = (k) => typeof k === 'string' && /^[\x21-\x7e]{4,500}$/.test(k)
export function payloadText(body) {
  const t = body.text
  check(
    typeof t === 'string' && t.trim().length && t.length <= 1500,
    400,
    'Enter a message up to 1,500 characters.',
  )
  return t.trim()
}
export class Desk {
  constructor(store, transport = {}) {
    this.store = store
    this.transport = transport
  }
  tenant(key) {
    check(validKey(key), 400, 'A valid sandbox key is required.')
    return this.store.hash('tms:' + key)
  }
  api(key, c) {
    const scope = this.tenant(key)
    return tms(key, {
      ...this.transport,
      limit: () => reserve(this.store.db, scope),
      onRetry: (status) => {
        if (c) event(c, 'Retry · ' + (status || 'connection interrupted'), Date.now())
      },
    })
  }
  io(c) {
    const api = c.demo ? null : this.api(c.key, c)
    const methods = c.demo
      ? simulated(c)
      : {
          pincode: (pin) => api.pincode(pin),
          write: (path, body, id) => api.write(c.awb, path, body, id),
        }
    return {
      ...methods,
      block: () => this.store.block(c.contact),
      persist: () => this.store.save(c),
    }
  }
  ingest(key, e) {
    check(e?.awb && e.reason_code, 502, 'Incomplete TMS event.')
    const scope = this.tenant(key)
    const contact = this.store.hash(scope + '|' + (e.customer?.phone || e.awb))
    const id = this.store.existing(scope, e.ndr_id || e.awb)
    return id ? this.store.get(id) : this.store.create(start(e), scope, key, contact)
  }
  async lookup(key, awb) {
    check(typeof awb === 'string' && /^[\w-]{2,80}$/.test(awb), 400, 'Enter a shipment AWB.')
    return this.ingest(key, await this.api(key).lookup(awb))
  }
  async sync(key, page) {
    check(Number.isInteger(page) && page > 0 && page <= 10000)
    const result = await this.api(key).page(page)
    for (const e of result.items) this.ingest(key, e)
    return { next: result.next, count: result.items.length }
  }
  async seed(scope) {
    return this.store.locked('seed-' + scope, async () => {
      if (this.store.db.prepare('SELECT 1 FROM conversations WHERE scope=? LIMIT 1').get(scope))
        return
      const now = Date.now()
      for (let i = 0; i < 24; i++) this.store.create(await demo(i, now), scope)
    })
  }
  async add(scope, body) {
    check(reasons.includes(body.reason) && ['en', 'ta', 'hi', 'hinglish'].includes(body.lang))
    return this.store.create(await demo(Math.floor(Math.random() * 12), Date.now(), body), scope)
  }
  suppress(c) {
    if (c.state === 'Opted out' || !this.store.blocked(c.contact)) return
    c.state = 'Opted out'
    delete c.pending
    delete c.writing
    event(c, 'Contact opted out on another shipment', Date.now())
    this.store.save(c)
  }
  async change(id, scope, action, body, mode = 'desk') {
    return this.store.locked(id, async (c) => {
      check(
        c && (mode === 'eval' ? !c.demo : mode === 'chat' ? c.chat === scope : c.scope === scope),
        404,
        'Conversation not found.',
      )
      this.suppress(c)
      let messages = []
      const now = Date.now()
      if (action === 'message') {
        const text = payloadText(body)
        if (c.events.length >= 800 && !stop(text))
          throw new DeskError(409, 'Conversation limit reached.')
        messages = await receive(c, text, this.io(c), now)
      } else if (action === 'retry' && c.writing) {
        messages = await commit(c, this.io(c), now)
      } else {
        check(
          !finished(c) && !c.writing,
          409,
          'Conversation is closed or waiting for TMS verification.',
        )
        if (action === 'takeover') {
          c.state = 'Human'
          delete c.pending
          if (c.flow !== 'address_update') {
            c.draft = {}
            c.flow = null
            c.expected = null
          }
          event(c, 'Desk took over', now)
        } else if (action === 'release' && ['Human', 'Needs ops'].includes(c.state)) {
          c.state = 'Active'
          delete c.outcome
          event(c, 'Automation resumed', now)
        } else if (action === 'operator' && c.state === 'Human') {
          const t = payloadText(body)
          check(
            !unsafe(t) &&
              !abusive(t) &&
              !/\b(?:free|waive|money back|cash back|otp|pin number)\b/i.test(t),
            422,
            'Financial offers, links, credentials and abuse are blocked.',
          )
          event(c, 'Operator replied', now, 'operator', t)
        } else throw new DeskError(409, 'Action unavailable.')
      }
      this.store.save(c)
      return { messages, conversation: view(c) }
    })
  }
  async jobs(now = Date.now()) {
    const rows = this.store.db
      .prepare('SELECT id FROM conversations WHERE due<=? ORDER BY due LIMIT 100')
      .all(now)
    for (const row of rows)
      await this.store.locked(row.id, async (c) => {
        this.suppress(c)
        if (c.writing) {
          c.retries = (c.retries || 0) + 1
          await commit(c, this.io(c), now)
        } else tick(c, now, this.store.delay)
        this.store.save(c)
      })
  }
}
