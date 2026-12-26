import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { Store, view } from './core/store.mjs'
import { Desk, DeskError, check } from './core/desk.mjs'
import { TmsError } from './core/tms.mjs'

const files = {
  '/': 'index.html',
  '/chat': 'index.html',
  '/style.css': 'style.css',
  '/app.js': 'app.js',
  '/icons.svg': 'icons.svg',
  '/box.svg': 'box.svg',
  '/logo.svg': 'logo.svg',
}
const types = { html: 'text/html', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml' }
async function readBody(req) {
  check(req.headers['content-type']?.includes('application/json'), 415, 'Send JSON.')
  let text = ''
  req.setEncoding('utf8')
  for await (const chunk of req) {
    text += chunk
    check(text.length < 12000, 413)
  }
  try {
    const data = JSON.parse(text)
    if (data && typeof data === 'object' && !Array.isArray(data)) return data
  } catch {}
  throw new DeskError(400, 'Invalid JSON.')
}
export function application({
  store = new Store(),
  enableEval = false,
  transport = {},
  cost = 0.25,
} = {}) {
  const desk = new Desk(store, transport)
  const server = createServer(async (req, res) => {
    const send = (status, data, type = 'application/json') => {
      res.writeHead(status, {
        'Content-Type': type + '; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy':
          "default-src 'self'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      })
      res.end(type === 'application/json' ? JSON.stringify(data) : data)
    }
    const ok = (data) => send(200, data)
    try {
      const path = new URL(req.url, 'http://local').pathname
      const get = req.method === 'GET',
        post = req.method === 'POST'
      if (get && Object.hasOwn(files, path)) {
        const f = files[path]
        return send(
          200,
          readFileSync(new URL('./public/' + f, import.meta.url)),
          types[f.split('.').pop()],
        )
      }
      if (get && path === '/api/health') return ok({ ok: true, eval: enableEval })
      const body = post ? await readBody(req) : {}
      const miss = () => send(404, { error: 'Not found' })
      if (path.startsWith('/api/eval/')) {
        if (!enableEval || !post) return miss()
        if (path === '/api/eval/conversations') {
          const c = await desk.lookup(body.tms_api_key, body.awb)
          desk.suppress(c)
          const messages =
            c.state === 'Opted out'
              ? []
              : c.events
                  .filter((e) => e.role === 'agent')
                  .slice(0, 1)
                  .map((e) => ({ text: e.text }))
          return ok({ conversation_id: c.id, messages })
        }
        const match = path.match(/^\/api\/eval\/conversations\/([\w-]+)\/messages$/)
        if (!match) return miss()
        const { messages } = await desk.change(match[1], null, 'message', body, 'eval')
        return ok({ messages })
      }
      const chat = path.match(/^\/api\/chat\/([\w-]+)$/)
      if (chat) {
        const cap = req.headers['x-chat-token']
        check(cap, 403)
        let c = store.get(chat[1])
        check(c && c.chat === cap, 404)
        desk.suppress(c)
        if (post) c = (await desk.change(c.id, cap, 'message', body, 'chat')).conversation
        return ok({
          id: c.id,
          brand: c.brand,
          lang: c.lang,
          state: c.state,
          events: c.events.filter((e) => e.role !== 'system'),
        })
      }
      if (!path.startsWith('/api/desk')) return miss()
      const key = req.headers['x-tms-key'],
        token = req.headers['x-demo-token']
      check(key || /^[\da-f-]{36}$/i.test(token || ''), 401, 'Choose a workspace.')
      const scope = key ? desk.tenant(key) : store.hash('demo:' + token)
      if (get && path === '/api/desk') {
        if (!key) await desk.seed(scope)
        return ok({ rows: store.list(scope), demo: !key, cost })
      }
      if (post && path === '/api/desk/import' && key) {
        if (body.awb) return ok({ id: (await desk.lookup(key, body.awb)).id })
        return ok(await desk.sync(key, body.page || 1))
      }
      if (post && path === '/api/desk/new' && !key)
        return ok({ id: (await desk.add(scope, body)).id })
      const item = path.match(
        /^\/api\/desk\/([\w-]+)(?:\/(message|takeover|release|operator|retry))?$/,
      )
      if (!item) return miss()
      const [, id, action] = item
      if (get && !action) {
        const c = store.get(id)
        check(c && c.scope === scope, 404)
        desk.suppress(c)
        return ok(view(c))
      }
      if (post && action) return ok((await desk.change(id, scope, action, body)).conversation)
      return miss()
    } catch (e) {
      if (e instanceof DeskError) return send(e.status, { error: e.message })
      if (e instanceof TmsError) {
        const message =
          {
            401: 'Sandbox key rejected.',
            403: 'Sandbox access denied.',
            404: 'No open NDR found for that AWB.',
            429: 'TMS rate limit reached. Try again shortly.',
          }[e.status] || 'TMS unavailable after retries. Try again later.'
        return send(e.status >= 400 ? e.status : 502, { error: message })
      }
      // No request bodies, authorization headers, stack traces or PII in logs.
      return send(500, { error: 'The desk could not process this request.' })
    }
  })
  return { desk, server }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (existsSync('.env')) process.loadEnvFile('.env')
  const env = process.env,
    port = Number(env.PORT || 3000),
    host = env.HOST || '127.0.0.1'
  const store = new Store({
    dir: env.DATA_DIR || './data',
    secret: env.DATA_KEY,
    delay: Math.max(0.05, Number(env.REMINDER_MINUTES) || 30) * 60000,
  })
  const { server, desk } = application({
    store,
    enableEval: env.ENABLE_EVAL === 'true',
    cost: Number(env.COST_PER_MESSAGE_INR || 0.25),
  })
  server.listen(port, host, () => {
    console.log('Rescue desk listening on http://' + host + ':' + port)
    if (env.OPEN_RESCUE_BROWSER === '1' && process.platform === 'win32') {
      const child = spawn('explorer.exe', ['http://127.0.0.1:' + port], {stdio:'ignore', detached:true})
      child.on('error', () => console.log('Open the above URL in your browser.'))
      child.unref()
    }
  })
  server.on('error', (err) => {
    console.error(
      err.code === 'EADDRINUSE'
        ? 'Port in use. Change PORT in .env.'
        : 'Could not start the server.',
    )
    process.exit(1)
  })
  function repeat(job, ms) {
    async function run() {
      try {
        await job()
      } catch {
        console.warn('Background job delayed. Will retry.')
      }
      setTimeout(run, ms).unref()
    }
    run()
  }
  repeat(() => desk.jobs(), Math.max(1000, Math.min(15000, store.delay / 3)))
  if (env.TMS_API_KEY)
    repeat(
      async () => {
        for await (const page of desk.api(env.TMS_API_KEY).pages()) {
          for (const row of page) desk.ingest(env.TMS_API_KEY, row)
        }
      },
      Math.max(1, Number(env.POLL_MINUTES) || 10) * 60000,
    )
  const shutdown = () =>
    server.close(() => {
      store.db.close()
      process.exit(0)
    })
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}
