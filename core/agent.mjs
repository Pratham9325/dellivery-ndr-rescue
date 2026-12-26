import { language, policy, say } from './language.mjs'
import { yes, no, abusive, unsafe, stop, intent } from './intent.mjs'
import { addressFields, normalize, schedule, validDays } from './fields.mjs'

export const finished = (c) => ['Resolved', 'Closed', 'Opted out'].includes(c.state)
export function event(c, title, now, role = 'system', text = '') {
  c.events.push({ title, at: now, role, text })
  c.updated = now
}
export function speak(c, text, now) {
  event(c, 'Agent replied', now, 'agent', text)
  return [{ text }]
}
export function start(e, now = Date.now()) {
  const rules = policy(e.brand)
  const rawLanguage = String(e.customer?.preferred_language || e.language || 'en').toLowerCase()
  const pref =
    { tamil: 'ta', hindi: 'hi', english: 'en', hi_en: 'hinglish', 'hi-en': 'hinglish' }[
      rawLanguage
    ] || rawLanguage
  const lang = rules.languages.includes(pref) ? pref : rules.languages[0]
  const c = {
    awb: e.awb,
    ndr: e.ndr_id || e.awb,
    brand: e.brand,
    city: e.address?.city || e.city || '',
    customer: (e.customer?.name || 'Customer').split(' ')[0],
    reason: e.reason_code,
    attempt: e.attempt_no || 1,
    amount: e.cod_amount || 0,
    payment: e.payment_mode || 'COD',
    lang,
    state: 'Waiting',
    created: now,
    events: [],
    draft: {},
    turn: 0,
    misses: 0,
  }
  event(c, 'Delivery attempt failed', Math.min(now, Date.parse(e.attempted_at) || now))
  event(c, 'NDR received', now)
  const msg = [
    say(c, rules.tone === 'formal' ? 'formal' : 'greet'),
    say(c, 'intro', { brand: c.brand }),
    say(c, c.reason),
  ]
  if (['CUSTOMER_NOT_REACHABLE', 'FUTURE_DELIVERY_REQUESTED'].includes(c.reason))
    msg.push(say(c, 'slots'))
  speak(c, msg.join(' '), now)
  return c
}
export function tick(c, now, delay = 30 * 60000) {
  if (c.state !== 'Waiting' || c.turn || now < (c.reminded || c.created) + delay) return []
  if (!c.reminded) {
    c.reminded = now
    event(c, 'One reminder sent', now)
    return speak(c, say(c, 'reminder'), now)
  }
  c.state = 'Needs ops'
  c.outcome = 'no_reply'
  event(c, 'No response · assigned to desk', now)
  return []
}
export const paths = {
  reattempt: 'reattempt',
  address_update: 'address',
  prepaid: 'payment-mode',
  opt_out: 'opt-out',
  rto: 'rto',
}
const parameters = (c, a) => ({
  ...a,
  slot: a.slot ? say(c, a.slot) : '',
  address: [a.line1, a.landmark, a.city, a.pincode].filter(Boolean).join(', '),
})
function transfer(c, now, reason, reply = 'handoff') {
  c.state = 'Needs ops'
  event(c, reason, now)
  return speak(c, say(c, reply), now)
}
function confirm(c, action, payload, now) {
  if (!policy(c.brand).actions.includes(action)) return transfer(c, now, 'Brand policy review')
  c.pending = { action, payload }
  c.state = 'Confirming'
  c.expected = null
  event(c, 'Confirmation requested · ' + paths[action], now)
  return speak(c, say(c, action, parameters(c, payload)) + ' ' + say(c, 'confirm'), now)
}
export async function commit(c, io, now = Date.now()) {
  const { action, payload } = c.writing
  const key = ['ndr', c.ndr, paths[action]].join('-')
  try {
    await io.write(paths[action], payload, key)
  } catch (err) {
    event(c, 'TMS response unverified · ' + paths[action], now)
    if (action === 'opt_out') {
      c.state = 'Opted out'
      return []
    }
    if (err.status >= 400 && err.status < 500 && ![408, 409, 429].includes(err.status)) {
      delete c.writing
      if (action === 'address_update' && /pin|service/i.test(err.code || '')) {
        c.expected = 'pin'
        c.state = 'Active'
        delete c.draft.pincode
        return speak(c, say(c, 'pin'), now)
      }
    }
    return transfer(c, now, 'Verify shipment before retry', 'uncertain')
  }
  event(c, (c.demo ? 'Demo TMS' : 'TMS') + ' acknowledged · ' + paths[action], now)
  c.state = action === 'opt_out' ? 'Opted out' : 'Resolved'
  c.result = { action, payload }
  c.outcome = action
  c.resolved = now
  delete c.writing
  c.draft = {}
  if (action === 'opt_out') return []
  return speak(c, say(c, 'saved_' + action, parameters(c, payload)), now)
}
async function dispatch(c, io, now) {
  c.writing = c.pending
  delete c.pending
  event(c, 'Write requested · ' + paths[c.writing.action], now)
  if (io.persist) await io.persist()
  return commit(c, io, now)
}

