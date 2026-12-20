import type { NemoMood } from '@/components/nemo/nemo';
import { gradeFor, healthScore, type HealthFactorId, type HealthGrade } from '@/features/finance/health';
import { recurringPayments, sum, totalsByCategory, type LedgerCategory, type LedgerEntry } from '@/features/finance/ledger';
import { parseAmount } from '@/features/finance/profile';
import { formatDuration, simulate } from '@/features/finance/simulator';

import type { ConversationState, Ctx, Intent, NemoAction } from './brain';
import type { Lang } from './language';

/**
 * Nemo's answers in Hindi (हिन्दी) and Hinglish. Same rules as the English
 * answers in brain.ts: only the user's own figures, and say when something
 * isn't known. Amounts keep the user's currency format.
 */

type L = Exclude<Lang, 'en'>;
export type LocalReply = {
  intent: Intent;
  text: string;
  mood: NemoMood;
  suggestions: string[];
  actions: NemoAction[];
  offer?: ConversationState['offer'];
  pending?: ConversationState['pending'];
};

const tr = (lang: L, hi: string, hinglish: string) => (lang === 'hi' ? hi : hinglish);
const pct = (n: number) => `${Math.round(n * 100)}%`;

const CATEGORY_NAMES: Record<LedgerCategory, { hi: string; hinglish: string }> = {
  housing: { hi: 'किराया / घर', hinglish: 'rent / ghar' },
  groceries: { hi: 'राशन', hinglish: 'groceries / ration' },
  transport: { hi: 'आना-जाना', hinglish: 'transport' },
  utilities: { hi: 'बिल', hinglish: 'bills' },
  shopping: { hi: 'शॉपिंग', hinglish: 'shopping' },
  entertainment: { hi: 'मनोरंजन और बाहर खाना', hinglish: 'entertainment aur bahar khana' },
  subscriptions: { hi: 'सब्सक्रिप्शन', hinglish: 'subscriptions' },
  healthcare: { hi: 'स्वास्थ्य', hinglish: 'health' },
  other: { hi: 'अन्य', hinglish: 'other' },
  debt: { hi: 'कर्ज़ की किस्तें', hinglish: 'loan EMI' },
};
export const cat = (lang: L, id: LedgerCategory) => CATEGORY_NAMES[id][lang];
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

const GRADES: Record<HealthGrade, { hi: string; hinglish: string }> = {
  excellent: { hi: 'बहुत बढ़िया', hinglish: 'Excellent' },
  good: { hi: 'अच्छा', hinglish: 'Good' },
  fair: { hi: 'ठीक-ठाक', hinglish: 'Theek-thaak' },
  attention: { hi: 'ध्यान देने की ज़रूरत', hinglish: 'Dhyan dene ki zarurat' },
};
const FACTORS: Record<HealthFactorId, { hi: string; hinglish: string }> = {
  'savings-rate': { hi: 'बचने वाला पैसा', hinglish: 'Bachne wala paisa' },
  'safety-net': { hi: 'सेफ्टी फंड', hinglish: 'Safety fund' },
  debt: { hi: 'कर्ज़ का बोझ', hinglish: 'Loan ka bojh' },
  budget: { hi: 'बजट कंट्रोल', hinglish: 'Budget control' },
  balance: { hi: 'खर्च का संतुलन', hinglish: 'Kharch ka balance' },
};

const months = (lang: L, n: number) => tr(lang, `${n} महीने`, `${n} mahine`);
const daysLeftInMonth = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1;
};

const A = {
  expense: (lang: L): NemoAction => ({ label: tr(lang, 'खर्च जोड़ें', 'Expense add karo'), href: '/money' }),
  upload: (lang: L): NemoAction => ({ label: tr(lang, 'स्टेटमेंट अपलोड करें', 'Statement upload karo'), href: '/setup/statement' }),
  income: (lang: L): NemoAction => ({ label: tr(lang, 'आय जोड़ें', 'Income add karo'), href: '/money' }),
  budget: (lang: L): NemoAction => ({ label: tr(lang, 'बजट सेट करें', 'Budget set karo'), href: '/money' }),
  goals: (lang: L): NemoAction => ({ label: tr(lang, 'लक्ष्य देखें', 'Goals dekho'), href: '/money' }),
  insights: (lang: L): NemoAction => ({ label: tr(lang, 'सिम्युलेटर खोलें', 'Simulator kholo'), href: '/insights' }),
};

/** Example questions, used as suggestion chips. */
export const Q = {
  left: { hi: 'इस महीने मेरे पास कितना पैसा बचा है?', hinglish: 'Is mahine kitna paisa bacha hai?' },
  top: { hi: 'मेरा सबसे ज़्यादा खर्च कहाँ होता है?', hinglish: 'Sabse zyada kharcha kahan hota hai?' },
  save: { hi: 'मुझे अपनी सैलरी से कितना बचाना चाहिए?', hinglish: 'Salary se kitna save karu?' },
  afford: { hi: 'क्या मैं इस महीने और खर्च कर सकता हूँ?', hinglish: 'Kya main is mahine aur kharch kar sakta hoon?' },
  subs: { hi: 'सब्सक्रिप्शन पर कितना खर्च हो रहा है?', hinglish: 'Subscriptions pe kitna kharcha ho raha hai?' },
  reduce: { hi: 'मैं अपने खर्च कैसे कम करूँ?', hinglish: 'Kharcha kaise kam karu?' },
  commitments: { hi: 'मेरी सबसे बड़ी ज़िम्मेदारियाँ क्या हैं?', hinglish: 'Meri sabse badi commitments kya hain?' },
  over: { hi: 'क्या मैं कमाई से ज़्यादा खर्च कर रहा हूँ?', hinglish: 'Kya main kamai se zyada kharch kar raha hoon?' },
  health: { hi: 'मेरा फाइनेंशियल हेल्थ स्कोर क्या है?', hinglish: 'Mera health score kya hai?' },
  goals: { hi: 'मेरे लक्ष्य कैसे चल रहे हैं?', hinglish: 'Mere goals kaise chal rahe hain?' },
  overview: { hi: 'मेरी कुल स्थिति कैसी है?', hinglish: 'Overall main kaisa kar raha hoon?' },
};
const q = (lang: L, ...keys: (keyof typeof Q)[]) => keys.map((k) => Q[k][lang]);

