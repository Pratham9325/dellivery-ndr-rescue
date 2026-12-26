const dayMs = 86400000
export const istDate = (now, offset = 0) =>
  new Date(now + 19800000 + dayMs * offset).toISOString().slice(0, 10)
const weekDay = (date) => new Date(date + 'T00:00:00Z').getUTCDay()
export const validDays = (now) =>
  [0, 1, 2, 3].map((d) => istDate(now, d)).filter((d) => weekDay(d) !== 0)
export function normalize(t) {
  return t
    .trim()
    .normalize('NFC')
    .replace(/[०-९௦-௯]/g, (x) => String(x.charCodeAt(0) - (x < '௦' ? 2406 : 3046)))
}
export function schedule(text, now) {
  // Only drop an explicitly rejected day when the customer gives a replacement.
  const t = text
    .toLowerCase()
    .replace(/\bnot tomorrow[, ]+(?:but )?(?=day after tomorrow)/, '')
    .replace(/कल नहीं[, ]+(?=परसो)/, '')
    .replace(/நாளை வேண்டாம்[, ]+(?=மறுநாள்)/, '')
  const mentions = t.match(
    /\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|aaj|kal|parso+n?)\b|20\d\d-\d\d-\d\d|आज|कल|परसों|நாளை மறுநாள்|மறுநாள்|நாளை|இன்று/g,
  )
  if (mentions?.length > 1 && /\bor\b|\bya\b|या |அல்லது|\/|,/.test(t)) return { ambiguous: true }
  const d = t.match(/\b(20\d\d-\d\d-\d\d)\b/)
  const local = t.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](20\d\d))?\b/)
  const month = t.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/,
  )
  let date
  if (d) date = d[1]
  else if (local)
    date = [
      local[3] || istDate(now).slice(0, 4),
      local[2].padStart(2, '0'),
      local[1].padStart(2, '0'),
    ].join('-')
  else if (month) {
    const m = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(month[2]) + 1
    date =
      validDays(now).find((x) =>
        x.endsWith(String(m).padStart(2, '0') + '-' + month[1].padStart(2, '0')),
      ) || 'invalid'
  } else if (/day after (?:tom|tmr)|\bparso+n?\b|परसों|परसो|மறுநாள்|marunaal/.test(t))
    date = istDate(now, 2)
  else if (/\b(tom+or+ow|tom+or+o|tmrw?|tmw|k[a]?l|naalai|naalaiku)\b|कल|நாளை/.test(t))
    date = istDate(now, 1)
  else if (/\b(today|aaj|aj|indru)\b|आज|இன்று/.test(t)) date = istDate(now)
  else if (/\b(?:after|in) \d+ days?/.test(t)) {
    const days = Number(t.match(/(?:after|in) (\d+) days?/)[1])
    date = days > 3 ? 'invalid' : istDate(now, days)
  } else {
    const n = [
      /sunday|रविवार|ஞாயிறு/,
      /monday|सोमवार|திங்கள்/,
      /tuesday|मंगलवार|செவ்வாய்/,
      /wednesday|बुधवार|புதன்/,
      /thursday|गुरुवार|வியாழ/,
      /friday|शुक्रवार|வெள்ளி/,
      /saturday|शनिवार|சனி/,
    ].findIndex((r) => r.test(t))
    if (n >= 0) date = istDate(now, (n - weekDay(istDate(now)) + 7) % 7)
  }
  const options = [
    [/morning|^am$|suba+h?|savera|सुबह|सवेरे|காலை|kaalai/, 'morning'],
    [/afternoon|noon|dopa?h[ae]r|dupa?h[ae]r|दोपहर|மதிய|mathiyam/, 'afternoon'],
    [/evening|sha+a?m|sham|शाम|மாலை|maalai/, 'evening'],
  ]
  const slots = options.filter(([re]) => re.test(t))
  let slot = slots.length === 1 ? slots[0][1] : undefined
  const hour = t.match(/\b(1[0-2]|0?[1-9])(?::[0-5]\d)?\s*([ap])\.?m\b/)
  // Don't treat "I am" as a morning slot. A typed clock time is a proposal only.
  if (hour && hour[2] === 'a' && Number(hour[1]) === 12) return { ambiguous: true }
  if (hour && !slot)
    slot = hour[2] === 'a' ? 'morning' : Number(hour[1]) % 12 < 5 ? 'afternoon' : 'evening'
  if (
    slots.length > 1 ||
    /\b(?:not|except|no)\s+(?:this |in the )?(morning|afternoon|evening|tomorrow|today)|\b(?:kal|aaj) nahi|कल नहीं|आज नहीं|நாளை வேண்டாம்/.test(
      t,
    )
  )
    return { ambiguous: true }
  return { date, slot }
}

const clean = (s) => s.replace(/^[\s:;,.।-]+|[\s:;,.।-]+$/g, '').trim()
export function addressFields(text, prev = {}, expected = '') {
  const a = { ...prev }
  let s = text.trim()
  const pin = s.match(/(?:^|\D)(\d{3}[ -]?\d{3})(?!\d)/) || s.match(/(?:^|\D)(\d{4,8})(?!\d)/)
  if (pin) {
    a.pincode = pin[1].replace(/[ -]/g, '')
    s = s
      .replace(pin[1], '')
      .replace(
        /(?:pin(?:\s*code)?|पिनकोड|पिन|பின்கோடு|அஞ்சல் குறியீடு)\s*(?:is|hai|:|-)?\s*(?:hai|है)?\s*[.,।]?$/i,
        '',
      )
  }
  const city = s.match(/(?:^|,)\s*city\s*[:=-]?\s*([a-z ]+?)(?:,|$)/i)
  if (city) {
    a.city = clean(city[1])
    s = s.replace(city[0], '')
  }
  s = clean(
    s.replace(
      /^.*?(?:full address|new address|correct address|address is|address:|deliver to|it is|my address|address change to|मेरा पता|திருத்தப்பட்ட முகவரி)\s*(?:is|:|to)?\s*/i,
      '',
    ),
  )
  s = clean(
    s
      .replace(
        /^.*?(?:wrong[.!]|missing (?:tha|hai)[.!]|galat hai[.!]|गलत है।|தவறு[.!]|It is\s+)\s*/i,
        '',
      )
      .replace(/^(?:it is|is|to)\s+/i, ''),
  )
  const m = s.match(
    /(?:^|[ ,])(?:near(?:by)?|landmark|opposite|beside|behind|next to|पास में|लैंडमार्क|அடையாளம்)\s*[:=-]?\s*([^,।]+)/i,
  )
  const suffix = s.match(/(?:^|,)\s*([^,]+?)\s+(?:ke (?:paas|pas)|के पास|அருகில்)/i)
  if (m || suffix) {
    const landmark = m || suffix
    a.landmark = clean(landmark[1].replace(/^is\s+/i, ''))
    s = clean(s.replace(landmark[0], ''))
  } else if (expected === 'landmark' && !pin && !/\d/.test(s) && s.length > 1) {
    a.landmark = s
    s = ''
  }
  s = clean(s.replace(/,\s*(?:pin(?:code)?|पिनकोड|பின்கோடு)$/i, ''))
  if (/\b(?:phone|mobile|whatsapp)\b/i.test(s) || /\d{9,}/.test(s)) return a
  if (/\d/.test(s) && s.length >= 1 && !/^\d{5,}$/.test(s)) a.line1 = s
  else if (expected === 'line' && a.line1 && s.length > 3 && !pin && !m && !suffix)
    a.line1 += ', ' + s
  return a
}
