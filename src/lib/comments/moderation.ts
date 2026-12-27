// Server-side moderation helper for anonymous game comments (AdSense UGC hygiene).
// Rejects English & Korean profanity, hate/slur language, adult/gambling spam, and
// URL/obfuscated spam patterns before D1 persistence — pure, deterministic, zero-PII.

export type ModerationReason =
  | 'url_spam'
  | 'profanity'
  | 'hate_speech'
  | 'adult_gambling_spam'

export type ModerationResult =
  | { allowed: true }
  | { allowed: false; reason: ModerationReason; message: string }

const FRIENDLY_MESSAGES: Record<ModerationReason, string> = {
  url_spam: 'Links and promotional spam are not allowed in comments.',
  profanity: 'Please keep comments friendly — profanity is not allowed.',
  hate_speech: 'Hate speech and slurs are not allowed in comments.',
  adult_gambling_spam: 'Adult, gambling, or promotional spam is not allowed in comments.',
}

// Common obfuscation & leetspeak normalization for Latin checks.
const LEET_MAP: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  '$': 's',
  '!': 'i',
  '*': '',
}

function normalizeLatin(input: string): string {
  const lowered = input.normalize('NFKC').toLowerCase()
  let mapped = ''
  for (const ch of lowered) {
    mapped += ch in LEET_MAP ? LEET_MAP[ch] : ch
  }
  // Collapse 3+ repeated letters (e.g. "fuuuuck" -> "fuuck") while preserving legitimate double letters
  return mapped.replace(/([a-z])\1{2,}/g, '$1$1')
}