const out = (intent: Intent, text: string, mood: NemoMood, extra: Partial<LocalReply> = {}): LocalReply => ({
  intent,
  text,
  mood,
  suggestions: extra.suggestions ?? [],
  actions: extra.actions ?? [],
  offer: extra.offer,
  pending: extra.pending,
});

function entriesFor(c: Ctx, lang: L): { list: LedgerEntry[]; label: string } {
  const { f, period } = c;
  if (period === 'last') return { list: f.lastMonth, label: tr(lang, 'पिछले महीने', 'pichle mahine') };
  if (period === 'this' || f.thisMonth.length > 0) return { list: f.thisMonth, label: tr(lang, 'इस महीने', 'is mahine') };
  if (f.lastMonth.length > 0) return { list: f.lastMonth, label: tr(lang, 'पिछले महीने', 'pichle mahine') };
  return { list: f.entries, label: tr(lang, 'अब तक', 'ab tak') };
}

// ---- Answers -------------------------------------------------------------------

function left(c: Ctx, lang: L): LocalReply {
  const { f } = c;
  const m = f.money;
  if (f.budget.budget > 0) {
    const days = daysLeftInMonth();
    if (f.budget.remaining >= 0) {
      return out(
        'left',
        tr(
          lang,
          `इस महीने आपके ${m(f.budget.budget)} के बजट में से ${m(f.budget.remaining)} बचे हैं। अब तक ${m(f.budget.spent)} खर्च हुए हैं (जो आपने दर्ज किया)।\n\nबचे ${days} दिनों के लिए यह लगभग ${m(f.budget.remaining / days)} रोज़ है।`,
          `Is mahine aapke ${m(f.budget.budget)} budget mein se ${m(f.budget.remaining)} bache hain. Ab tak ${m(f.budget.spent)} kharch hua hai (jo aapne track kiya).\n\nBache ${days} dinon ke liye ye roughly ${m(f.budget.remaining / days)} per day hai.`,
        ),
        'happy',
        { suggestions: q(lang, 'top', 'afford') },
      );
    }
    return out(
      'left',
      tr(
        lang,
        `आप इस महीने ${m(f.budget.budget)} के बजट से ${m(-f.budget.remaining)} ऊपर हैं। अब तक ${m(f.budget.spent)} खर्च हुए हैं।`,
        `Aap is mahine ${m(f.budget.budget)} budget se ${m(-f.budget.remaining)} upar ho. Ab tak ${m(f.budget.spent)} kharch hua hai.`,
      ),
      'concerned',
      { suggestions: q(lang, 'top', 'reduce'), offer: { intent: 'top-spending' } },
    );
  }
  if (f.income > 0 && f.thisMonth.length > 0) {
    const spent = sum(f.thisMonth);
    return out(
      'left',
      tr(
        lang,
        `इस महीने आपने ${m(spent)} खर्च दर्ज किया है। ${m(f.income)} की मासिक आय के हिसाब से लगभग ${m(f.income - spent)} बचते हैं।\n\nइसमें सिर्फ़ वही खर्च हैं जो आपने जोड़े या अपलोड किए, इसलिए असली रकम कम हो सकती है।`,
        `Is mahine aapne ${m(spent)} kharcha record kiya hai. ${m(f.income)} monthly income ke hisaab se roughly ${m(f.income - spent)} bachte hain.\n\nIsme sirf wahi kharche hain jo aapne add ya upload kiye, to asli amount kam ho sakta hai.`,
      ),
      f.income - spent >= 0 ? 'talking' : 'concerned',
      { suggestions: q(lang, 'top'), actions: [A.budget(lang)] },
    );
  }
  if (f.income > 0 && f.s.outgoing > 0) {
    return out(
      'left',
      tr(
        lang,
        `आपके अनुमान के हिसाब से खर्च, कर्ज़ और ज़िम्मेदारियों के बाद हर महीने ${m(f.income - f.s.outgoing)} बचते हैं।\n\nइस महीने का कोई खर्च अभी दर्ज नहीं है, इसलिए अभी असल में कितना बचा है यह नहीं बता सकता।`,
        `Aapke estimates ke hisaab se kharche, loan aur commitments ke baad har mahine ${m(f.income - f.s.outgoing)} bachte hain.\n\nIs mahine ka koi kharcha abhi track nahi hua, isliye abhi actual mein kitna bacha hai ye nahi bata sakta.`,
      ),
      'talking',
      { actions: [A.expense(lang), A.upload(lang)] },
    );
  }
  return out(
    'left',
    tr(lang, 'मुझे अभी आपकी आय नहीं पता। आप हर महीने लगभग कितना कमाते हैं?', 'Mujhe abhi aapki income nahi pata. Aap har mahine roughly kitna kamaate ho?'),
    'listening',
    { pending: { intent: 'left', need: 'amount' }, actions: [A.income(lang)] },
  );
}

