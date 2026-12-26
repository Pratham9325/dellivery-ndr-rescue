import { start, receive, event, tick } from './agent.mjs'
import { validDays } from './fields.mjs'

export const reasons = [
  'CUSTOMER_NOT_REACHABLE',
  'ADDRESS_ISSUE',
  'COD_NOT_READY',
  'CUSTOMER_REFUSED',
  'FUTURE_DELIVERY_REQUESTED',
]
const samples = [
  ['Aarav Mehta', 'Mumbai', 'boAt', 0, 'en', 1499],
  ['Priya Sharma', 'Delhi', 'Mamaearth', 1, 'hinglish', 849],
  ['Karthik Raj', 'Chennai', 'Wakefit', 2, 'ta', 2199],
  ['Neha Verma', 'Lucknow', 'Plum', 3, 'hi', 599],
  ['Rohan Patel', 'Pune', 'Bewakoof', 4, 'en', 1099],
  ['Ananya Rao', 'Bengaluru', 'Plum', 1, 'en', 749],
  ['Ishaan Singh', 'Jaipur', 'boAt', 0, 'hi', 1999],
  ['Meera Iyer', 'Chennai', 'Mamaearth', 2, 'ta', 459],
  ['Aditya Joshi', 'Pune', 'Wakefit', 0, 'en', 2399],
  ['Sana Khan', 'Delhi', 'boAt', 3, 'hinglish', 1299],
  ['Arjun Nair', 'Hyderabad', 'Plum', 4, 'en', 529],
  ['Divya Kumar', 'Chennai', 'Wakefit', 0, 'ta', 959],
]
export function simulated(c) {
  return {
    pincode: async (pin) => ({ serviceable: /^[1-8]\d{5}$/.test(pin) }),
    write: async (path, payload, key) => {
      c.receipts ??= {}
      c.receipts[key] ??= { path, payload }
      return c.receipts[key]
    },
  }
}
export async function demo(index, now, custom) {
  const [name, city, brand, n, lang, amount] = samples[index % samples.length]
  const kind = custom?.reason || reasons[n]
  const time = custom ? now : now - (index === 4 ? 27 : index * 7 + 5) * 60000
  const awb =
    'DLV' +
    (custom
      ? String(crypto.getRandomValues(new Uint32Array(1))[0]).padStart(10, '0')
      : String(8412057832 - index * 3179))
  const c = start(
    {
      awb,
      ndr_id: 'demo-' + awb,
      brand,
      reason_code: kind,
      customer: { name, preferred_language: custom?.lang || lang },
      cod_amount: amount,
      address: { city },
      attempt_no: 1 + (index % 2),
      attempted_at: new Date(time - 4 * 60000).toISOString(),
    },
    time,
  )
  c.customer =
    index < 12
      ? name
      : [
          'Simran Desai',
          'Manav Shah',
          'Nila Devi',
          'Akash Roy',
          'Sneha Kale',
          'Riya Anand',
          'Amit Kapoor',
          'Anu Mani',
          'Kabir Das',
          'Jay Shah',
          'Sahil Kumar',
          'Sita Raman',
        ][index - 12]
  c.demo = true
  if (custom) return c
  const io = simulated(c),
    day = validDays(now)[1]
  if (index === 0) {
    await receive(
      c,
      'Sorry, I missed the call. Can you come on ' + day + ' in the evening?',
      io,
      time + 180000,
    )
  } else if (index === 1) {
    await receive(
      c,
      'Address galat hai. Flat 18, Lake Road, near the park, pin 11001',
      io,
      time + 60000,
    )
  } else if (index === 3 || index === 8) {
    await receive(
      c,
      index === 3 ? 'कस्टमर केयर से बात करनी है' : 'I need a human',
      io,
      time + 60000,
    )
  } else if (index === 6) {
    tick(c, time + 1800000)
  } else if (index === 5) {
    c.state = 'Human'
    event(c, 'Desk took over', time + 60000)
    event(
      c,
      'Operator replied',
      time + 120000,
      'operator',
      'Hi Ananya, which landmark is closest to your building?',
    )
  } else if (index >= 7) {
    const turn =
      n === 1
        ? 'Flat 24, Lake Road, near City Park, 560038'
        : n === 2
          ? 'ஆன்லைனில் செலுத்தலாமா?'
          : n === 3
            ? 'Please return it'
            : day + ' morning'
    const elapsed =
      [3, 5, 4, 8, 12, 14, 17, 23, 26, 11, 15, 16, 6, 8, 18, 19, 15][index - 7] * 60000
    await receive(c, turn, io, time + elapsed - 60000)
    await receive(c, n === 2 ? 'ஆம், சரி' : 'Yes', io, time + elapsed)
  }
  return c
}
