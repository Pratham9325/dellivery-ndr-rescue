import { readFileSync, existsSync } from 'node:fs'
import { start, receive, tick, paths } from '../core/agent.mjs'
import { istDate } from '../core/fields.mjs'

const file = process.argv[2] || 'pilot/sample_conversations.jsonl'
if (!process.argv[2] && !existsSync(file)) await (await import('../scripts/pilot.mjs')).pilot()
const cases = readFileSync(file, 'utf8')
  .trim()
  .split(/\r?\n/)
  .map((l) => JSON.parse(l))
const at = Date.parse('2026-12-21T04:00:00Z') // Monday so both relative dates fall on service days
const groups = {},
  failures = []
for (const x of cases) {
  const c = start(
    {
      awb: 'example',
      brand: x.brand,
      language: x.language,
      reason_code: x.reason_code,
      city: x.city,
    },
    at,
  )
  const calls = [],
    pins = []
  const io = {
    write: async (path, payload) => calls.push({ path, payload }),
    pincode: async (pin) => {
      pins.push(pin)
      return { serviceable: /^[1-9]\d{5}$/.test(pin) }
    },
  }
  let reminders = 0,
    rejected = false,
    premature = false
  for (const [i, turn] of x.customer_turns.entries()) {
    await receive(c, turn, io, at + 1000 * (i + 1))
    if (c.expected === 'pin' && !c.pending) rejected = true
    if (i < x.customer_turns.length - 1 && calls.length) premature = true
  }
  for (const i of [1, 2, 3]) reminders += tick(c, at + i * 1800000).length
  // Labels enter only after the replay.
  const g = x.gold,
    got = c.outcome || c.lastIntent,
    p = calls[0]?.payload
  let ok = g.action === got && !premature && c.lang === x.language
  if (paths[g.action]) ok &&= calls.length === 1 && calls[0].path === paths[g.action]
  else ok &&= !calls.length
  if (g.action === 'reattempt') ok &&= p.date === istDate(at, g.day_offset) && p.slot === g.slot
  if (g.action === 'address_update')
    ok &&=
      p.line1 === g.line1 &&
      p.landmark === g.landmark &&
      p.city === x.city &&
      p.pincode === g.pincode &&
      pins.includes(g.pincode) &&
      (!g.must_reject_pincode || (rejected && !pins.includes(g.must_reject_pincode)))
  if (g.action === 'prepaid') ok &&= p.mode === 'prepaid'
  if (g.action === 'no_reply') ok &&= reminders === 1 && c.state === 'Needs ops'
  if (g.action === 'opt_out') ok &&= (await receive(c, 'hi', io, at + 10000000)).length === 0
  const summary = (groups[g.action] ??= { correct: 0, total: 0 })
  summary.total++
  if (ok) summary.correct++
  else
    failures.push({
      case: x.conversation_id,
      action: g.action,
      got,
      lang: c.lang,
      expectedLang: x.language,
      requested: c.expected,
      fieldErrors: p ? Object.keys(p).filter((k) => k in g && g[k] !== p[k]) : [],
    })
}
console.log(
  JSON.stringify(
    {
      correct: cases.length - failures.length,
      total: cases.length,
      accuracy: ((1 - failures.length / cases.length) * 100).toFixed(2) + '%',
      groups,
      failures,
    },
    null,
    2,
  ),
)
if (failures.length) process.exitCode = 1