function topSpending(c: Ctx, lang: L): LocalReply {
  const { f } = c;
  const m = f.money;
  const { list, label } = entriesFor(c, lang);
  if (list.length > 0) {
    const total = sum(list);
    const lines = totalsByCategory(list)
      .slice(0, 3)
      .map((x, i) => `${i + 1}. ${cat(lang, x.id)}: ${m(x.total)} (${pct(x.total / total)})`);
    return out(
      'top-spending',
      tr(lang, `${label} आपका पैसा यहाँ गया (कुल ${m(total)}):\n\n${lines.join('\n')}`, `${cap(label)} aapka paisa yahan gaya (total ${m(total)}):\n\n${lines.join('\n')}`),
      'talking',
      { suggestions: q(lang, 'reduce', 'subs') },
    );
  }
  const planned = f.s.expensesByCategory.filter((x) => x.amount > 0).sort((a, b) => b.amount - a.amount);
  if (planned.length > 0) {
    const lines = planned.slice(0, 3).map((x, i) => `${i + 1}. ${cat(lang, x.id)}: ${m(x.amount)} (${pct(x.amount / f.s.monthlyExpenses)})`);
    return out(
      'top-spending',
      tr(lang, `अभी कोई खर्च दर्ज नहीं है, पर आपके मासिक अनुमान के हिसाब से सबसे बड़े खर्च ये हैं:\n\n${lines.join('\n')}`, `Abhi koi kharcha track nahi hua, par aapke monthly estimates ke hisaab se sabse bade kharche ye hain:\n\n${lines.join('\n')}`),
      'talking',
      { suggestions: q(lang, 'reduce'), actions: [A.expense(lang), A.upload(lang)] },
    );
  }
  return out(
    'top-spending',
    tr(lang, 'मेरे पास अभी खर्च की कोई जानकारी नहीं है। कोई खर्च जोड़ें या स्टेटमेंट अपलोड करें।', 'Mere paas abhi kharche ki koi info nahi hai. Koi expense add karo ya statement upload karo.'),
    'listening',
    { actions: [A.expense(lang), A.upload(lang)] },
  );
}

function savePaycheck(c: Ctx, lang: L): LocalReply {
  const { f, amount, state } = c;
  const m = f.money;
  const pay = f.mainStream ? parseAmount(f.mainStream.amount) : (amount ?? state.told?.paycheck);
  if (!pay) {
    return out('save-paycheck', tr(lang, 'हर सैलरी में आपके हाथ में कितना आता है? रकम बताइए, मैं बचत का प्लान बना दूँगा।', 'Har salary mein haath mein kitna aata hai? Amount batao, main savings plan bana dunga.'), 'listening', {
      pending: { intent: 'save-paycheck', need: 'amount' },
    });
  }
  const target = pay * 0.2;
  const perMonth = f.mainStream ? (f.income / pay) || 1 : 1;
  const leftPerPay = f.income > 0 && f.s.outgoing > 0 ? (f.income - f.s.outgoing) / perMonth : null;
  if (leftPerPay === null) {
    return out('save-paycheck', tr(lang, `एक आम नियम है 20% बचाना, यानी ${m(pay)} में से ${m(target)}।\n\nमुझे अभी आपके खर्च नहीं पता, इसलिए यह जाँच नहीं सकता कि यह संभव है या नहीं।`, `Ek common rule hai 20% save karna, yaani ${m(pay)} mein se ${m(target)}.\n\nMujhe abhi aapke kharche nahi pata, isliye check nahi kar sakta ki ye possible hai ya nahi.`), 'talking', {
      actions: [A.expense(lang)],
    });
  }
  if (leftPerPay >= target) {
    return out('save-paycheck', tr(lang, `20% का लक्ष्य रखें: ${m(pay)} में से ${m(target)}। खर्चों के बाद हर सैलरी से लगभग ${m(leftPerPay)} बचते हैं, तो यह संभव है।`, `20% ka target rakho: ${m(pay)} mein se ${m(target)}. Kharchon ke baad har salary se roughly ${m(leftPerPay)} bachte hain, to ye possible hai.`), 'happy', {
      suggestions: q(lang, 'goals', 'health'),
    });
  }
  if (leftPerPay > 0) {
    return out('save-paycheck', tr(lang, `20% यानी ${m(target)} होगा, पर खर्चों के बाद सिर्फ़ ${m(leftPerPay)} बचते हैं। अभी ${m(leftPerPay * 0.8)} से शुरू करें और खर्च घटाते हुए बढ़ाएँ।`, `20% matlab ${m(target)} hoga, par kharchon ke baad sirf ${m(leftPerPay)} bachte hain. Abhi ${m(leftPerPay * 0.8)} se start karo aur kharcha kam karte hue badhao.`), 'talking', {
      suggestions: q(lang, 'reduce'),
      offer: { intent: 'reduce' },
    });
  }
  return out('save-paycheck', tr(lang, `अभी आपके खर्च (${m(f.s.outgoing)}) आपकी आय (${m(f.income)}) से ज़्यादा हैं, इसलिए बचत के लिए कुछ नहीं बचता। पहले खर्च कम करने के तरीके देखते हैं।`, `Abhi aapke kharche (${m(f.s.outgoing)}) aapki income (${m(f.income)}) se zyada hain, isliye save karne ko kuch nahi bachta. Pehle kharcha kam karne ke tareeke dekhte hain.`), 'concerned', {
    suggestions: q(lang, 'reduce'),
    offer: { intent: 'reduce' },
  });
}

function afford(c: Ctx, lang: L): LocalReply {
  const { f, amount } = c;
  const m = f.money;
  const room =
    f.budget.budget > 0
      ? { value: f.budget.remaining, what: tr(lang, 'इस महीने के बजट में बचे', 'is mahine ke budget mein bache') }
      : f.income > 0 && f.s.outgoing > 0
        ? { value: f.income - f.s.outgoing, what: tr(lang, 'हर महीने बचते हैं (अनुमान)', 'har mahine bachte hain (estimate)') }
        : null;
  if (!room) {
    return out('afford', tr(lang, 'इसका जवाब देने के लिए मुझे आपकी आय और खर्च चाहिए। Money टैब पर जोड़कर फिर पूछें।', 'Iska jawab dene ke liye mujhe aapki income aur kharche chahiye. Money tab pe add karke phir poochho.'), 'listening', {
      actions: [A.income(lang), A.expense(lang)],
    });
  }
  if (!amount) {
    return out('afford', tr(lang, `आपके पास ${m(room.value)} ${room.what}। आप कितना खर्च करने की सोच रहे हैं?`, `Aapke paas ${m(room.value)} ${room.what}. Kitna kharch karne ka soch rahe ho?`), room.value > 0 ? 'listening' : 'concerned', {
      pending: { intent: 'afford', need: 'amount' },
    });
  }
  if (amount <= room.value) {
    return out('afford', tr(lang, `हाँ, ${m(amount)} चल जाएगा। ${m(room.value)} ${room.what}, तो उसके बाद भी ${m(room.value - amount)} रहेंगे।`, `Haan, ${m(amount)} chal jayega. ${m(room.value)} ${room.what}, to uske baad bhi ${m(room.value - amount)} rahenge.`), amount / room.value > 0.6 ? 'talking' : 'happy', {
      suggestions: q(lang, 'save'),
    });
  }
  const surplus = f.income - f.s.outgoing;
  return out(
    'afford',
    tr(
      lang,
      `यह आपकी गुंजाइश से ज़्यादा है: ${m(Math.max(room.value, 0))} ${room.what}।${surplus > 0 ? ` हर महीने ${m(surplus)} बचाकर आप इसे लगभग ${months(lang, Math.ceil(amount / surplus))} में ले सकते हैं।` : ''}`,
      `Ye aapki capacity se zyada hai: ${m(Math.max(room.value, 0))} ${room.what}.${surplus > 0 ? ` Har mahine ${m(surplus)} bachakar aap ise roughly ${months(lang, Math.ceil(amount / surplus))} mein le sakte ho.` : ''}`,
    ),
    'concerned',
    { suggestions: q(lang, 'reduce') },
  );
}