// Strip spaces & punctuation between Hangul characters to catch obfuscations like "시.발" or "씨 발".
function compactKorean(input: string): string {
  return input
    .normalize('NFKC')
    .replace(/[\s._\-/\\|~`!@#$%^&*()+=[\]{};:'",<>?0-9]+/g, '')
}

// URL & obfuscated spam patterns (bare domains, shorteners, obfuscated "dot com", messaging spam).
const URL_SPAM_PATTERNS: RegExp[] = [
  /(?:https?:\/\/|www\.)/i,
  /\b(?:[a-z0-9-]+\.)+(?:com|net|org|io|gg|me|xyz|top|vip|site|shop|click|link|info|biz|ru|cn|kr|co|tv|cc|ly|to|app|bet|casino|xxx|adult)\b/i,
  /\b(?:dot|\[\.\s*\]|\(\s*dot\s*\)|\[\s*dot\s*\])\s*(?:com|net|org|io|gg|me|xyz|kr|co|bet|casino)\b/i,
  /\bh\s*t\s*t\s*p\s*s?\s*:/i,
  /\b(?:t\.me|wa\.me|bit\.ly|tinyurl\.com|discord\.gg|telegram\s*@|whatsapp\s*\+?\d)\b/i,
  /\b(?:buy\s+followers|crypto\s+giveaway|free\s+money\s+now|click\s+my\s+profile|dm\s+for\s+(?:promo|crypto|cash))\b/i,
]

// English hate speech & slurs (word-boundary matched on normalized text).
const ENGLISH_HATE_PATTERNS: RegExp[] = [
  /\bnigg(?:er|a)s?\b/i,
  /\bfagg?ots?\b/i,
  /\bkikes?\b/i,
  /\bchinks?\b/i,
  /\bspics?\b/i,
  /\bretards?(?:ed)?\b/i,
  /\btrann(?:y|ies)\b/i,
  /\b(?:neo-?nazi|heil\s+hitler|kill\s+yourself|\bkys\b)\b/i,
]

// Korean hate speech & slurs (checked against raw & compacted Hangul).
const KOREAN_HATE_PATTERNS: RegExp[] = [
  /한남충|김치녀|된장녀|틀딱|급식충|맘충|일베충|느금마|니애미|니애비|패드립/,
]

// English profanity (word-boundary matched to avoid false positives on words like "classic", "pass", "assassin", "grass", "hello", "shell", "shift").
const ENGLISH_PROFANITY_PATTERNS: RegExp[] = [
  /\b(?:mother)?f+u+c+k+(?:er|ers|ing|ed|s)?\b/i,
  /\bf[\W_]*u[\W_]*c[\W_]*k\b/i,
  /\bf[*_@#\-]c+k+(?:er|ers|ing|ed|s)?\b/i,
  /\bfuk+(?:ing|ed|er|s)?\b/i,
  /\bsh+i+t+(?:ty|ting|head|s)?\b/i,
  /\bsh[*_@#\-]t+(?:ty|s)?\b/i,
  /\bb+i+t+c+h+(?:es|ing|y)?\b/i,
  /\bb[*_@#\-]t+c+h+(?:es|y)?\b/i,
  /\ba+s+s+h+o+l+e+s?\b/i,
  /\bc+u+n+t+s?\b/i,
  /\bd+i+c+k+h+e+a+d+s?\b/i,
  /\bc+o+c+k+s+u+c+k+(?:er|ers|ing)?\b/i,
  /\bwh+o+r+e+s?\b/i,
  /\bsl+u+t+s?\b/i,
  /\bbastard+s?\b/i,
]

// Korean profanity (checked against raw & compacted Hangul).
const KOREAN_PROFANITY_PATTERNS: RegExp[] = [
  /씨발|시발|씨팔|시팔|씨바|시바새|개새끼|개새키|개색기|개색히|병신|븅신|지랄|존나|졸라게|미친놈|미친년|창녀|걸레년|걸레새끼|닥쳐|엿먹어|좆같|좆까|좆되|보지빨|자지빨|썅년|썅놈/,
  /(?:^|[\s.,!?])(?:ㅅㅂ|ㅆㅂ|ㅂㅅ|ㅈㄹ|ㅈㄴ|ㄲㅈ)(?:$|[\s.,!?])/,
]

// Adult & gambling spam (English & Korean). Avoids blocking benign card/board game terms like "poker" or "dice" alone.
const ADULT_GAMBLING_SPAM_PATTERNS: RegExp[] = [
  /\b(?:porn(?:hub|o)?|xxx|onlyfans|camgirl|webcam\s+girls?|live\s+sex|nude\s+pics?|escort\s+service|viagra|cialis)\b/i,
  /\b(?:online\s+casino|free\s+casino|casino\s+bonus|slot\s+bonus|sportsbook|betting\s+site|gambling\s+site|poker\s+bonus|jackpot\s+bonus)\b/i,
  /카지노|바카라|토토사이트|사설토토|사다리토토|먹튀검증|먹튀사이트|배팅사이트|홀덤사이트|성인방송|성인사이트|출장마사지|조건만남|무료야동|야동사이트|야설|섹스파트너/,
]

function matchesAny(text: string, patterns: readonly RegExp[]): boolean {
  return patterns.some((re) => re.test(text))
}

function checkField(raw: string): ModerationReason | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  const normalized = normalizeLatin(trimmed)
  const compactedKo = compactKorean(trimmed)

  if (matchesAny(trimmed, URL_SPAM_PATTERNS) || matchesAny(normalized, URL_SPAM_PATTERNS)) {
    return 'url_spam'
  }

  if (
    matchesAny(trimmed, ENGLISH_HATE_PATTERNS) ||
    matchesAny(normalized, ENGLISH_HATE_PATTERNS) ||
    matchesAny(trimmed, KOREAN_HATE_PATTERNS) ||
    matchesAny(compactedKo, KOREAN_HATE_PATTERNS)
  ) {
    return 'hate_speech'
  }

  if (
    matchesAny(trimmed, ADULT_GAMBLING_SPAM_PATTERNS) ||
    matchesAny(normalized, ADULT_GAMBLING_SPAM_PATTERNS) ||
    matchesAny(compactedKo, ADULT_GAMBLING_SPAM_PATTERNS)
  ) {
    return 'adult_gambling_spam'
  }

  if (
    matchesAny(trimmed, ENGLISH_PROFANITY_PATTERNS) ||
    matchesAny(normalized, ENGLISH_PROFANITY_PATTERNS) ||
    matchesAny(trimmed, KOREAN_PROFANITY_PATTERNS) ||
    matchesAny(compactedKo, KOREAN_PROFANITY_PATTERNS)
  ) {
    return 'profanity'
  }

  return null
}

/**
 * Evaluates both comment author name and comment body prior to persistence.
 * Returns `{ allowed: true }` for clean messages or a structured rejection with a friendly message.
 */
export function moderateComment(input: { name?: string; text: string }): ModerationResult {
  const nameHit = input.name ? checkField(input.name) : null
  if (nameHit) {
    return { allowed: false, reason: nameHit, message: FRIENDLY_MESSAGES[nameHit] }
  }

  const textHit = checkField(input.text)
  if (textHit) {
    return { allowed: false, reason: textHit, message: FRIENDLY_MESSAGES[textHit] }
  }

  return { allowed: true }
}
