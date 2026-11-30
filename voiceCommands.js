/**
 * Pure voice-command matcher for SunLo (Phase P, R2).
 * Only matches when the ENTIRE utterance is a recognized command.
 */

const PRECOMPOSED_NUKTA_MAP = {
  '\u0958': 'क',
  '\u0959': 'ख',
  '\u095A': 'ग',
  '\u095B': 'ज',
  '\u095C': 'ड',
  '\u095D': 'ढ',
  '\u095E': 'फ',
  '\u095F': 'य'
};

const COMMAND_LISTS = {
  yes: [
    'haan', 'ha', 'haanji', 'haan ji', 'ji haan', 'yes', 'yeah', 'theek hai', 'sahi hai',
    'हां', 'हा', 'हांजी', 'हां जी', 'जी हां', 'यस', 'येस', 'ठीक है', 'सही है'
  ],
  no: [
    'nahi', 'nahin', 'nahi ji', 'no', 'galat',
    'नहीं', 'नही', 'नहीं जी', 'नो', 'गलत'
  ],
  skip: [
    'skip', 'skipp', 'chhodo', 'chhod do', 'agla', 'next',
    'स्किप', 'स्कीप', 'स्किप्', 'छोडो', 'छोड दो', 'अगला', 'नेक्स्ट'
  ],
  slow: [
    'dheere boliye', 'dheere bolo', 'slowly',
    'धीरे बोलिए', 'धीरे बोलो'
  ],
  repeat: [
    'dobara', 'phir se', 'repeat',
    'दोबारा', 'फिर से'
  ],
  stop: [
    'band karo', 'stop',
    'बंद करो', 'स्टॉप', 'स्टाप'
  ]
};

export function normalizeCommandText(utterance) {
  if (!utterance || typeof utterance !== 'string') return '';

  let s = utterance
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .toLowerCase()
    .trim();

  // Drop nukta (combining \u093C and precomposed \u0958-\u095F)
  s = s.replace(/\u093C/g, '').replace(/[\u0958-\u095F]/g, (ch) => PRECOMPOSED_NUKTA_MAP[ch] || ch);

  // Treat chandrabindu (\u0901) and anusvara (\u0902) as equal
  s = s.replace(/\u0901/g, '\u0902');

  // Strip punctuation including Devanagari danda (।, ॥) and quotes
  s = s
    .replace(/^[.,!?;:"'()\-।॥`~]+|[.,!?;:"'()\-।॥`~]+$/g, '')
    .replace(/[.,!?;:"'()\-।॥`~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return s;
}

const NORMALIZED_COMMAND_GROUPS = Object.fromEntries(
  Object.entries(COMMAND_LISTS).map(([cmd, list]) => [
    cmd,
    new Set(list.map((item) => normalizeCommandText(item)))
  ])
);

/**
 * Match a whole-utterance voice command given the current UI context.
 * Returns 'yes' | 'no' | 'skip' | 'slow' | 'repeat' | 'stop' | null.
 */
export function matchCommand(utterance, context = {}) {
  const {
    hasOpenCard = false,
    isConfusableCard = false,
    isNumpadOpen = false
  } = context;

  if (isNumpadOpen) return null;

  const norm = normalizeCommandText(utterance);
  if (!norm) return null;

  if (NORMALIZED_COMMAND_GROUPS.yes.has(norm)) {
    if (!hasOpenCard || isConfusableCard) return null;
    return 'yes';
  }

  if (NORMALIZED_COMMAND_GROUPS.no.has(norm)) {
    if (!hasOpenCard) return null;
    return 'no';
  }

  if (NORMALIZED_COMMAND_GROUPS.skip.has(norm)) {
    if (!hasOpenCard) return null;
    return 'skip';
  }

  if (NORMALIZED_COMMAND_GROUPS.slow.has(norm)) return 'slow';
  if (NORMALIZED_COMMAND_GROUPS.repeat.has(norm)) return 'repeat';
  if (NORMALIZED_COMMAND_GROUPS.stop.has(norm)) return 'stop';

  return null;
}