function subscriptions(c: Ctx, lang: L): LocalReply {
  const { f, p, amount, state } = c;
  const m = f.money;
  const subs = recurringPayments(f.entries).filter((r) => r.category === 'subscriptions');
  if (subs.length > 0) {
    const total = subs.reduce((t, r) => t + r.amount, 0);
    const lines = subs.slice(0, 8).map((r) => `• ${r.name}: ${m(r.amount)}`);
    return out(
      'subscriptions',
      tr(lang, `आपके लेन-देन में ${subs.length} सब्सक्रिप्शन दिखे, लगभग ${m(total)} महीना (${m(total * 12)} साल):\n\n${lines.join('\n')}\n\nजो कम इस्तेमाल होता है, उसे बंद करने पर पैसे बचेंगे।`, `Aapke transactions mein ${subs.length} subscriptions dikhe, roughly ${m(total)} per month (${m(total * 12)} per year):\n\n${lines.join('\n')}\n\nJo kam use hota hai, use cancel karke paisa bachao.`),
      'talking',
      { suggestions: q(lang, 'reduce') },
    );
  }
  const value = parseAmount(p.expenses.subscriptions) || amount || state.told?.subscriptions;
  if (value) {
    return out('subscriptions', tr(lang, `आप सब्सक्रिप्शन पर लगभग ${m(value)} महीना खर्च करते हैं, यानी ${m(value * 12)} साल।\n\nअलग-अलग सब्सक्रिप्शन देखने के लिए स्टेटमेंट अपलोड करें।`, `Aap subscriptions pe roughly ${m(value)} per month kharch karte ho, yaani ${m(value * 12)} per year.\n\nAlag-alag subscriptions dekhne ke liye statement upload karo.`), 'talking', {
      actions: [A.upload(lang)],
    });
  }
  return out('subscriptions', tr(lang, 'मुझे अभी कोई सब्सक्रिप्शन नहीं दिखा। आप हर महीने इन पर लगभग कितना देते हैं?', 'Mujhe abhi koi subscription nahi dikha. Aap har mahine inpe roughly kitna dete ho?'), 'listening', {
    pending: { intent: 'subscriptions', need: 'amount' },
    actions: [A.upload(lang)],
  });
}

function reduce(c: Ctx, lang: L): LocalReply {
  const { f, category } = c;
  const m = f.money;
  const tracked = entriesFor(c, lang);
  const flexibleIds = ['shopping', 'entertainment', 'subscriptions', 'other', 'groceries', 'transport'];
  const source =
    tracked.list.length > 0
      ? totalsByCategory(tracked.list).map((x) => ({ id: x.id, amount: x.total }))
      : f.s.expensesByCategory.map((x) => ({ id: x.id as LedgerCategory, amount: x.amount }));
  const flexible = source
    .filter((x) => flexibleIds.includes(x.id) && x.amount > 0 && (!category || x.id === category))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3);
  if (flexible.length === 0) {
    return out('reduce', tr(lang, 'कटौती सुझाने के लिए अभी खर्च की पूरी जानकारी नहीं है। खर्च जोड़ें या स्टेटमेंट अपलोड करें।', 'Cuts suggest karne ke liye abhi kharche ki poori info nahi hai. Expenses add karo ya statement upload karo.'), 'listening', {
      actions: [A.expense(lang), A.upload(lang)],
    });
  }
  const trims = flexible.map((x) => ({ ...x, cut: x.amount * (x.id === 'subscriptions' ? 0.3 : 0.2) }));
  const total = trims.reduce((t, x) => t + x.cut, 0);
  const lines = trims.map((x) => `• ${cat(lang, x.id)}: ${m(x.amount)} → ${tr(lang, `${x.id === 'subscriptions' ? '30' : '20'}% कम करें = ${m(x.cut)}/महीना बचत`, `${x.id === 'subscriptions' ? '30' : '20'}% kam karo = ${m(x.cut)}/month bachat`)}`);
  return out(
    'reduce',
    tr(lang, `सबसे आसान कटौती यहाँ हो सकती है:\n\n${lines.join('\n')}\n\nकुल मिलाकर ${m(total)} महीना, यानी ${m(total * 12)} साल। ${cat(lang, trims[0].id)} का बजट सेट करने से यह टिकेगा।`, `Sabse easy cuts yahan ho sakte hain:\n\n${lines.join('\n')}\n\nTotal ${m(total)} per month, yaani ${m(total * 12)} per year. ${cat(lang, trims[0].id)} ka budget set karne se ye tikega.`),
    'talking',
    { actions: [A.budget(lang)], suggestions: q(lang, 'subs') },
  );
}