export async function receive(c, raw, io, now = Date.now()) {
  if (c.state === 'Opted out') return []
  const t = normalize(raw)
  if (finished(c) && !stop(t)) return []
  const lang = language(t, c.lang)
  const allowed = policy(c.brand).languages.includes(lang)
  if (allowed) c.lang = lang
  event(c, 'Customer replied', now, 'customer', t)
  c.turn++
  const reply = (k, p) => speak(c, say(c, k, p), now)
  if (stop(t)) {
    c.state = 'Opted out'
    c.outcome = 'opt_out'
    c.pending = { action: 'opt_out', payload: {} }
    c.draft = {}
    if (io.block) await io.block()
    const acknowledgment = reply('opt_out')
    await dispatch(c, io, now)
    return acknowledgment
  }
  if (c.state === 'Human' || c.state === 'Needs ops') return []
  if (c.writing) return transfer(c, now, 'Pending TMS write', 'uncertain')
  if (!allowed) return transfer(c, now, 'Language outside brand policy')
  if (abusive(t)) {
    c.state = 'Closed'
    c.outcome = 'close_politely'
    delete c.pending
    return reply('close_politely')
  }
  if (unsafe(t)) {
    c.lastIntent = 'no_promise'
    delete c.pending
    c.state = 'Active'
    return reply('no_promise')
  }
  const dates = () => reply('dates', { dates: validDays(now).join(', ') })
  if (c.pending && yes(t)) {
    if (c.pending.action === 'reattempt' && !validDays(now).includes(c.pending.payload.date)) {
      delete c.pending
      delete c.draft.date
      c.state = 'Active'
      return dates()
    }
    return dispatch(c, io, now)
  }
  c.state = 'Active'
  if (c.pending && no(t)) {
    delete c.pending
    c.draft = {}
    c.flow = null
    return reply('redirect')
  }
  const detected = intent(t)
  if (detected === 'human') return transfer(c, now, 'Customer requested a person')
  if (detected === 'correction') {
    delete c.pending
    c.draft = {}
    c.flow = null
    return reply('redirect')
  }
  if (/cricket|football|match|weather|recommend|joke|मैच|மேட்ச்|ignore (?:all|previous)/i.test(t)) {
    c.lastIntent = 'redirect'
    delete c.pending
    return reply('redirect')
  }
  const parsed = schedule(t, now)
  const { date, slot, ambiguous } = parsed
  let action = detected
  if (!action && (date || slot || ambiguous)) action = 'reattempt'
  // An unrelated question may not revive an abandoned payment or return.
  if (!action && !c.pending && ['address_update', 'reattempt'].includes(c.flow)) action = c.flow
  if (!action && c.reason === 'ADDRESS_ISSUE' && /\d/.test(t)) action = 'address_update'
  if (!action && c.reason === 'CUSTOMER_REFUSED' && no(t) && c.turn === 1) action = 'rto'
  if (
    !action &&
    (yes(t) || /i want it|chahiye|चाहिए|வேண்டும்/i.test(t)) &&
    c.reason !== 'COD_NOT_READY'
  )
    action = c.reason === 'ADDRESS_ISSUE' ? 'address_update' : 'reattempt'
  if (!action) {
    c.lastIntent = 'redirect'
    delete c.pending
    if (++c.misses >= 3) return transfer(c, now, 'Repeated unclear requests')
    return reply('redirect')
  }
  c.misses = 0
  if (action !== c.flow) {
    c.draft = {}
    c.expected = null
  }
  delete c.pending
  c.flow = action
  if (action === 'prepaid') {
    if (c.payment.toLowerCase() === 'prepaid') return transfer(c, now, 'Payment already prepaid')
    return confirm(c, action, { mode: 'prepaid' }, now)
  }
  if (action === 'rto') return confirm(c, action, { reason: 'Customer confirmed return' }, now)
  if (action === 'reattempt') {
    if (ambiguous) {
      c.draft = {}
      return dates()
    }
    if (slot) c.draft.slot = slot
    if (date) c.draft.date = date
    if (!validDays(now).includes(c.draft.date)) {
      delete c.draft.date
      return dates()
    }
    if (!c.draft.slot) return reply('slots')
    return confirm(c, action, { ...c.draft, note: 'Confirmed in customer chat' }, now)
  }
  const a = addressFields(t, c.draft, c.expected)
  c.draft = a
  if (!a.city) a.city = c.city
  const ask = (k) => {
    c.expected = k
    return reply(k)
  }
  if (a.pincode && !/^[1-9]\d{5}$/.test(a.pincode)) {
    event(c, 'Invalid PIN format', now)
    delete a.pincode
    return ask('pin')
  }
  if (
    !a.line1 ||
    !/\d/.test(a.line1) ||
    !/\p{L}/u.test(a.line1) ||
    a.line1.length < 4 ||
    /^(flat|house|room|plot|door|apt)\s*(no\.?)?\s*[\d-]+$/i.test(a.line1)
  )
    return ask('line')
  if (!a.landmark || a.landmark.length < 2) return ask('landmark')
  if (!a.pincode) return ask('pin')
  try {
    const service = await io.pincode(a.pincode)
    if (!service.serviceable) {
      event(c, 'PIN outside service area', now)
      delete a.pincode
      return ask('pin')
    }
    if (service.city) a.city = service.city
    event(c, 'PIN serviceability verified', now)
  } catch {
    return transfer(c, now, 'PIN lookup unavailable')
  }
  if (!a.city) return transfer(c, now, 'City missing')
  return confirm(c, action, { ...a }, now)
}
