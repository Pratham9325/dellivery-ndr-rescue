import { readFileSync, existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import { Desk } from '../core/desk.mjs'
import { Store } from '../core/store.mjs'
import { pilot } from './pilot.mjs'

const filename = 'pilot/ndr_events.jsonl'
if (!existsSync(filename)) await pilot()
const events = readFileSync(filename, 'utf8').trim().split(/\r?\n/).map(line=>JSON.parse(line))
const store = new Store({dir:':memory:'})
const desk = new Desk(store)
const tenant = 'local-file-test'
for (let pass=1; pass<=2; pass++) {
  for (const event of events) desk.ingest(tenant,event)
}
const records = store.list(desk.tenant(tenant))
assert.equal(records.length,2000)
assert.ok(records.every(row=>row.sent===1))
const counts = {}
for (const row of records) counts[row.reason]=(counts[row.reason]||0)+1
console.log('Two passes, '+records.length+' unique conversations, one opener each.')
console.table(counts)
store.db.close()