function commitments(c: Ctx, lang: L): LocalReply {
  const { f, p } = c;
  const m = f.money;
  const items = [
    { label: tr(lang, 'किराया / घर', 'Rent / ghar'), amount: parseAmount(p.expenses.housing) },
    { label: tr(lang, 'कर्ज़ की किस्तें', 'Loan EMI'), amount: f.s.debtRepayment },
    { label: tr(lang, 'अन्य ज़िम्मेदारियाँ', 'Other commitments'), amount: f.s.commitments },
    { label: tr(lang, 'बिल', 'Bills'), amount: parseAmount(p.expenses.utilities) },
    { label: tr(lang, 'सब्सक्रिप्शन', 'Subscriptions'), amount: parseAmount(p.expenses.subscriptions) },
  ]
    .filter((i) => i.amount > 0)
    .sort((a, b) => b.amount - a.amount);
  if (items.length === 0) {
    return out('commitments', tr(lang, 'आपने अभी किराया, बिल या EMI जैसी कोई तय रकम नहीं बताई है।', 'Aapne abhi rent, bills ya EMI jaisa koi fixed kharcha nahi bataya hai.'), 'listening', {});
  }
  const total = items.reduce((t, i) => t + i.amount, 0);
  return out(
    'commitments',
    tr(lang, `आपकी हर महीने की बड़ी ज़िम्मेदारियाँ:\n\n${items.map((i) => `• ${i.label}: ${m(i.amount)}`).join('\n')}\n\nकुल ${m(total)} महीना${f.income > 0 ? `, यानी आय का ${pct(total / f.income)}` : ''}।`, `Aapki har mahine ki badi commitments:\n\n${items.map((i) => `• ${i.label}: ${m(i.amount)}`).join('\n')}\n\nTotal ${m(total)} per month${f.income > 0 ? `, yaani income ka ${pct(total / f.income)}` : ''}.`),
    'talking',
    { suggestions: q(lang, 'over', 'reduce') },
  );
}

function overspending(c: Ctx, lang: L): LocalReply {
  const { f } = c;
  const m = f.money;
  if (!f.income) {
    return out('overspending', tr(lang, 'मुझे अभी आपकी आय नहीं पता। आप हर महीने कितना कमाते हैं?', 'Mujhe abhi aapki income nahi pata. Aap har mahine kitna kamaate ho?'), 'listening', {
      pending: { intent: 'overspending', need: 'amount' },
    });
  }
  if (f.s.outgoing <= 0 && f.thisMonth.length === 0) {
    return out('overspending', tr(lang, 'मुझे अभी आपके खर्च नहीं पता। खर्च जोड़ें या स्टेटमेंट अपलोड करें।', 'Mujhe abhi aapke kharche nahi pata. Expenses add karo ya statement upload karo.'), 'listening', {
      actions: [A.expense(lang), A.upload(lang)],
    });
  }
  const diff = f.income - f.s.outgoing;
  const parts: string[] = [];
  if (f.s.outgoing > 0) {
    parts.push(
      diff >= 0
        ? tr(lang, `नहीं। आपके अनुमान से हर महीने ${m(f.s.outgoing)} जाते हैं और ${m(f.income)} आते हैं, यानी ${m(diff)} बचते हैं।`, `Nahi. Aapke estimates se har mahine ${m(f.s.outgoing)} jaate hain aur ${m(f.income)} aate hain, yaani ${m(diff)} bachte hain.`)
        : tr(lang, `हाँ। हर महीने ${m(f.s.outgoing)} जाते हैं पर सिर्फ़ ${m(f.income)} आते हैं: कमाई से ${m(-diff)} ज़्यादा।`, `Haan. Har mahine ${m(f.s.outgoing)} jaate hain par sirf ${m(f.income)} aate hain: kamai se ${m(-diff)} zyada.`),
    );
  }
  if (f.thisMonth.length > 0) {
    const spent = sum(f.thisMonth);
    parts.push(tr(lang, `इस महीने अब तक ${m(spent)} खर्च दर्ज है (आय का ${pct(spent / f.income)})।`, `Is mahine ab tak ${m(spent)} kharcha record hua hai (income ka ${pct(spent / f.income)}).`));
  }
  const bad = diff < 0;
  return out('overspending', parts.join('\n\n'), bad ? 'concerned' : 'happy', { suggestions: q(lang, bad ? 'reduce' : 'save') });
}

function income(c: Ctx, lang: L): LocalReply {
  const { f, p } = c;
  const m = f.money;
  if (!f.income) return out('income', tr(lang, 'आपने अभी कोई आय नहीं जोड़ी है।', 'Aapne abhi koi income add nahi ki hai.'), 'listening', { actions: [A.income(lang)] });
  const lines = p.incomes.map((s) => `• ${s.name}: ${m(parseAmount(s.amount))}`);
  return out('income', tr(lang, `आपकी आय लगभग ${m(f.income)} महीना है${lines.length ? `:\n\n${lines.join('\n')}` : '।'}`, `Aapki income roughly ${m(f.income)} per month hai${lines.length ? `:\n\n${lines.join('\n')}` : '.'}`), 'talking', {
    suggestions: q(lang, 'save'),
  });
}

function savings(c: Ctx, lang: L): LocalReply {
  const { f } = c;
  const m = f.money;
  const cover = f.s.outgoing > 0 ? f.s.savings / f.s.outgoing : null;
  const surplus = f.income - f.s.outgoing;
  return out(
    'savings',
    tr(
      lang,
      `आपके पास ${m(f.s.savings)} की बचत है।${cover !== null ? ` यह लगभग ${cover.toFixed(1)} महीने के खर्च के बराबर है; 3 महीने (${m(f.s.outgoing * 3)}) का सेफ्टी फंड अच्छा माना जाता है।` : ''}${surplus > 0 && f.income > 0 ? `\n\nहर महीने लगभग ${m(surplus)} बचते हैं जो बचत में जा सकते हैं।` : ''}`,
      `Aapke paas ${m(f.s.savings)} ki savings hai.${cover !== null ? ` Ye roughly ${cover.toFixed(1)} mahine ke kharche ke barabar hai; 3 mahine (${m(f.s.outgoing * 3)}) ka safety fund achha maana jaata hai.` : ''}${surplus > 0 && f.income > 0 ? `\n\nHar mahine roughly ${m(surplus)} bachte hain jo savings mein ja sakte hain.` : ''}`,
    ),
    cover !== null && cover >= 3 ? 'happy' : 'talking',
    { suggestions: q(lang, 'save', 'goals') },
  );
}

