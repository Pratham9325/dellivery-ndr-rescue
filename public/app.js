const $ = (id) => document.getElementById(id)
const esc = (x) =>
  String(x ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const icon = (name, size = 18) =>
  `<svg width="${size}" height="${size}" class="icon" aria-hidden="true"><use href="/icons.svg#${name}"/></svg>`
document.querySelectorAll('[data-i]').forEach((el) => (el.outerHTML = icon(el.dataset.i)))
const reasons = {
  CUSTOMER_NOT_REACHABLE: 'Customer unreachable',
  ADDRESS_ISSUE: 'Address issue',
  COD_NOT_READY: 'Cash not ready',
  CUSTOMER_REFUSED: 'Customer refused',
  FUTURE_DELIVERY_REQUESTED: 'Delivery requested later',
}
const langs = { en: 'English', hi: 'Hindi', hinglish: 'Hinglish', ta: 'Tamil' }
const actions = {
  reattempt: 'Re-attempt scheduled',
  address_update: 'Address updated',
  prepaid: 'Switched to prepaid',
  rto: 'Return confirmed',
  opt_out: 'Opted out',
  no_reply: 'No response',
  close_politely: 'Chat closed',
}
const slots = { en: 'evening', hi: 'शाम', hinglish: 'shaam', ta: 'மாலை' }
const accept = { en: 'Yes, confirm', hi: 'हाँ, सही है', hinglish: 'Haan sahi hai', ta: 'ஆம், சரி' }
const done = (c) => ['Resolved', 'Opted out', 'Closed'].includes(c.state)
const rescued = (c) =>
  c.state === 'Resolved' && ['reattempt', 'prepaid', 'address_update'].includes(c.outcome)
const fmt = (n) => n.toLocaleString('en-IN')
const time = (at) =>
  new Date(at)
    .toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    })
    .toUpperCase()
const date = (at) =>
  new Date(at).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Kolkata',
  })
const ago = (at) => {
  const n = Math.floor((Date.now() - at) / 60000)
  return n < 1 ? 'Now' : n < 60 ? n + 'm' : n < 1440 ? Math.floor(n / 60) + 'h' : date(at)
}
const duration = (ms) =>
  ms < 60000
    ? Math.max(0, Math.round(ms / 1000)) + 's'
    : ms < 3600000
      ? Math.round(ms / 60000) + 'm'
      : (ms / 3600000).toFixed(1) + 'h'
const median = (arr) => {
  const sorted = [...arr].sort((a, b) => a - b),
    n = arr.length
  return n ? (sorted[Math.floor((n - 1) / 2)] + sorted[Math.floor(n / 2)]) / 2 : 0
}
const standalone = location.pathname === '/chat'
const [chatId, chatToken] = location.hash.slice(1).split('/')
let demoToken = localStorage.getItem('rescue-demo') || crypto.randomUUID()
localStorage.setItem('rescue-demo', demoToken)
let tmsKey = '',
  rows = [],
  current,
  target,
  state = 'All',
  reason = '',
  lang = '',
  role = 'customer',
  cost = 0.25
let busy = false,
  sequence = 0,
  toastTimer,
  shown = 80,
  nextPage = 1
