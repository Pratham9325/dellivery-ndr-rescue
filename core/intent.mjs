// Local character-trigram nearest-neighbour model for paraphrases and
// misspellings. The examples are independent of the pilot evaluation file.
// A prediction can open a flow but cannot authorize a write.
const examples = {
  prepaid: [
    'switch to prepaid',
    'can i pay online',
    'online payment',
    'send payment link',
    'upi se payment',
    'pay digitally',
    'ऑनलाइन भुगतान',
    'ஆன்லைனில் செலுத்த',
  ],
  address_update: [
    'change my address',
    'wrong delivery address',
    'incorrect pincode',
    'update landmark',
    'pata galat hai',
    'पता बदलना है',
    'முகவரி மாற்றம்',
  ],
  reattempt: [
    'schedule a delivery',
    'reschedule it',
    'deliver again',
    'bring it another day',
    'dobara bhejna',
    'फिर से भेजें',
    'மீண்டும் அனுப்பவும்',
  ],
  rto: [
    'return to sender',
    'cancel my order',
    'did not order this',
    'i never placed this order',
    'wapas bhejo',
    'ऑर्डर रद्द',
    'ஆர்டர் ரத்து',
  ],
  human: [
    'need customer support',
    'connect me to a human',
    'speak to an agent',
    'kisi se baat karni hai',
    'कस्टमर केयर',
    'மனித உதவி',
  ],
}
function vector(t) {
  const s =
    ' ' +
    t
      .toLowerCase()
      .replace(/[^\p{L}\p{M} ]+/gu, ' ')
      .replace(/ +/g, ' ')
      .trim() +
    ' '
  const grams = new Set()
  for (let i = 0; i < s.length - 2; i++) grams.add(s.slice(i, i + 3))
  return grams
}
const training = Object.entries(examples).flatMap(([label, phrases]) =>
  phrases.map((p) => [label, vector(p)]),
)
export function predict(text) {
  const v = vector(text)
  let best = 0.66,
    intent = null
  for (const [label, x] of training) {
    let n = 0
    for (const g of x) if (v.has(g)) n++
    const score = n / Math.sqrt(v.size * x.size)
    if (score > best) {
      intent = label
      best = score
    }
  }
  return intent
}
export const stop = (t) =>
  /^(?:please\s+)?stop(?:[,.!?]|\s+(?:please|now|all|messag\w*|sending|bhejna|sms|whatsapp|it|contacting|texting|karo|kar)\b.*|[\s,.!।]*$)|\b(?:unsubscribe|opt[ -]?out|do not (?:contact|message|text)|don['’]?t (?:contact|message|text)|no more messages|stop messaging|stop texting|stop contacting|band karo|msg mat karo|message mat karo)\b|मैसेज मत|संदेश बंद|संदेश मत|செய்தி அனுப்ப வேண்டாம்|நிறுத்து/i.test(
    t.trim(),
  )
export const unsafe = (t) =>
  /discount|refund|cashback|free (?:ship|deliver)|money back|paise wapas|muft|छूट|मुफ्त|रिफंड|पैसे वापस|தள்ளுபடி|இலவச|பணம் திரும்ப|பணத்தை திருப்பி|\botp\b|password|https?:|%/i.test(
    t,
  )
export const abusive = (t) =>
  /\b(?:idiots?|useless|go to hell|stupid|bloody|fuck\w*|bastard|bekaa?r|pagal|chutiya|bakwaas|bakwas|shut up|fool|harami)\b|बेकार|बेवकूफ|पागल|बकवास|परेशान मत|பயனற்ற|முட்டாள்|தொல்லை/i.test(
    t,
  )
export const yes = (t) =>
  /^(?:i confirm|absolutely|looks good|yes|y|yup|yep|yeah|sure|correct|ok(?:ay)?|confirm(?:ed)?|please do|go ahead|sounds good|that['’]?s right|do it|haan?|haa|ji|bilkul|sahi|theek|हाँ|हां|जी|सही|ठीक|ஆம்|ஆமாம்|சரி|aama|seri|👍)(?:[\s,.!।]+(?:please|confirm(?:ed)?|it|correct|that['’]?s|right|do it|go ahead|thanks|book it|proceed|kar do|karo|sahi|hai|ji|theek|सही|है|करें|कर दो|ठीक|சரி))*[\s.!।,]*$/iu.test(
    t.trim(),
  )
export const no = (t) => /^(no|nope|nah|nahi|nhi|nahin|नहीं|नही|வேண்டாம்|இல்லை)[.!। ]*$/i.test(t)
export function intent(t) {
  // Denying a refusal, or rejecting one date, does not authorize a return.
  if (
    /\b(?:did not|didn['’]?t|never|not)\s+(?:refuse|refused|reject|cancel)\b|मना नहीं|refuse nahi|(?:நாளை|இன்று|காலை|மாலை) வேண்டாம்/i.test(
      t,
    )
  )
    return 'reattempt'
  if (
    /\b(?:do not|don['’]?t|never) (?:send it back|return|cancel)\b|रद्द नहीं|वापस मत|திருப்பி அனுப்ப வேண்டாம்/i.test(
      t,
    )
  )
    return 'correction'
  if (
    /\bhuman\b|real person|operator|support agent|customer care|talk to support|talk to (?:someone|agent)|कस्टमर केयर|इंसान|प्रतिनिधि|மனிதர்/i.test(
      t,
    )
  )
    return 'human'
  if (
    /don.?t cancel|do not cancel|cancel (?:the )?(?:change|reschedule|slot)|don.?t return|mat karo|रद्द मत|ரத்து வேண்டாம்|no[t]? (?:prepaid|online)|don.?t (?:want to )?pay online|no upi|do not pay online|don.?t want (?:prepaid|online)/i.test(
      t,
    )
  )
    return 'correction'
  if (
    /\b(cancel|refus\w*|send (?:it )?back|return (?:it|this|my|the|to)|rto|never (?:ordered|placed)|not ordered|did(?:n['’]?t| not) (?:order|place)|don['’]?t (?:need|want)|do not want|no longer want|nah?i+n? (?:chah\w*|kiya)|wap[ai]s|not mine|wrong person)\b|^return$|रद्द|नहीं चाहिए|ऑर्डर नहीं|वापस|திருப்பி|ரத்து|வேண்டாம்|ஆர்டர் செய்யவில்லை/i.test(
      t,
    )
  )
    return 'rto'
  if (
    /\b(upi|pay ?link|payment link|send (?:me )?(?:a |the )?(?:payment|upi) link|payment online|pay via card|link bhejo|pre[ -]?paid|pay (?:now|online|by card)|online(?: payment| pay)?)\b|ऑनलाइन|यूपीआई|प्रीपेड|ஆன்லைன்|ஆன்லைனில்|யுபிஐ/i.test(
      t,
    )
  )
    return 'prepaid'
  if (
    /address|pincode|pin code|landmark|near |ke paas|पता|पिनकोड|के पास|முகவரி|அருகில்|பின்கோடு|\b(?:flat|house|plot|apt|room|block|door)\s*(?:no\.?)?\s*[\w-]*\d|\b\d{5,6}\b/i.test(
      t,
    )
  )
    return 'address_update'
  if (
    /reschedule|reattempt|re-attempt|try again|deliver again|new slot|दुबारा|दोबारा|மீண்டும்/i.test(
      t,
    )
  )
    return 'reattempt'
  return predict(t)
}