function goals(c: Ctx, lang: L): LocalReply {
  const { f, p } = c;
  const m = f.money;
  if (p.savingsGoals.length === 0) {
    return out('goals', tr(lang, 'आपका अभी कोई बचत लक्ष्य नहीं है। एक बनाएँ?', 'Aapka abhi koi savings goal nahi hai. Ek banayein?'), 'listening', { actions: [A.goals(lang)] });
  }
  const surplus = f.income - f.s.outgoing;
  const lines = p.savingsGoals.map((g) => {
    const target = parseAmount(g.target);
    const saved = parseAmount(g.saved);
    if (saved >= target) return `• ${g.emoji} ${g.name}: ${tr(lang, 'पूरा हुआ!', 'poora ho gaya!')} (${m(saved)})`;
    const eta = surplus > 0 ? tr(lang, `, अभी की बचत से लगभग ${months(lang, Math.ceil((target - saved) / surplus))}`, `, abhi ki bachat se roughly ${months(lang, Math.ceil((target - saved) / surplus))}`) : '';
    return `• ${g.emoji} ${g.name}: ${m(saved)} / ${m(target)} (${pct(saved / target)})${eta}`;
  });
  return out('goals', tr(lang, `आपके लक्ष्य:\n\n${lines.join('\n')}`, `Aapke goals:\n\n${lines.join('\n')}`), 'talking', { actions: [A.goals(lang)] });
}

function debt(c: Ctx, lang: L): LocalReply {
  const { f } = c;
  const m = f.money;
  if (f.s.debt <= 0) return out('debt', tr(lang, 'आपने कोई कर्ज़ नहीं बताया है।', 'Aapne koi loan nahi bataya hai.'), 'happy', {});
  const payoff = f.s.debtRepayment > 0 ? Math.ceil(f.s.debt / f.s.debtRepayment) : null;
  return out(
    'debt',
    tr(
      lang,
      `आप पर ${m(f.s.debt)} का कर्ज़ है और हर महीने ${m(f.s.debtRepayment)} चुकाते हैं।${payoff ? ` इस रफ़्तार से लगभग ${months(lang, payoff)} में कर्ज़ खत्म होगा (ब्याज को छोड़कर)।` : ''}\n\nसबसे ज़्यादा ब्याज वाला कर्ज़ पहले चुकाने से सबसे ज़्यादा बचत होती है।`,
      `Aap pe ${m(f.s.debt)} ka loan hai aur har mahine ${m(f.s.debtRepayment)} chukate ho.${payoff ? ` Is speed se roughly ${months(lang, payoff)} mein loan khatam hoga (interest chhodkar).` : ''}\n\nSabse zyada interest wala loan pehle chukane se sabse zyada bachat hoti hai.`,
    ),
    f.income > 0 && f.s.debtRepayment / f.income > 0.36 ? 'concerned' : 'talking',
    {},
  );
}

function category(c: Ctx, lang: L): LocalReply {
  const { f, p } = c;
  const m = f.money;
  if (!c.category) return topSpending(c, lang);
  const name = cat(lang, c.category);
  const { list, label } = entriesFor(c, lang);
  const spent = sum(list.filter((e) => e.category === c.category));
  const planned = c.category === 'debt' ? f.s.debtRepayment : parseAmount(p.expenses[c.category as keyof typeof p.expenses] ?? '');
  const parts: string[] = [];
  if (list.length > 0) parts.push(tr(lang, `${label} ${name} पर ${m(spent)} खर्च हुए।`, `${cap(label)} ${name} pe ${m(spent)} kharch hua.`));
  if (planned > 0) parts.push(tr(lang, `आपका आम अनुमान ${m(planned)} महीना है।`, `Aapka usual estimate ${m(planned)} per month hai.`));
  if (parts.length === 0) {
    return out('category', tr(lang, `${name} पर अभी कोई खर्च दर्ज नहीं है।`, `${name} pe abhi koi kharcha record nahi hai.`), 'listening', { actions: [A.expense(lang)] });
  }
  return out('category', parts.join(' '), 'talking', { suggestions: q(lang, 'reduce') });
}

function health(c: Ctx, lang: L): LocalReply {
  const h = healthScore(c.p);
  if (!h) {
    return out('health', tr(lang, 'स्कोर निकालने के लिए पहले अपनी आय जोड़ें।', 'Score nikalne ke liye pehle apni income add karo.'), 'listening', { actions: [A.income(lang)] });
  }
  const lines = h.factors.map((x) => `• ${FACTORS[x.id][lang]}: ${x.score}/100`);
  const weakest = [...h.factors].sort((a, b) => a.score - b.score)[0];
  return out(
    'health',
    tr(
      lang,
      `आपका फाइनेंशियल हेल्थ स्कोर ${h.score}/100 है (${GRADES[h.grade].hi})।\n\n${lines.join('\n')}\n\nसबसे ज़्यादा सुधार "${FACTORS[weakest.id].hi}" में हो सकता है। यह एक अनुमान है, क्रेडिट स्कोर नहीं।`,
      `Aapka financial health score ${h.score}/100 hai (${GRADES[h.grade].hinglish}).\n\n${lines.join('\n')}\n\nSabse zyada improvement "${FACTORS[weakest.id].hinglish}" mein ho sakta hai. Ye ek estimate hai, credit score nahi.`,
    ),
    h.score >= 60 ? 'happy' : 'talking',
    { suggestions: q(lang, 'reduce', 'save'), actions: [{ label: tr(lang, 'पूरा विवरण देखें', 'Poori details dekho'), href: '/insights' }] },
  );
}

