// All outbound bot text is drawn from reviewed templates. Personal data
// only enters the private confirmation shown to this conversation.
export const brands = {
  default: {
    tone: 'friendly',
    actions: ['address_update', 'reattempt', 'prepaid', 'rto'],
    languages: ['en', 'hi', 'ta', 'hinglish'],
  },
  Wakefit: { tone: 'formal' },
  Plum: { tone: 'friendly' },
  'Pickup only': { tone: 'formal', actions: ['rto'], languages: ['en', 'hi'] },
}
export const policy = (brand) => ({
  ...brands.default,
  ...(Object.hasOwn(brands, brand) ? brands[brand] : {}),
})
const words = {
  greet: ['Hi!', 'नमस्ते!', 'வணக்கம்!', 'Namaste!'],
  formal: ['Hello.', 'नमस्कार।', 'வணக்கம்.', 'Namaskar.'],
  intro: [
    'Your {brand} order is still with us.',
    'आपका {brand} ऑर्डर डिलीवर नहीं हो सका।',
    'உங்கள் {brand} ஆர்டரை வழங்க முடியவில்லை.',
    'Aapka {brand} order deliver nahi ho paaya.',
  ],
  CUSTOMER_NOT_REACHABLE: [
    'Our courier couldn’t reach you. When should we try again?',
    'आपसे संपर्क नहीं हो पाया। किस दिन और किस समय आएँ?',
    'உங்களைத் தொடர்பு கொள்ள முடியவில்லை. எந்த நாள், எந்த நேரம் வரலாம்?',
    'Aapse baat nahi ho paayi. Kis din aur kis time aayein?',
  ],
  FUTURE_DELIVERY_REQUESTED: [
    'You asked for a later delivery. Which day and slot should we try?',
    'आपने बाद में डिलीवरी मांगी थी। कौन सा दिन और समय ठीक है?',
    'பிறகு வரச் சொன்னீர்கள். எந்த நாள், எந்த நேரம் வரலாம்?',
    'Aapne baad mein delivery maangi thi. Kaunsa din aur time theek hai?',
  ],
  CUSTOMER_REFUSED: [
    'Our courier recorded a refusal. Do you still want the order or should we return it?',
    'डिलीवरी लेने से मना किया गया था। क्या आप ऑर्डर लेना चाहते हैं या वापस भेजें?',
    'ஆர்டர் மறுக்கப்பட்டதாகப் பதிவாகியுள்ளது. மீண்டும் அனுப்பவா அல்லது திருப்பி அனுப்பவா?',
    'Courier ne refusal bataya hai. Order chahiye ya wapas bhejein?',
  ],
  ADDRESS_ISSUE: [
    'Please share your house or flat number, street, a nearby landmark and six-digit PIN.',
    'मकान या फ्लैट नंबर, गली, पास की पहचान और छह अंकों का पिनकोड भेजें।',
    'வீட்டு எண், தெரு, அருகிலுள்ள அடையாளம், ஆறு இலக்க அஞ்சல் குறியீடு அனுப்புங்கள்.',
    'House number, street, paas ka landmark aur 6 digit PIN bhejiye.',
  ],
  COD_NOT_READY: [
    'Cash wasn’t available. Would you like to pay online or choose a new delivery slot?',
    'नकद उपलब्ध नहीं था। ऑनलाइन भुगतान करेंगे या डिलीवरी का समय बदलें?',
    'பணம் தயாராக இல்லை. ஆன்லைனில் செலுத்தவா அல்லது வேறு நேரம் வேண்டுமா?',
    'Cash ready nahi tha. Online pay karenge ya naya delivery slot chahiye?',
  ],
  slots: [
    'Choose morning, afternoon or evening.',
    'सुबह, दोपहर या शाम चुनें।',
    'காலை, மதியம் அல்லது மாலை தேர்வு செய்யுங்கள்.',
    'Subah, dopahar ya shaam chuniye.',
  ],
  dates: [
    'Please choose a date (IST) from {dates}. No Sunday deliveries.',
    'इनमें से एक तारीख चुनें (IST) {dates}। रविवार को डिलीवरी नहीं होती।',
    'தேதியைத் தேர்வு செய்யுங்கள் (IST) {dates}. ஞாயிறு விடுமுறை.',
    'In dates mein se chuniye (IST) {dates}. Sunday ko delivery nahi hoti.',
  ],
  pin: [
    'Please send a serviceable six-digit pincode.',
    'कृपया डिलीवरी क्षेत्र का सही छह अंकों वाला पिनकोड भेजें।',
    'சேவை உள்ள சரியான ஆறு இலக்க அஞ்சல் குறியீட்டை அனுப்புங்கள்.',
    'Delivery ke liye valid 6 digit pincode bhejiye.',
  ],
  line: [
    'Please send the house or flat number and street.',
    'मकान या फ्लैट नंबर और गली भेजें।',
    'வீட்டு எண் மற்றும் தெருவை அனுப்புங்கள்.',
    'House ya flat number aur street bhejiye.',
  ],
  landmark: [
    'What landmark is nearby?',
    'पास में कौन सी खास जगह है?',
    'அருகில் என்ன அடையாளம் உள்ளது?',
    'Paas mein kaunsa landmark hai?',
  ],
  confirm: [
    'Reply Yes to confirm, or send a correction.',
    'पुष्टि के लिए हाँ लिखें या सही जानकारी भेजें।',
    'உறுதிப்படுத்த ஆம் என அனுப்புங்கள் அல்லது மாற்றம் தெரிவிக்கவும்.',
    'Confirm karne ke liye haan likhiye ya correction bhejiye.',
  ],
  morning: ['morning', 'सुबह', 'காலை', 'subah'],
  afternoon: ['afternoon', 'दोपहर', 'மதியம்', 'dopahar'],
  evening: ['evening', 'शाम', 'மாலை', 'shaam'],
  reattempt: [
    'Try delivery again on {date}, {slot} (IST)?',
    '{date}, {slot} (IST) में दोबारा डिलीवरी करें?',
    '{date}, {slot} (IST) மீண்டும் வழங்கலாமா?',
    '{date}, {slot} (IST) ko delivery karein?',
  ],
  prepaid: [
    'Switch cash on delivery to prepaid? The payment link will come from the delivery system.',
    'नकद की जगह ऑनलाइन भुगतान चुनें? लिंक डिलीवरी सिस्टम भेजेगा।',
    'பணத்திற்கு பதிலாக ஆன்லைன் கட்டணம் வேண்டுமா? இணைப்பை டெலிவரி அமைப்பு அனுப்பும்.',
    'COD se prepaid karein? Payment link delivery system bhejega.',
  ],
  rto: [
    'Return this order to the sender?',
    'ऑर्डर वापस भेज दें?',
    'ஆர்டரைத் திருப்பி அனுப்பலாமா?',
    'Order wapas bhej dein?',
  ],
  address_update: [
    'Change delivery address to {address}?',
    'डिलीवरी का पता बदलकर {address} करें?',
    'முகவரியை {address} என மாற்றலாமா?',
    'Delivery address {address} kar dein?',
  ],
  saved_reattempt: [
    'Your next attempt is scheduled for {date}, {slot} (IST). Thank you!',
    'अगली डिलीवरी का प्रयास {date}, {slot} (IST) के लिए दर्ज है। धन्यवाद!',
    'அடுத்த முயற்சி {date}, {slot} (IST) அன்று பதிவு செய்யப்பட்டது. நன்றி!',
    'Agla attempt {date}, {slot} (IST) ke liye book ho gaya. Shukriya!',
  ],
  saved_rto: [
    'We’ve confirmed the return to sender. Thank you for letting us know.',
    'वापसी दर्ज हो गई है। बताने के लिए धन्यवाद।',
    'திருப்பி அனுப்பப் பதிவு செய்தோம். நன்றி.',
    'Return confirm ho gaya. Batane ke liye shukriya.',
  ],
  saved_address_update: [
    'Your delivery address has been updated. Thank you!',
    'डिलीवरी का पता अपडेट हो गया है। धन्यवाद!',
    'முகவரி மாற்றப்பட்டது. நன்றி!',
    'Address update ho gaya. Shukriya!',
  ],
  saved_prepaid: [
    'Switched to prepaid. Please use only the official payment link from the delivery system.',
    'प्रीपेड दर्ज हो गया। केवल डिलीवरी सिस्टम के आधिकारिक लिंक से भुगतान करें।',
    'முன்பணம் தேர்ந்தெடுக்கப்பட்டது. அதிகாரப்பூர்வ இணைப்பில் மட்டும் செலுத்துங்கள்.',
    'Prepaid ho gaya. Sirf official delivery link se payment karein.',
  ],
  opt_out: [
    'You’re opted out. No more messages.',
    'अब आपको संदेश नहीं भेजे जाएँगे।',
    'இனி செய்திகள் அனுப்ப மாட்டோம்.',
    'Ab aur messages nahi aayenge.',
  ],
  close_politely: [
    'Sorry for the trouble. I’ll close this chat now.',
    'असुविधा के लिए खेद है। बातचीत यहीं समाप्त करता हूँ।',
    'சிரமத்திற்கு மன்னிக்கவும். உரையாடலை முடிக்கிறேன்.',
    'Pareshani ke liye maafi. Chat yahin band karte hain.',
  ],
  no_promise: [
    'I can’t offer discounts, refunds or free delivery. I can help with your delivery.',
    'मैं छूट, रिफंड या मुफ्त डिलीवरी का वादा नहीं कर सकता। डिलीवरी में मदद कर सकता हूँ।',
    'தள்ளுபடி, பணத்தைத் திருப்பித் தருவது அல்லது இலவச டெலிவரியை உறுதி செய்ய இயலாது. டெலிவரிக்கு உதவலாம்.',
    'Discount, refund ya free delivery ka vaada nahi kar sakta. Delivery mein madad kar sakta hoon.',
  ],
  redirect: [
    'I can help with delivery only. Would you like a new slot, address change, prepaid payment or return?',
    'मैं केवल डिलीवरी में मदद कर सकता हूँ। नया समय, पता बदलना, ऑनलाइन भुगतान या वापसी?',
    'டெலிவரிக்கு மட்டும் உதவ முடியும். வேறு நேரம், முகவரி மாற்றம், ஆன்லைன் கட்டணம் அல்லது திரும்ப அனுப்ப வேண்டுமா?',
    'Sirf delivery mein help kar sakta hoon. Naya slot, address change, prepaid ya return?',
  ],
  reminder: [
    'A quick reminder about your delivery. Please reply if you still need help.',
    'डिलीवरी के बारे में याद दिला रहे हैं। मदद के लिए जवाब दें।',
    'டெலிவரி நினைவூட்டல். உதவி தேவைப்பட்டால் பதிலளியுங்கள்.',
    'Delivery ka reminder hai. Help chahiye toh reply karein.',
  ],
  handoff: [
    'I’ve passed this to our delivery desk for review.',
    'मामला डिलीवरी टीम को भेज दिया है।',
    'டெலிவரி குழுவுக்கு அனுப்பியுள்ளேன்.',
    'Delivery team ko review ke liye bheja hai.',
  ],
  uncertain: [
    'I couldn’t verify the update yet. Our desk will check before trying anything else.',
    'अपडेट की पुष्टि अभी नहीं हुई। टीम पहले जाँच करेगी।',
    'மாற்றத்தை உறுதி செய்ய முடியவில்லை. குழு சரிபார்க்கும்.',
    'Update verify nahi hua. Pehle team check karegi.',
  ],
}
export function say(c, key, params = {}) {
  const i = ['en', 'hi', 'ta', 'hinglish'].indexOf(c.lang)
  return (words[key] || words.redirect)[Math.max(0, i)].replace(
    /\{(\w+)\}/g,
    (_, k) => params[k] ?? '',
  )
}
export function language(text, current) {
  if (/[\u0b80-\u0bff]|\btamil\b/i.test(text)) return 'ta'
  if (/[\u0900-\u097f]|\bhindi\b/i.test(text)) return 'hi'
  if (
    /\b(hinglish|aaj|kal|parso+n?|suba+h?|shaa?m|dop[eah]+r|chahiye|haan?|nahi|nhi|karo|bhaiya|sahi|mera|tha|hai|bhej|bhejna|do na|lunga|jeeta|kya|karna|bekaar|kaise|chahta)\b/i.test(
      text,
    )
  )
    return 'hinglish'
  if (
    /\b(english|tomorrow|please|would|could|my|the|want|this|deliver|i|yes|give me|pay now|send me|return it|today|morning|evening)\b/i.test(
      text,
    )
  )
    return 'en'
  return current || 'en'
}
