export const origin = 'https://d2fx6o52qv8n2b.cloudfront.net/v1'
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export class TmsError extends Error {
  constructor(status = 503, code = 'UNAVAILABLE') {
    super('Transport service unavailable')
    this.status = status
    this.code = code
  }
}
// SQLite serializes each change to the sliding window, including requests from
// other clients. Losing the race returns no row and consumes no quota.
export async function reserve(db, scope, clock = Date.now, pause = sleep) {
  for (;;) {
    const now = clock()
    const row = await db
      .prepare(
        `INSERT INTO limits(scope,ticks) VALUES(?,json_array(?))
      ON CONFLICT(scope) DO UPDATE SET ticks=(
        SELECT json_insert(json_group_array(value),'$[#]',?) FROM json_each(limits.ticks) WHERE value>?
      ) WHERE (SELECT count(*) FROM json_each(limits.ticks) WHERE value>?)<30 RETURNING scope`,
      )
      .get(scope, now, now, now - 60000, now - 60000)
    if (row) return
    const first = await db
      .prepare('SELECT json_extract(ticks,?) AS oldest FROM limits WHERE scope=?')
      .get('$[0]', scope)
    await pause(Math.max(50, Number(first?.oldest || now) + 60050 - now))
  }
}
export function tms(
  key,
  { limit = async () => {}, pause = sleep, send = fetch, onRetry = () => {} } = {},
) {
  async function request(path, body, idempotency) {
    const headers = { Authorization: 'Bearer ' + key, Accept: 'application/json' }
    if (body) {
      if (!idempotency) throw new Error('Write requires a stable key')
      headers['Content-Type'] = 'application/json'
      headers['Idempotency-Key'] = idempotency
    }
    for (let n = 0; n < 5; n++) {
      await limit()
      let res,
        value,
        delay = 0
      try {
        res = await send(origin + path, {
          method: body ? 'POST' : 'GET',
          headers,
          body: body ? JSON.stringify(body) : undefined,
          redirect: 'error',
          signal: AbortSignal.timeout(8500),
        })
        if (res.status === 204) return {}
        const str = await res.text()
        try {
          value = str ? JSON.parse(str) : null
        } catch {}
        if (res.ok && (value || (!str && body))) return value || {}
        if (res.status === 429) {
          const h = res.headers.get('Retry-After')
          delay = Number.isFinite(Number(h))
            ? Number(h) * 1000
            : Math.max(0, Date.parse(h) - Date.now()) || 0
        } else if (!res.ok && res.status < 500 && res.status !== 408)
          throw new TmsError(res.status, value?.error?.code || 'REJECTED')
      } catch (err) {
        if (err instanceof TmsError) throw err
      }
      if (n === 4) throw new TmsError(res?.status === 429 ? 429 : 503)
      onRetry(res?.status || 0)
      await pause(Math.max(delay, 300 * 2 ** n + Math.floor(Math.random() * 160)))
    }
  }
  const page = async (num = 1, awb = '') => {
    const params = new URLSearchParams({ status: 'open', page: String(num), per_page: '50' })
    if (awb) params.set('awb', awb)
    const raw = await request('/ndr?' + params)
    const data = raw.data ?? raw
    const items = Array.isArray(data)
      ? data
      : (data.items ??
        data.events ??
        data.ndrs ??
        data.results ??
        data.records ??
        (data.awb ? [data] : []))
    return {
      items,
      next:
        raw.next_page ?? data.next_page ?? raw.pagination?.next_page ?? raw.meta?.next_page ?? null,
    }
  }
  return {
    page,
    async *pages() {
      let n = 1
      const seen = new Set()
      while (n && !seen.has(n)) {
        seen.add(n)
        const batch = await page(n)
        yield batch.items
        n = batch.next
      }
    },
    async lookup(awb) {
      const item = (await page(1, awb)).items.find((e) => e.awb === awb)
      if (!item) throw new TmsError(404, 'NDR_NOT_OPEN')
      return item
    },
    shipment: (awb) => request('/shipments/' + encodeURIComponent(awb)),
    async pincode(pin) {
      if (!/^[1-9]\d{5}$/.test(pin)) return { serviceable: false }
      try {
        const raw = await request('/pincodes/' + pin),
          data = raw.data ?? raw
        return {
          serviceable: [true, 1, 'true'].includes(
            data.serviceable ?? data.is_serviceable ?? data.deliverable,
          ),
          city: data.city,
        }
      } catch (err) {
        if ([400, 404, 422].includes(err.status)) return { serviceable: false }
        throw err
      }
    },
    write: (awb, path, payload, id) =>
      request('/shipments/' + encodeURIComponent(awb) + '/' + path, payload, id),
  }
}