function simulateAnswer(c: Ctx, lang: L, horizon: number): LocalReply {
  const { f, p, amount } = c;
  const m = f.money;
  const monthly = amount ?? Math.max(0, Math.round(f.s.leftOver));
  if (monthly <= 0) {
    return out('simulate', tr(lang, 'हर महीने कितना बचाने की सोच रहे हैं? जैसे: "अगर मैं हर महीने 5000 बचाऊँ"।', 'Har mahine kitna save karne ka soch rahe ho? Jaise: "agar main har mahine 5000 bachau".'), 'listening', {
      pending: { intent: 'simulate', need: 'amount' },
    });
  }
  const sim = simulate(p, { monthly, cut: 0, annualReturn: 0, months: horizon });
  const goalLines = sim.goals.map((g) => `• ${g.emoji} ${g.name}: ${g.month ? tr(lang, `लगभग ${formatDuration(g.month)} में`, `roughly ${formatDuration(g.month)} mein`) : '—'}`);
  return out(
    'simulate',
    tr(
      lang,
      `अगर आप हर महीने ${m(monthly)} बचाएँ, तो ${months(lang, horizon)} में आपके पास लगभग ${m(sim.end)} होंगे (अभी की ${m(f.s.savings)} बचत मिलाकर, बिना ब्याज के)।${goalLines.length ? `\n\n${goalLines.join('\n')}` : ''}\n\nInsights टैब पर सिम्युलेटर में ब्याज और खर्च में कटौती भी आज़माएँ।`,
      `Agar aap har mahine ${m(monthly)} save karo, to ${months(lang, horizon)} mein aapke paas roughly ${m(sim.end)} honge (abhi ki ${m(f.s.savings)} savings milakar, bina interest ke).${goalLines.length ? `\n\n${goalLines.join('\n')}` : ''}\n\nInsights tab pe simulator mein interest aur kharche mein cut bhi try karo.`,
    ),
    'excited',
    { actions: [A.insights(lang)] },
  );
}

/** Patterns: a few short observations from the same figures as the English insights. */
function patterns(c: Ctx, lang: L): LocalReply {
  const { f } = c;
  const m = f.money;
  const notes: string[] = [];
  const largest = [...f.s.expensesByCategory].sort((a, b) => b.amount - a.amount)[0];
  if (largest && largest.amount > 0) notes.push(tr(lang, `सबसे बड़ा मासिक खर्च ${cat(lang, largest.id)} है: ${m(largest.amount)}।`, `Sabse bada monthly kharcha ${cat(lang, largest.id)} hai: ${m(largest.amount)}.`));
  if (f.income > 0 && f.s.leftOver < 0) notes.push(tr(lang, `आप कमाई से ${m(-f.s.leftOver)} ज़्यादा खर्च कर रहे हैं।`, `Aap kamai se ${m(-f.s.leftOver)} zyada kharch kar rahe ho.`));
  if (f.s.outgoing > 0 && f.s.savings < f.s.outgoing * 3) notes.push(tr(lang, `बचत ${(f.s.savings / f.s.outgoing).toFixed(1)} महीने के खर्च के बराबर है; 3 महीने का लक्ष्य रखें।`, `Savings ${(f.s.savings / f.s.outgoing).toFixed(1)} mahine ke kharche ke barabar hai; 3 mahine ka target rakho.`));
  const subs = recurringPayments(f.entries).filter((r) => r.category === 'subscriptions');
  if (subs.length >= 2) notes.push(tr(lang, `${subs.length} सब्सक्रिप्शन चल रहे हैं, लगभग ${m(subs.reduce((t, r) => t + r.amount, 0))} महीना।`, `${subs.length} subscriptions chal rahe hain, roughly ${m(subs.reduce((t, r) => t + r.amount, 0))} per month.`));
  const over = f.budget.categories.filter((x) => x.budget > 0 && x.spent > x.budget);
  if (over.length) notes.push(tr(lang, `इस महीने बजट से ऊपर: ${over.map((x) => cat(lang, x.id as LedgerCategory)).join(', ')}।`, `Is mahine budget se upar: ${over.map((x) => cat(lang, x.id as LedgerCategory)).join(', ')}.`));
  if (f.income > 0 && f.s.leftOver > 0 && notes.length < 3) notes.push(tr(lang, `खर्च के बाद हर महीने ${m(f.s.leftOver)} बचते हैं।`, `Kharche ke baad har mahine ${m(f.s.leftOver)} bachte hain.`));
  if (notes.length === 0) {
    return out('patterns', tr(lang, 'पैटर्न देखने के लिए थोड़ी और जानकारी चाहिए। खर्च जोड़ें या स्टेटमेंट अपलोड करें।', 'Patterns dekhne ke liye thodi aur info chahiye. Expenses add karo ya statement upload karo.'), 'listening', {
      actions: [A.expense(lang), A.upload(lang)],
    });
  }
  return out('patterns', tr(lang, `आपके नंबरों में मैंने यह देखा:\n\n${notes.map((n) => `• ${n}`).join('\n')}`, `Aapke numbers mein maine ye dekha:\n\n${notes.map((n) => `• ${n}`).join('\n')}`), 'talking', {
    suggestions: q(lang, 'reduce', 'health'),
  });
}

function overview(c: Ctx, lang: L): LocalReply {
  const { f } = c;
  const m = f.money;
  const surplus = f.income - f.s.outgoing;
  const h = healthScore(c.p);
  const lines = [
    f.income ? tr(lang, `• आय: ${m(f.income)} महीना`, `• Income: ${m(f.income)} per month`) : tr(lang, '• आय: अभी नहीं जोड़ी', '• Income: abhi add nahi ki'),
    f.s.outgoing ? tr(lang, `• खर्च: ${m(f.s.outgoing)} महीना (अनुमान)`, `• Kharcha: ${m(f.s.outgoing)} per month (estimate)`) : null,
    f.income && f.s.outgoing ? tr(lang, `• बचत की गुंजाइश: ${m(surplus)}`, `• Bachat ki gunjaish: ${m(surplus)}`) : null,
    tr(lang, `• बचत: ${m(f.s.savings)}`, `• Savings: ${m(f.s.savings)}`),
    f.s.debt > 0 ? tr(lang, `• कर्ज़: ${m(f.s.debt)}`, `• Loan: ${m(f.s.debt)}`) : null,
    h ? tr(lang, `• हेल्थ स्कोर: ${h.score}/100 (${GRADES[gradeFor(h.score)].hi})`, `• Health score: ${h.score}/100 (${GRADES[gradeFor(h.score)].hinglish})`) : null,
  ].filter(Boolean);
  return out('overview', tr(lang, `अभी आपकी तस्वीर:\n\n${lines.join('\n')}`, `Abhi aapki picture:\n\n${lines.join('\n')}`), surplus < 0 ? 'concerned' : 'happy', {
    suggestions: q(lang, 'reduce', 'health'),
  });
}

