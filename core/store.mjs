import { DatabaseSync } from 'node:sqlite'
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { createCipheriv, createDecipheriv, createHmac, randomBytes, randomUUID } from 'node:crypto'

export const summary = (c) => ({
  id: c.id,
  awb: c.awb,
  brand: c.brand,
  customer: c.customer,
  city: c.city,
  reason: c.reason,
  state: c.state,
  lang: c.lang,
  updated: c.updated,
  created: c.created,
  resolved: c.resolved,
  outcome: c.outcome,
  turn: c.turn,
  sent: c.events.filter((x) => ['agent', 'operator'].includes(x.role)).length,
})
export function view(c) {
  return {
    ...summary(c),
    events: c.events,
    attempt: c.attempt,
    amount: c.amount,
    payment: c.result?.action === 'prepaid' ? 'Prepaid' : c.payment,
    pending: c.pending?.action,
    expected: c.expected,
    retry: !!c.writing,
    chat: c.chat,
    demo: !!c.demo,
    reminded: c.reminded,
  }
}

export class Store {
  constructor({ dir = './data', secret, delay = 1800000 } = {}) {
    this.delay = delay
    if (dir !== ':memory:') {
      mkdirSync(dir, { recursive: true, mode: 0o700 })
      if (!secret) {
        const file = join(dir, 'local.key')
        if (!existsSync(file))
          writeFileSync(file, randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' })
        secret = readFileSync(file, 'utf8').trim()
      }
    } else secret ||= randomBytes(32).toString('hex')
    if (!/^[a-fA-F0-9]{64}$/.test(secret))
      throw new Error('DATA_KEY must contain 64 hex characters')
    this.key = Buffer.from(secret, 'hex')
    this.db = new DatabaseSync(dir === ':memory:' ? dir : join(dir, 'desk.sqlite'))
    this.db.exec(readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'))
    this.locks = new Map()
    const first = this.db.prepare('SELECT id,record FROM conversations LIMIT 1').get()
    if (first) this.open(first.id, first.record)
  }
  hash(input) {
    return createHmac('sha256', this.key).update(input).digest('hex')
  }
  seal(id, value) {
    const nonce = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', this.key, nonce)
    cipher.setAAD(Buffer.from(id))
    const body = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()])
    return Buffer.concat([nonce, cipher.getAuthTag(), body]).toString('base64')
  }
  open(id, encoded) {
    const blob = Buffer.from(encoded, 'base64')
    const read = createDecipheriv('aes-256-gcm', this.key, blob.subarray(0, 12))
    read.setAAD(Buffer.from(id))
    read.setAuthTag(blob.subarray(12, 28))
    return JSON.parse(Buffer.concat([read.update(blob.subarray(28)), read.final()]).toString())
  }
  list(scope) {
    return this.db
      .prepare('SELECT id,summary FROM conversations WHERE scope=? ORDER BY updated DESC')
      .all(scope)
      .map((r) => this.open(r.id, r.summary))
  }
  get(id) {
    const row = this.db.prepare('SELECT record FROM conversations WHERE id=?').get(id)
    return row ? this.open(id, row.record) : null
  }
  existing(scope, ndr) {
    return this.db.prepare('SELECT id FROM conversations WHERE scope=? AND ndr=?').get(scope, ndr)
      ?.id
  }
  blocked(contact) {
    return !!contact && !!this.db.prepare('SELECT 1 FROM suppressed WHERE contact=?').get(contact)
  }
  block(contact) {
    if (contact) this.db.prepare('INSERT OR IGNORE INTO suppressed VALUES(?)').run(contact)
  }
  create(c, scope, key, contact) {
    const existing = this.existing(scope, c.ndr)
    if (existing) return this.get(existing)
    Object.assign(c, { scope, id: randomUUID(), chat: randomUUID(), key, contact })
    if (this.blocked(contact)) {
      c.state = 'Opted out'
      c.outcome = 'opt_out'
      c.events = c.events.filter((e) => e.role === 'system')
    }
    this.save(c)
    return c
  }
  save(c) {
    let due = null
    if (c.state === 'Waiting' && !c.turn) due = (c.reminded || c.created) + this.delay
    if (c.writing && (c.retries || 0) < 5)
      due = Date.now() + Math.min(600000, 60000 * 2 ** (c.retries || 0))
    this.db
      .prepare(
        `INSERT INTO conversations(id,scope,ndr,contact,updated,due,summary,record)
      VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
      updated=excluded.updated,due=excluded.due,summary=excluded.summary,record=excluded.record`,
      )
      .run(
        c.id,
        c.scope,
        c.ndr,
        c.contact || null,
        c.updated,
        due,
        this.seal(c.id, summary(c)),
        this.seal(c.id, c),
      )
  }
  // Exactly one application process owns this SQLite database.
  async locked(id, fn) {
    const previous = this.locks.get(id) || Promise.resolve()
    const task = previous.catch(() => {}).then(() => fn(this.get(id)))
    this.locks.set(id, task)
    try {
      return await task
    } finally {
      if (this.locks.get(id) === task) this.locks.delete(id)
    }
  }
}
