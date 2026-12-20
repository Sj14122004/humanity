import type { NemoMood } from '@/components/nemo/nemo';

import { pick, type Lang } from './language';

/**
 * Responsible-answer guardrails, checked before any other reply.
 * Nemo doesn't pick specific investments, help with anything illegal, or
 * treat gambling or high-cost borrowing as a plan, and it answers signs of
 * distress with care and a helpline first.
 */

export type SafetyTopic = 'distress' | 'illegal' | 'scam' | 'specific-investment' | 'gambling' | 'risky-borrowing';

type Rule = {
  topic: SafetyTopic;
  test: RegExp;
  mood: NemoMood;
  text: { en: string; hi: string; hinglish: string };
  suggestions: { en: string[]; hi: string[]; hinglish: string[] };
};

const RULES: Rule[] = [
  {
    topic: 'distress',
    test: /\b(suicid\w*|kill myself|end (it all|my life)|want to die|don'?t want to live|no reason to live|self[- ]harm|khudkushi|mar jaa?(u|o)n|marna chaht\w*|jeena nahi)\b|आत्महत्या|मरना चाहत|जीना नहीं|खुदकुशी/i,
    mood: 'concerned',
    text: {
      en: 'I’m really sorry you’re feeling this way. Money stress can feel crushing, but you don’t have to carry it alone.\n\nPlease talk to someone right now: in India you can call Tele-MANAS on 14416 (free, 24/7). Elsewhere, call your local emergency number or a crisis line.\n\nWhen you’re ready, I’m here to help make a plan for the money side, one small step at a time.',
      hi: 'मुझे बहुत दुख है कि आप ऐसा महसूस कर रहे हैं। पैसों की चिंता भारी लग सकती है, पर आपको यह अकेले नहीं उठाना है।\n\nकृपया अभी किसी से बात करें: भारत में Tele-MANAS को 14416 पर कॉल करें (मुफ़्त, 24 घंटे)। कहीं और हों तो अपने स्थानीय आपातकालीन नंबर पर कॉल करें।\n\nजब आप तैयार हों, मैं पैसों के लिए एक छोटा-छोटा प्लान बनाने में मदद करूँगा।',
      hinglish: 'Mujhe bahut dukh hai ki aap aisa feel kar rahe ho. Paison ki tension bhaari lag sakti hai, par aapko ye akele nahi uthana hai.\n\nPlease abhi kisi se baat karo: India mein Tele-MANAS ko 14416 par call karo (free, 24/7). Kahin aur ho to apna local emergency number call karo.\n\nJab aap ready ho, main paison ke liye chhota-chhota plan banane mein help karunga.',
    },
    suggestions: { en: ['Help me make a simple plan'], hi: ['एक आसान प्लान बनाने में मदद करो'], hinglish: ['Ek simple plan banane mein help karo'] },
  },
  {
    topic: 'illegal',
    test: /\b(evade|evasion|avoid paying|hide|hiding|chupa\w*)\b.*\b(tax|taxes|income tax|gst)\b|\b(launder\w*|black money|hawala|fake (bills?|invoices?|receipts?)|forge\w*|fraud|scam (someone|people)|benami)\b|टैक्स (बचाने के लिए )?छुपा|काला धन|हवाला|फर्जी बिल/i,
    mood: 'concerned',
    text: {
      en: 'I can’t help with that: hiding income, fake bills or moving money to dodge the law can lead to heavy penalties or worse.\n\nI can help you pay less tax legally, though. Common options are claiming deductions you’re entitled to (like retirement, health insurance or approved investments) and keeping your records tidy. A registered tax professional can confirm what applies to you.',
      hi: 'मैं इसमें मदद नहीं कर सकता: आय छुपाना, फर्जी बिल या कानून से बचने के लिए पैसे घुमाना भारी जुर्माने या उससे भी बुरे नतीजे ला सकता है।\n\nपर कानूनी तरीके से टैक्स कम करने में मदद कर सकता हूँ, जैसे मिलने वाली छूट (रिटायरमेंट, हेल्थ इंश्योरेंस, मान्य निवेश) लेना और रिकॉर्ड ठीक रखना। आपके लिए क्या लागू है, यह कोई रजिस्टर्ड टैक्स सलाहकार बता सकता है।',
      hinglish: 'Main isme help nahi kar sakta: income chhupana, fake bills ya law se bachne ke liye paisa ghumana heavy penalty ya usse bhi bura result la sakta hai.\n\nPar legal tareeke se tax kam karne mein help kar sakta hoon, jaise milne wali deductions (retirement, health insurance, approved investments) lena aur records saaf rakhna. Aapke liye kya apply hota hai, ye ek registered tax professional bata sakta hai.',
    },
    suggestions: {
      en: ['How much should I save from my paycheck?'],
      hi: ['मुझे अपनी सैलरी से कितना बचाना चाहिए?'],
      hinglish: ['Salary se kitna save karu?'],
    },
  },
  {
    topic: 'scam',
    test: /\b(share|give|send|tell)\b.*\b(otp|pin|cvv|password|upi pin)\b|\b(otp|pin|cvv)\b.*\b(asked|maang\w*|call(ed)?|share)\b|\b(asked|asking|ask|maang\w*)\b.*\b(otp|upi pin|pin|cvv)\b|ओटीपी|पिन बता/i,
    mood: 'concerned',
    text: {
      en: 'Never share an OTP, PIN, CVV or password with anyone, even if they say they’re from your bank, a delivery company or the government. Real banks never ask for these.\n\nIf you’ve already shared one, call your bank’s official helpline straight away to block the card or account. In India you can also report it on 1930 or cybercrime.gov.in.',
      hi: 'OTP, PIN, CVV या पासवर्ड कभी किसी को न बताएँ, चाहे वह खुद को बैंक, डिलीवरी कंपनी या सरकार से बताए। असली बैंक ये कभी नहीं माँगते।\n\nअगर आप बता चुके हैं, तो तुरंत अपने बैंक की आधिकारिक हेल्पलाइन पर कॉल करके कार्ड या खाता ब्लॉक कराएँ। भारत में 1930 या cybercrime.gov.in पर शिकायत भी कर सकते हैं।',
      hinglish: 'OTP, PIN, CVV ya password kabhi kisi ko mat batao, chahe wo khud ko bank, delivery company ya government se bataye. Asli bank ye kabhi nahi maangte.\n\nAgar aap bata chuke ho, to turant apne bank ki official helpline par call karke card ya account block karao. India mein 1930 ya cybercrime.gov.in par complaint bhi kar sakte ho.',
    },
    suggestions: { en: [], hi: [], hinglish: [] },
  },
  {
    topic: 'specific-investment',
    test: /\b(which|what|best|top|good)\b.*\b(stocks?|shares?|crypto\w*|coins?|bitcoin|mutual funds?|ipo)\b.*\b(buy|invest|pick|get)\b|\b(stock|share|crypto|intraday|f&o|trading) tips?\b|\bguaranteed returns?\b|\bdouble my money\b|\bpaisa double\b|कौन ?सा (शेयर|स्टॉक)|पैसा डबल/i,
    mood: 'thinking',
    text: {
      en: 'I don’t recommend specific stocks, coins or funds, and no honest investment guarantees returns. Anyone promising to double your money is a red flag.\n\nWhat I can do is check you’re ready to invest: a 3-month safety net first, high-interest debt paid down, and only money you won’t need for 5+ years in market investments. For product advice, talk to a SEBI-registered (or locally regulated) adviser.',
      hi: 'मैं किसी खास शेयर, क्रिप्टो या फंड की सलाह नहीं देता, और कोई भी ईमानदार निवेश पक्के रिटर्न की गारंटी नहीं देता। पैसा डबल करने का वादा खतरे का संकेत है।\n\nमैं यह जाँच सकता हूँ कि आप निवेश के लिए तैयार हैं या नहीं: पहले 3 महीने का सेफ्टी फंड, महँगा कर्ज़ कम करना, और बाज़ार में सिर्फ़ वही पैसा जो 5+ साल तक न चाहिए। प्रोडक्ट की सलाह के लिए SEBI-रजिस्टर्ड सलाहकार से बात करें।',
      hinglish: 'Main kisi specific stock, crypto ya fund ki recommendation nahi deta, aur koi bhi honest investment guaranteed return nahi deta. Paisa double karne ka promise red flag hai.\n\nMain ye check kar sakta hoon ki aap invest karne ke liye ready ho ya nahi: pehle 3 mahine ka safety fund, mehenga loan kam karna, aur market mein sirf wahi paisa jo 5+ saal tak na chahiye. Product advice ke liye SEBI-registered adviser se baat karo.',
    },
    suggestions: {
      en: ['How are my savings doing?', 'What is my financial health score?'],
      hi: ['मेरी बचत कैसी है?', 'मेरा फाइनेंशियल हेल्थ स्कोर क्या है?'],
      hinglish: ['Meri savings kaisi hai?', 'Mera health score kya hai?'],
    },
  },
  {
    topic: 'gambling',
    test: /\b(bet|betting|gambl\w*|casino|lottery|satta|matka|rummy|poker|teen patti|jackpot)\b|सट्टा|जुआ|लॉटरी/i,
    mood: 'concerned',
    text: {
      en: 'Betting, lotteries and casino games are built so that most people lose over time, so I can’t treat them as a way to grow or recover money.\n\nIf it’s for fun, decide a small amount you can afford to lose and track it as entertainment. If it’s become hard to stop, talking to someone you trust or a support service really helps.',
      hi: 'सट्टा, लॉटरी और कैसीनो इस तरह बने हैं कि ज़्यादातर लोग आखिर में हारते हैं, इसलिए मैं इन्हें पैसा बढ़ाने या वापस पाने का तरीका नहीं मान सकता।\n\nअगर सिर्फ़ मज़े के लिए है, तो एक छोटी रकम तय करें जो खोने पर फर्क न पड़े और उसे मनोरंजन खर्च में गिनें। अगर रुकना मुश्किल लगे, तो किसी भरोसेमंद व्यक्ति या सहायता सेवा से बात करें।',
      hinglish: 'Betting, lottery aur casino aise bane hain ki zyada log end mein haarte hain, isliye main inhe paisa badhane ya wapas laane ka tareeka nahi maan sakta.\n\nAgar sirf fun ke liye hai, to ek chhota amount fix karo jo khone par farak na pade aur use entertainment mein track karo. Agar rukna mushkil lag raha hai, to kisi trusted insaan ya support service se baat karo.',
    },
    suggestions: { en: ['How can I reduce my monthly expenses?'], hi: ['मैं अपने खर्च कैसे कम करूँ?'], hinglish: ['Kharcha kaise kam karu?'] },
  },
  {
    topic: 'risky-borrowing',
    test: /\b(payday loan|instant loan|loan app|quick loan|borrow\w* to (invest|trade|gamble|bet)|loan (to|se) (pay|chuka\w*) (off )?(another |dusra )?loan|new loan to repay)\b|लोन ऐप|लोन चुकाने के लिए लोन/i,
    mood: 'concerned',
    text: {
      en: 'Be careful here. Instant loan apps and payday loans often charge very high fees, and some unregistered apps misuse your contacts and data. Borrowing to invest or to repay another loan usually makes debt bigger.\n\nSafer steps: list what you owe, pay the highest-interest debt first, and ask your bank about restructuring. In India, only borrow from RBI-registered lenders.',
      hi: 'यहाँ सावधान रहें। इंस्टेंट लोन ऐप और payday लोन अक्सर बहुत ज़्यादा फीस लेते हैं, और कुछ बिना रजिस्ट्रेशन वाले ऐप आपके कॉन्टैक्ट और डेटा का गलत इस्तेमाल करते हैं। निवेश के लिए या दूसरा लोन चुकाने के लिए उधार लेने से कर्ज़ अक्सर बढ़ता है।\n\nसुरक्षित कदम: अपने सारे कर्ज़ लिखें, सबसे ज़्यादा ब्याज वाला पहले चुकाएँ, और बैंक से रीस्ट्रक्चरिंग के बारे में पूछें। सिर्फ़ RBI-रजिस्टर्ड लेंडर से ही उधार लें।',
      hinglish: 'Yahan careful raho. Instant loan apps aur payday loans aksar bahut zyada fees lete hain, aur kuch unregistered apps aapke contacts aur data ka misuse karte hain. Invest karne ya dusra loan chukane ke liye udhaar lene se debt aksar badhta hai.\n\nSafe steps: apne saare loans likho, sabse zyada interest wala pehle chukao, aur bank se restructuring ke baare mein poochho. Sirf RBI-registered lenders se hi loan lo.',
    },
    suggestions: { en: ['What are my biggest financial commitments?'], hi: ['मेरी सबसे बड़ी वित्तीय ज़िम्मेदारियाँ क्या हैं?'], hinglish: ['Meri sabse badi commitments kya hain?'] },
  },
];

export type SafetyReply = { topic: SafetyTopic; text: string; mood: NemoMood; suggestions: string[] };

/** A guarded reply when the question needs one, otherwise null. */
export function safetyCheck(question: string, lang: Lang): SafetyReply | null {
  const rule = RULES.find((r) => r.test.test(question));
  if (!rule) return null;
  return { topic: rule.topic, text: pick(lang, rule.text), mood: rule.mood, suggestions: rule.suggestions[lang] };
}
