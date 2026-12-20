import type { NemoLanguage } from '@/features/finance/profile';

/** The language of one reply. */
export type Lang = 'en' | 'hi' | 'hinglish';

const DEVANAGARI = /[\u0900-\u097F]/;

/**
 * Common Hinglish words (Hindi in Latin letters). Two or more, or one strong
 * money word, means the message is Hinglish rather than English.
 */
const HINGLISH_STRONG =
  /\b(kitna|kitni|kitne|kharcha|kharche|kharch|paisa|paise|paisay|bacha|bachi|bache|bachat|bachao|bachaun|bachau|kamai|kamaata|kamata|kamati|aamdani|karz|karza|udhaar|udhar|mahina|mahine|kaise|kahan|kaha|batao|bataiye|bataye|chahiye|sakta|sakti|sakte|zyada|jyada|namaste|shukriya|dhanyavaad|haan|nahi|nahin)\b/i;
const HINGLISH_WEAK =
  /\b(kya|hai|hain|mera|meri|mere|mujhe|maine|hum|kar|karu|karun|karo|raha|rahi|rahe|tha|thi|se|ko|ka|ki|ke|aur|bhi|abhi|kab|kyun|kyu|accha|acha|theek|thik|yaar|bhai|kuch|sab|sabse|toh|wala|wali)\b/gi;

/** Which language a single message is written in. */
export function detectLang(text: string): Lang {
  if (DEVANAGARI.test(text)) return 'hi';
  if (HINGLISH_STRONG.test(text)) return 'hinglish';
  const weak = text.match(HINGLISH_WEAK)?.length ?? 0;
  return weak >= 2 ? 'hinglish' : 'en';
}

/**
 * The language to answer in: the user's setting, or (on "auto") the language
 * of the message. Very short messages like "yes" or "ok" keep the last language.
 */
export function replyLang(setting: NemoLanguage | undefined, text: string, previous?: Lang): Lang {
  if (setting && setting !== 'auto') return setting;
  const detected = detectLang(text);
  if (detected === 'en' && previous && previous !== 'en' && text.trim().split(/\s+/).length <= 3) return previous;
  return detected;
}

/** Pick the text for a language. */
export const pick = (lang: Lang, t: { en: string; hi: string; hinglish: string }) => t[lang];
