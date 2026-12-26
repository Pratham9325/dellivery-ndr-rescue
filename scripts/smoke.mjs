// Opt-in live test. Only create and reschedule a NEW sandbox NDR.
// Never include its key, the response body or customer data in console output.
import { existsSync } from 'node:fs'
import { origin, tms } from '../core/tms.mjs'
import { validDays } from '../core/fields.mjs'
if (existsSync('.env')) process.loadEnvFile('.env')
const base = 'http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/eval/conversations'
let stage = 'local health'
async function post(url, json, key) {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(key ? { Authorization: 'Bearer ' + key } : {}),
    },
    body: JSON.stringify(json),
    signal: AbortSignal.timeout(95000),
  })
  if (!res.ok) throw Error('HTTP ' + res.status)
  return res.json()
}
try {
  const health = await fetch(base.replace('/eval/conversations', '/health'))
  if (!(await health.json()).eval) throw Error('Set ENABLE_EVAL=true and restart the app.')
  stage = 'sandbox tenant creation'
  const supplied = process.env.SMOKE_TMS_KEY
  const tenant = supplied
    ? {}
    : await post(origin + '/sandbox/tenants', { name: 'NDR Rescue smoke test' })
  const key = supplied || tenant.api_key || tenant.key || tenant.tms_api_key || tenant.data?.api_key
  if (!key) throw Error('No key in tenant response')
  stage = 'fresh NDR creation'
  const fresh = await post(
    origin + '/sandbox/ndr',
    { reason_code: 'CUSTOMER_NOT_REACHABLE', language: 'en', customer_name: 'Example' },
    key,
  )
  const awb = fresh.awb || fresh.ndr?.awb || fresh.data?.awb || fresh.shipment?.awb
  if (!awb) throw Error('No AWB in sandbox response')
  stage = 'eval conversation start'
  const start = await post(base, { awb, tms_api_key: key })
  if (!start.conversation_id || !start.messages?.[0]?.text) throw Error('Missing opening')
  const path = base + '/' + start.conversation_id + '/messages'
  stage = 'proposed re-attempt'
  const day = validDays(Date.now())[1]
  const check = await post(path, { text: day + ' evening' })
  if (!check.messages[0]?.text.includes(day)) throw Error('Review date missing')
  stage = 'confirmation and TMS read-back'
  await post(path, { text: 'Yes, confirm' })
  const shipment = await tms(key).shipment(awb)
  const data = JSON.stringify(shipment)
  if (!data.includes(day) || !/evening/i.test(data))
    throw Error('Requested date and slot could not be verified')
  console.log('Verified a new evening booking through both local eval endpoints and TMS read-back.')
} catch (e) {
  const safe =
    /^(HTTP \d+|No key|No AWB|Review date|Requested date|Missing opening|Set ENABLE_EVAL)/.test(
      e.message,
    )
  console.error(
    stage + ' failed. ' + (safe ? e.message : 'Check local server and sandbox availability.'),
  )
  process.exitCode = 1
}