function toast(message) {
  $('toast').textContent = message
  $('toast').hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => ($('toast').hidden = true), 4000)
}
async function api(path = '', body, header) {
  const headers =
    header ||
    (standalone
      ? { 'x-chat-token': chatToken }
      : tmsKey
        ? { 'x-tms-key': tmsKey }
        : { 'x-demo-token': demoToken })
  const response = await fetch(standalone ? '/api/chat/' + chatId : '/api/desk' + path, {
    method: body ? 'POST' : 'GET',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'Could not load the desk.')
  return result
}
const initials = (name) =>
  String(name)
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
function avatar(c) {
  const n = (c.customer.charCodeAt(0) + c.customer.length) % 6
  return `<span class="avatar a${n}">${esc(initials(c.customer))}</span>`
}
function badge(c) {
  const name =
    {
      Waiting: 'Waiting',
      Active: 'In progress',
      Confirming: 'Confirming',
      Human: 'Human',
      'Needs ops': 'Needs ops',
    }[c.state] || c.state
  return `<span class="badge ${esc(c.state.split(' ')[0])}">${esc(name)}</span>`
}
function visible() {
  const needle = $('search').value.toLowerCase().trim()
  return rows.filter(
    (c) =>
      (!reason || reason === c.reason) &&
      (!lang || lang === c.lang) &&
      (state === 'All' || (state === 'Open' ? !done(c) : state === c.state)) &&
      [c.customer, c.awb, c.city, c.brand].join(' ').toLowerCase().includes(needle),
  )
}
function list() {
  const data = visible()
  $('count').textContent = data.length
  $('filters').classList.toggle('filtering', !!reason || !!lang)
  for (const btn of $('segments').children)
    btn.classList.toggle('selected', btn.dataset.state === state)
  $('rows').innerHTML =
    data
      .slice(0, shown)
      .map(
        (c) => `
    <button class="case ${c.id === target ? 'current' : ''}" data-id="${c.id}" aria-pressed="${c.id === target}">
      ${avatar(c)}<span class="case-info">
      <span class="row"><b>${esc(c.customer)}</b><small>${ago(c.updated)}</small></span>
      <span class="issue">${esc(reasons[c.reason] || c.reason)}</span>
      <span class="row">${badge(c)}<span class="brand">${esc(c.brand)}</span></span>
      </span></button>`,
      )
      .join('') +
      (data.length > shown ? '<button class="load" id="load">Show more</button>' : '') ||
    '<p class="empty">No matching conversations.</p>'
}
function chart(series, index) {
  if (series.length < 2) return ''
  const max = Math.max(...series),
    min = Math.min(...series)
  const pts = series.map((n, i) => [
    Math.round((i * 108) / (series.length - 1)),
    Math.round(33 - (29 * (n - min)) / (max - min || 1)),
  ])
  const line = pts.map((p, i) => (i ? 'L' + p.join(',') : 'M' + p.join(','))).join(' ')
  return `<svg viewBox="0 0 110 40" class="spark" aria-hidden="true">
    <defs><linearGradient id="fill${index}" x1="0" x2="0" y1="0" y2="1"><stop stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
    <path d="${line} L108 40H0Z" fill="url(#fill${index})"/><path d="${line}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/></svg>`
}
function stats() {
  const resolved = rows.filter((c) => c.state === 'Resolved'),
    saves = rows.filter(rescued)
  const percent = (n) => (rows.length ? Math.round((n / rows.length) * 100) + '%' : '—')
  const med = median(resolved.map((c) => c.resolved - c.created))
  const ordered = [...rows].sort((a, b) => a.created - b.created)
  const series = [[], [], [], []]
  const step = Math.ceil(ordered.length / 18) || 1
  for (let i = 0; i < ordered.length; i += step) {
    const part = ordered.slice(i, i + step),
      closed = part.filter((c) => c.state === 'Resolved')
    series[0].push(part.reduce((n, c) => n + c.sent, 0))
    series[1].push(closed.length)
    series[2].push(part.filter(rescued).length / part.length)
    series[3].push(median(closed.map((c) => c.resolved - c.created)))
  }
  const contacted = rows.filter((c) => c.sent > 0).length
  const cards = [
    ['messages-square', 'Contacted', fmt(contacted), 'Outbound messages per cohort'],
    ['circle-check-big', 'Resolved', fmt(resolved.length), 'Confirmed outcomes per cohort'],
    ['package-check', 'Rescued', percent(saves.length), 'Recovery rate per cohort'],
    [
      'clock-3',
      'Median resolution',
      resolved.length ? duration(med) : '—',
      'Median time per cohort',
    ],
  ]
  $('stats').innerHTML = cards
    .map(
      ([sym, label, value, desc], i) =>
        `<div class="stat s${i}" title="${desc}, oldest to newest"><span class="stat-icon">${icon(sym, 21)}</span><div><div class="muted">${label}</div><strong>${value}</strong></div>${chart(series[i], i)}</div>`,
    )
    .join('')
  const money = rows.reduce((n, c) => n + c.sent * cost, 0)
  const bars = (key) =>
    Object.entries(key === 'lang' ? langs : reasons)
      .map(([id, name]) => {
        const set = rows.filter((c) => c[key] === id),
          count = set.filter(rescued).length
        return `<div class="breakdown"><div class="row">${name}<span>${count} / ${set.length}</span></div><progress max="${set.length || 1}" value="${count}"></progress></div>`
      })
      .join('')
  $('analytics').innerHTML =
    `<article><h2>Rescues by failure reason</h2>${bars('reason')}</article><article><h2>Rescues by language</h2>${bars('lang')}</article><article>
    <h2>Cost per rescue</h2><h1>${saves.length ? '₹' + (money / saves.length).toFixed(2) : '—'}</h1>
    <p>₹${money.toFixed(2)} estimated spend at ₹${cost.toFixed(2)} per outbound message. Excludes labour and hosting.</p>
    <p>${saves.length} recovery actions across ${rows.length} cases. A recovery is a confirmed slot, address or payment change. Actual delivery is still unverified.</p>
    <p>${rows.filter((c) => c.turn > 0).length} customers replied. ${resolved.filter((c) => c.outcome === 'rto').length} confirmed a return.</p></article>`
}
function detail(c) {
  const fields = [
    ['Brand', c.brand],
    ['Destination', c.city],
    ['Payment', c.payment + ' · ₹' + fmt(c.amount)],
    ['Attempt', '#' + c.attempt],
    ['Language', langs[c.lang]],
  ]
  const log = [...c.events]
  $('detail').innerHTML = `<div class="details">
    <div class="row"><h2>Shipment details</h2><button id="close-detail" class="icon-btn" aria-label="Close details">${icon('x')}</button></div>
    <div class="parcel"><img src="/box.svg" width="61" alt=""><div><span class="muted">AWB number</span><div class="row"><b>${esc(c.awb)}</b><button id="copy" class="icon-btn" title="Copy AWB">${icon('copy', 15)}</button></div></div></div>
    <div class="reason">${icon('circle-alert', 16)}${esc(reasons[c.reason] || c.reason)}</div>
    <dl>${fields.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    <button class="full" id="chatlink">${icon('external-link', 16)} Open customer chat</button></div>
    <div class="timeline"><h2>Activity timeline</h2><ol>${log
      .reverse()
      .map(
        (e, i) =>
          `<li><span>${esc(e.title)}</span><small>${date(e.at)} · ${time(e.at)}</small></li>`,
      )
      .join('')}</ol></div>`
  $('chatlink').onclick = () =>
    window.open('/chat#' + c.id + '/' + c.chat, '_blank', 'noopener,noreferrer')
  $('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(c.awb)
      toast('AWB copied')
    } catch {
      toast(c.awb)
    }
  }
  $('close-detail').onclick = () => $('desk').classList.remove('show-detail')
}
function choices(c) {
  if (standalone || done(c) || c.state === 'Human' || c.state === 'Needs ops') return []
  if (c.pending)
    return [accept[c.lang], { en: 'No', hi: 'नहीं', ta: 'இல்லை', hinglish: 'Nahi' }[c.lang]]
  if (c.expected === 'pin') return c.demo ? ['110016', '400021'] : []
  const next = new Date(Date.now() + 19800000 + 86400000)
  if (!next.getUTCDay()) next.setUTCDate(next.getUTCDate() + 1)
  const day = next.toISOString().slice(0, 10) + ' ' + slots[c.lang]
  if (c.reason === 'ADDRESS_ISSUE')
    return !c.demo ? [] : ['Flat 42, Park Road, near SBI ATM, 560038']
  if (c.reason === 'COD_NOT_READY')
    return [
      {
        en: 'Pay online',
        hi: 'ऑनलाइन भुगतान',
        ta: 'ஆன்லைனில் செலுத்தலாமா?',
        hinglish: 'UPI link bhejo',
      }[c.lang],
      day,
    ]
  if (c.reason === 'CUSTOMER_REFUSED')
    return [
      { en: 'Return it', hi: 'वापस भेजें', ta: 'திருப்பி அனுப்புங்கள்', hinglish: 'Wapas bhejo' }[
        c.lang
      ],
      day,
    ]
  return [
    day,
    {
      en: 'Pay online',
      hi: 'ऑनलाइन भुगतान',
      ta: 'ஆன்லைனில் செலுத்தலாமா?',
      hinglish: 'UPI link bhejo',
    }[c.lang],
    { en: 'Return it', hi: 'वापस भेजें', ta: 'திருப்பி அனுப்புங்கள்', hinglish: 'Wapas bhejo' }[
      c.lang
    ],
  ]
}
function show(c) {
  if (!c) {
    $('who').innerHTML = '<h2>No conversation selected</h2>'
    $('messages').innerHTML = '<p class="empty">Choose a shipment from the inbox.</p>'
    $('detail').innerHTML = $('suggest').innerHTML = ''
    $('composer').hidden = true
    return
  }
  const human = c.state === 'Human',
    closed = done(c)
  if (!human) role = 'customer'
  const agent = human
    ? 'Human takeover'
    : closed
      ? c.state
      : c.state === 'Needs ops'
        ? 'Needs ops'
        : 'AI agent'
  const name = standalone ? c.brand + ' delivery' : c.customer
  $('who').innerHTML =
    `${standalone ? '' : `<button id="back" class="icon-btn" aria-label="Back to inbox">${icon('arrow-left')}</button>`}
    ${standalone ? '<img width="35" src="/logo.svg" alt="">' : avatar(c)}<div class="person"><h2>${esc(name)}</h2>
    <span>${icon(human ? 'headset' : 'bot', 15)}${esc(agent)}<em>·</em>${esc(langs[c.lang])}</span></div><div class="spacer"></div>
    ${!standalone && !closed ? `<button id="take">${icon(c.retry ? 'refresh-cw' : human ? 'bot' : 'headset', 16)}${c.retry ? 'Retry write' : human ? 'Resume AI' : 'Take over'}</button>` : ''}
    ${standalone ? '' : `<button id="info" title="Shipment details" class="icon-btn">${icon('package')}</button>`}`
  let prev = ''
  $('messages').innerHTML = c.events
    .filter((e) => e.role !== 'system')
    .map((e) => {
      const next = date(e.at) === date(Date.now()) ? 'Today' : date(e.at)
      const day = next !== prev ? `<div class="day">${next}</div>` : ''
      prev = next
      const right = e.role === 'customer'
      return (
        day +
        `<div class="message ${right ? 'right' : 'left'}">
      ${right ? '' : `<span class="bot">${icon(e.role === 'operator' ? 'headset' : 'bot', 16)}</span>`}
      <div class="bubble"><span>${esc(e.text)}</span><small>${time(e.at)}${right ? icon('check-check', 16) : ''}</small></div></div>`
      )
    })
    .join('')
  if (!standalone) {
    detail(c)
    $('back').onclick = () => $('desk').classList.remove('open', 'show-detail')
    $('info').onclick = () => $('desk').classList.toggle('show-detail')
    if ($('take'))
      $('take').onclick = () => {
        role = human ? 'customer' : 'operator'
        act(c.retry ? 'retry' : human ? 'release' : 'takeover')
      }
  }
  $('suggest').innerHTML =
    !standalone && c.outcome && actions[c.outcome] && c.state !== 'Human'
      ? `<span class="receipt">${icon('circle-check-big', 16)} ${actions[c.outcome]}</span>`
      : choices(c)
          .map((s) => `<button data-reply="${esc(s)}">${esc(s)}</button>`)
          .join('')
  $('composer').hidden = closed
  $('switch-role').hidden = standalone
  $('switch-role').disabled = !human
  $('switch-role').innerHTML =
    icon(role === 'operator' ? 'headset' : 'user-round', 16) +
    ' ' +
    (role === 'operator' ? 'Operator' : 'Customer') +
    (human ? icon('chevron-down', 14) : '')
  $('text').placeholder = human && role === 'operator' ? 'Reply as operator…' : 'Type a message…'
  $('messages').scrollTop = $('messages').scrollHeight
}
async function refresh(force = false) {
  const seq = ++sequence
  try {
    let next
    if (standalone) next = await api()
    else {
      const data = await api()
      if (seq !== sequence) return
      const changed = JSON.stringify(data.rows) !== JSON.stringify(rows)
      rows = data.rows
      cost = data.cost
      if (changed || force) {
        stats()
        list()
      }
      const options = visible()
      if (!options.some((c) => c.id === target)) target = options[0]?.id
      const found = rows.find((c) => c.id === target)
      if (
        !force &&
        current &&
        found &&
        current.id === target &&
        found.updated === current.updated &&
        found.state === current.state
      )
        return
      list()
      next = target ? await api('/' + target) : null
    }
    if (seq !== sequence || (!force && JSON.stringify(current) === JSON.stringify(next))) return
    if (current?.id !== next?.id) {
      $('text').value = ''
      role = !standalone && next?.state === 'Human' ? 'operator' : 'customer'
      $('detail').scrollTop = 0
    }
    current = next
    show(current)
  } catch (e) {
    toast(e.message)
  }
}
async function act(action, text) {
  if (busy || !current || (!standalone && target !== current.id)) return
  busy = true
  sequence++
  $('send').disabled = true
  const id = current.id
  const originalText = $('text').value
  try {
    const update = await api('/' + id + '/' + action, text ? { text } : {})
    if (current?.id === id) {
      current = update
      if (text && $('text').value === originalText && originalText.trim() === text)
        $('text').value = ''
      show(current)
    }
    if (!standalone) await refresh()
  } catch (e) {
    toast(e.message)
  } finally {
    busy = false
    $('send').disabled = false
    $('text').focus()
  }
}
function dialog(title, body, button, callback) {
  $('panel').innerHTML =
    `<form id="dialog-form"><div class="row"><h2>${title}</h2><div class="spacer"></div><button type="button" class="icon-btn" id="close" aria-label="Close">${icon('x')}</button></div>
  ${body}<p id="error" role="alert"></p><button class="primary full" id="continue">${button}</button></form>`
  $('close').onclick = () => $('modal').close()
  $('dialog-form').onsubmit = async (e) => {
    e.preventDefault()
    $('continue').disabled = true
    try {
      await callback(new FormData(e.target))
      $('modal').close()
    } catch (err) {
      $('error').textContent = err.message
    } finally {
      $('continue').disabled = false
    }
  }
  $('modal').showModal()
}
function field(label, key, values, value = '', all = false) {
  return `<label>${label}<select name="${key}">${all ? '<option value="">All</option>' : ''}${Object.entries(
    values,
  )
    .map(([k, v]) => `<option value="${k}" ${value === k ? 'selected' : ''}>${v}</option>`)
    .join('')}</select></label>`
}
function reset() {
  target = undefined
  current = undefined
  rows = []
  state = 'All'
  lang = reason = $('search').value = ''
  shown = 80
  $('space-label').textContent = tmsKey ? 'TMS sandbox' : 'Demo workspace'
  $('new').innerHTML = icon('plus') + (tmsKey ? ' Import NDR' : ' New case')
  list()
  show(null)
  stats()
  $('desk').classList.remove('show-detail')
}
function connect() {
  dialog(
    'Connect a sandbox',
    `<p>Import one shipment by AWB or leave it blank to load a page of up to 50 open NDRs. Confirmed actions change this sandbox.</p>
    ${tmsKey ? '' : '<label>Sandbox API key<input name="key" type="password" required autocomplete="off" placeholder="Your own tenant key"></label>'}
    <label>AWB (optional)<input name="awb" placeholder="Shipment number"></label>
    <p>${tmsKey ? 'Next page ' + (nextPage || 1) + '. ' : 'Only use test data. '}The browser forgets the key on reload. The server keeps an encrypted copy for retries.</p>
    ${tmsKey ? '<button type="button" class="full" id="disconnect">Return to demo workspace</button>' : ''}`,
    'Import shipments',
    async (form) => {
      const key = tmsKey || form.get('key').trim()
      const data = await api(
        '/import',
        { awb: form.get('awb').trim(), page: nextPage || 1 },
        { 'x-tms-key': key },
      )
      tmsKey = key
      reset()
      if (data.id) target = data.id
      else nextPage = data.next || 1
      await refresh(true)
      toast(data.id ? 'Shipment ready' : data.count + ' open shipments checked.')
    },
  )
  if ($('disconnect'))
    $('disconnect').onclick = () => {
      tmsKey = ''
      nextPage = 1
      reset()
      $('modal').close()
      refresh(true)
    }
}
function tab(name) {
  $('desk').hidden = name !== 'inbox'
  $('analytics').hidden = name !== 'metrics'
  document.querySelector('h1').textContent =
    name === 'inbox' ? 'Delivery rescue' : 'Rescue analytics'
  for (const id of ['inbox', 'metrics']) $(id).classList.toggle('active', id === name)
  if (name === 'inbox') $('messages').scrollTop = $('messages').scrollHeight
}
$('inbox').onclick = () => tab('inbox')
$('metrics').onclick = () => tab('metrics')
$('help').onclick = () =>
  dialog(
    'Using Rescue Desk',
    `<p>Choose a case and send a reply as the customer. A confirmation writes the outcome. Demo cases use a local simulator.</p><p>Choose Take over to pause automation. Click the sender name to alternate between operator and customer. Open customer chat for a separate conversation tab.</p><p>Choose the workspace menu to connect the TMS sandbox. Times use IST. STOP ends contact.</p>`,
    'Got it',
    () => {},
  )