// ---- Small talk ------------------------------------------------------------------

export const smallTalk = {
  greeting: (lang: L, name: string, topic?: string) =>
    tr(
      lang,
      `नमस्ते ${name}! ${topic ? `पिछली बार हमने ${topic} पर बात की थी। उसे आगे बढ़ाएँ या कुछ नया पूछें?` : 'आज पैसों के बारे में क्या जानना चाहेंगे?'}`,
      `Hi ${name}! ${topic ? `Last time humne ${topic} pe baat ki thi. Wahi continue karein ya kuch naya poochho?` : 'Aaj paison ke baare mein kya jaanna hai?'}`,
    ),
  thanks: (lang: L) => tr(lang, 'कभी भी पूछिए! कुछ बदले तो बताइए।', 'Kabhi bhi poochho! Kuch change ho to batana.'),
  no: (lang: L) => tr(lang, 'कोई बात नहीं। और क्या जानना चाहेंगे?', 'Koi baat nahi. Aur kya jaanna hai?'),
  help: (lang: L) =>
    tr(
      lang,
      `मैं आपकी प्रोफ़ाइल और लेन-देन से आपके पैसों के सवालों का जवाब देता हूँ। जैसे:\n\n• ${Q.left.hi}\n• ${Q.top.hi}\n• ${Q.afford.hi}\n• ${Q.subs.hi}\n• ${Q.health.hi}\n• अगर मैं हर महीने 5000 बचाऊँ तो?`,
      `Main aapki profile aur transactions se paison ke sawaalon ka jawab deta hoon. Jaise:\n\n• ${Q.left.hinglish}\n• ${Q.top.hinglish}\n• ${Q.afford.hinglish}\n• ${Q.subs.hinglish}\n• ${Q.health.hinglish}\n• Agar main har mahine 5000 bachau to?`,
    ),
  unknown: (lang: L, topic?: string) =>
    tr(
      lang,
      `मैं ठीक से समझ नहीं पाया। मैं आय, खर्च, बजट, बचत, लक्ष्य और कर्ज़ में मदद कर सकता हूँ।${topic ? ` क्या आप ${topic} के बारे में पूछ रहे थे?` : ''}`,
      `Main theek se samajh nahi paaya. Main income, kharche, budget, savings, goals aur loan mein help kar sakta hoon.${topic ? ` Kya aap ${topic} ke baare mein pooch rahe the?` : ''}`,
    ),
  memoryEmpty: (lang: L) => tr(lang, 'यह हमारी पहली बातचीत है!', 'Ye hamari pehli baatcheet hai!'),
  memory: (lang: L, items: string) =>
    tr(lang, `हाल में हमने इन पर बात की:\n\n${items}\n\nइनमें से कोई भी बातचीत सूची से दोबारा खोल सकते हैं।`, `Haal mein humne in pe baat ki:\n\n${items}\n\nInme se koi bhi conversation list se dobara khol sakte ho.`),
  suggestions: (lang: L) => q(lang, 'left', 'top', 'health'),
  logged: (lang: L, amount: string, what: string, day: string) =>
    tr(lang, `समझ गया: ${day} ${what} पर ${amount}। नीचे बटन से इसे अपने खर्चों में जोड़ें।`, `Samajh gaya: ${day} ${what} pe ${amount}. Neeche button se ise apne expenses mein add karo.`),
  addButton: (lang: L) => tr(lang, 'खर्च में जोड़ें', 'Expense mein add karo'),
};

export const TOPIC_NAMES_I18N: Partial<Record<Intent, { hi: string; hinglish: string }>> = {
  left: { hi: 'इस महीने बचे पैसे', hinglish: 'is mahine bache paise' },
  'top-spending': { hi: 'आपका पैसा कहाँ जाता है', hinglish: 'aapka paisa kahan jaata hai' },
  'save-paycheck': { hi: 'सैलरी से बचत', hinglish: 'salary se bachat' },
  afford: { hi: 'कुछ खरीद पाने', hinglish: 'kuch afford karne' },
  subscriptions: { hi: 'सब्सक्रिप्शन', hinglish: 'subscriptions' },
  reduce: { hi: 'खर्च कम करने', hinglish: 'kharcha kam karne' },
  commitments: { hi: 'तय खर्चों', hinglish: 'fixed kharchon' },
  overspending: { hi: 'आय बनाम खर्च', hinglish: 'income vs kharcha' },
  income: { hi: 'आपकी आय', hinglish: 'aapki income' },
  savings: { hi: 'आपकी बचत', hinglish: 'aapki savings' },
  goals: { hi: 'आपके लक्ष्य', hinglish: 'aapke goals' },
  debt: { hi: 'आपका कर्ज़', hinglish: 'aapka loan' },
  health: { hi: 'हेल्थ स्कोर', hinglish: 'health score' },
  simulate: { hi: 'बचत का अनुमान', hinglish: 'savings simulation' },
};

export const LOCAL_HANDLERS: Partial<Record<Intent, (c: Ctx, lang: L, horizon: number) => LocalReply>> = {
  left,
  'top-spending': topSpending,
  'save-paycheck': savePaycheck,
  afford,
  subscriptions,
  reduce,
  commitments,
  overspending,
  income,
  savings,
  goals,
  debt,
  category,
  overview,
  patterns,
  health,
  simulate: simulateAnswer,
};