$('workspace').onclick = connect
$('new').onclick = () => {
  if (tmsKey) return connect()
  dialog(
    'New demo case',
    field('Failure reason', 'reason', reasons) + field('Customer language', 'lang', langs),
    'Start conversation',
    async (form) => {
      const { id } = await api('/new', Object.fromEntries(form))
      reset()
      target = id
      tab('inbox')
      $('desk').classList.add('open')
      await refresh(true)
      $('rows').scrollTop = 0
    },
  )
}
$('refresh').onclick = async () => {
  await refresh(true)
}
$('filters').onclick = () =>
  dialog(
    'Filter conversations',
    field('Failure reason', 'reason', reasons, reason, true) +
      field('Language', 'lang', langs, lang, true),
    'Apply filters',
    async (form) => {
      reason = form.get('reason')
      lang = form.get('lang')
      await refresh(true)
    },
  )
$('search').oninput = () => {
  shown = 80
  list()
  refresh()
}
$('segments').onclick = (e) => {
  if (e.target.dataset.state) {
    state = e.target.dataset.state
    shown = 80
    list()
    refresh()
  }
}
$('rows').onclick = (e) => {
  if (e.target.id === 'load') {
    shown += 80
    return list()
  }
  const btn = e.target.closest('[data-id]')
  if (!btn || busy) return
  target = btn.dataset.id
  $('desk').classList.add('open')
  $('desk').classList.remove('show-detail')
  list()
  refresh(true)
}
$('switch-role').onclick = () => {
  role = role === 'operator' ? 'customer' : 'operator'
  $('text').value = ''
  show(current)
}
$('composer').onsubmit = (e) => {
  e.preventDefault()
  const t = $('text').value.trim()
  if (t) act(role === 'operator' ? 'operator' : 'message', t)
}
$('suggest').onclick = (e) => {
  const t = e.target.dataset.reply
  if (t) act('message', t)
}
if (standalone) {
  document.body.classList.add('standalone')
  document.title = 'Delivery chat'
}
await refresh(true)
setInterval(() => {
  if (!busy && !document.hidden) refresh()
}, 4000)
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !busy) refresh()
})
