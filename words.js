/**
 * Personal vocabulary ("My Words") stored in localStorage + script-aware renderer.
 * Only user-data persistence in SunLo. No conversations or audio are ever stored.
 */

const STORAGE_KEY = 'sunlo_my_words_v1';

export function getMyWords() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((w) => typeof w === 'string' && w.trim()) : [];
  } catch {
    return [];
  }
}

export function saveMyWords(words) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(words));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function addMyWord(term) {
  const clean = (term || '').trim();
  if (!clean) return getMyWords();
  const current = getMyWords();
  const exists = current.some((w) => w.toLowerCase() === clean.toLowerCase());
  if (exists) return current;
  const updated = [...current, clean];
  saveMyWords(updated);
  return updated;
}

export function removeMyWord(term) {
  const updated = getMyWords().filter((w) => w.toLowerCase() !== (term || '').toLowerCase());
  saveMyWords(updated);
  return updated;
}

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

const DEVA_PHONETIC_MAP = {
  'अ': 'a', 'आ': 'a', 'इ': 'i', 'ई': 'i', 'उ': 'u', 'ऊ': 'u', 'ए': 'e', 'ऐ': 'e', 'ओ': 'o', 'औ': 'o', 'ऋ': 'ri',
  'क': 'k', 'क़': 'k', 'ख': 'k', 'ख़': 'k', 'ग': 'g', 'ग़': 'g', 'घ': 'g',
  'च': 'c', 'छ': 'c', 'ज': 'j', 'ज़': 'z', 'झ': 'j',
  'ट': 't', 'ठ': 't', 'ड': 'd', 'ड़': 'r', 'ढ': 'd', 'ढ़': 'r', 'ण': 'n',
  'त': 't', 'थ': 't', 'द': 'd', 'ध': 'd', 'न': 'n',
  'प': 'p', 'फ': 'f', 'फ़': 'f', 'ब': 'b', 'भ': 'b', 'म': 'm',
  'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 's', 'ष': 's', 'स': 's', 'ह': 'h',
  'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'े': 'e', 'ै': 'e', 'ो': 'o', 'ौ': 'o',
  'ं': 'n', 'ँ': 'n', 'ः': '', '्': '', '़': ''
};

/**
 * Deterministic cross-script phonetic key mapping Devanagari & Roman spellings
 * to a common Romanized phonetic form (no AI, no cloud).
 */
export function phoneticKey(word) {
  if (!word || typeof word !== 'string') return '';
  let out = '';
  for (const ch of word.toLowerCase()) {
    if (DEVA_PHONETIC_MAP[ch] !== undefined) {
      out += DEVA_PHONETIC_MAP[ch];
    } else if (/[a-z0-9]/.test(ch)) {
      out += ch;
    }
  }
  return out
    .replace(/ph/g, 'f')
    .replace(/oo/g, 'u')
    .replace(/ee/g, 'i')
    .replace(/w/g, 'v')
    .replace(/(.)\1+/g, '$1');
}

function multisetOverlapScore(a, b) {
  if (!a || !b) return 0;
  const counts = new Map();
  for (const ch of b) counts.set(ch, (counts.get(ch) || 0) + 1);
  let matched = 0;
  for (const ch of a) {
    const c = counts.get(ch) || 0;
    if (c > 0) {
      matched += 1;
      counts.set(ch, c - 1);
    }
  }
  return matched / Math.max(a.length, b.length);
}

export function normalizedSimilarity(a, b) {
  const sa = (a || '').toLowerCase().replace(/[^a-z0-9\u0900-\u097f]/g, '');
  const sb = (b || '').toLowerCase().replace(/[^a-z0-9\u0900-\u097f]/g, '');
  if (!sa && !sb) return 1;
  if (!sa || !sb) return 0;

  const direct = 1 - levenshtein(sa, sb) / Math.max(sa.length, sb.length);

  // Cross-script phonetic comparison
  const pa = phoneticKey(sa);
  const pb = phoneticKey(sb);
  if (!pa || !pb) return direct;

  const phoneticLev = 1 - levenshtein(pa, pb) / Math.max(pa.length, pb.length);
  let crossPhonetic = phoneticLev;

  // Guarded prefix+multiset phonetic match for long words (>=6 chars) with matching 3-char prefix
  if (pa.length >= 6 && pb.length >= 6 && pa.slice(0, 3) === pb.slice(0, 3)) {
    crossPhonetic = Math.max(crossPhonetic, multisetOverlapScore(pa, pb));
  }

  return Math.max(direct, crossPhonetic);
}

/**
 * Replace near-matches (normalized similarity >= 0.8) with saved vocabulary terms.
 */
export function applyMyWords(text, savedWords) {
  if (!text || !Array.isArray(savedWords) || savedWords.length === 0) return text;

  const tokens = text.split(/(\s+)/);
  const out = tokens.map((tok) => {
    if (/^\s+$/.test(tok) || tok === '') return tok;
    const match = tok.match(/^([.,!?;:"'()]*)(.*?)([.,!?;:"'()]*)$/);
    if (!match) return tok;
    const [, lead, core, trail] = match;
    if (core.length < 3) return tok;

    let bestTerm = null;
    let bestScore = 0;
    for (const term of savedWords) {
      const score = normalizedSimilarity(core, term);
      if (score >= 0.8 && score > bestScore) {
        bestScore = score;
        bestTerm = term;
      }
    }
    return bestTerm ? `${lead}${bestTerm}${trail}` : tok;
  });

  return out.join('');
}

// Hindi Roman <-> Devanagari dictionary for common counter conversation words.
// English words (e.g. "Total", "account", "Metformin", "passbook") are preserved as-is.
const ROMAN_TO_DEVANAGARI = {
  ye: 'ये', yeh: 'यह', goli: 'गोली', goliyaan: 'गोलियाँ', din: 'दिन', mein: 'में', me: 'में',
  do: 'दो', baar: 'बार', bar: 'बार', lena: 'लेना', leni: 'लेनी', hai: 'है', hain: 'हैं',
  pachhattar: 'पचहत्तर', rupaye: 'रुपये', rupaya: 'रुपया', hue: 'हुए', hua: 'हुआ',
  aapke: 'आपके', sattar: 'सत्तर', hazaar: 'हज़ार', hazar: 'हज़ार', jama: 'जमा',
  aap: 'आप', pandrah: 'पंद्रह', tareekh: 'तारीख', tarikh: 'तारीख',
  ko: 'को', aaiye: 'आइए', aana: 'आना', ek: 'एक', teen: 'तीन',
  chaar: 'चार', paanch: 'पाँच', chhah: 'छह', saat: 'सात', aath: 'आठ',
  nau: 'नौ', das: 'दस', gyaarah: 'ग्यारह', baarah: 'बारह', terah: 'तेरह',
  chaudah: 'चौदह', solah: 'सोलह', satrah: 'सत्रह', athaarah: 'अठारह', unnis: 'उन्नीस',
  bees: 'बीस', pachchis: 'पच्चीस', tees: 'तीस', chaalees: 'चालीस',
  pachaas: 'पचास', pachpan: 'पचपन', saath: 'साठ', painsath: 'पैंसठ',
  assi: 'अस्सी', pachasi: 'पचासी', nabbe: 'नब्बे', sau: 'सौ', lakh: 'लाख',
  dedh: 'डेढ़', dhai: 'ढाई', sava: 'सवा', saadhe: 'साढ़े',
  subah: 'सुबह', dopahar: 'दोपहर', shaam: 'शाम', raat: 'रात',
  khana: 'खाना', khaane: 'खाने', ke: 'के', baad: 'बाद', pehle: 'पहले',
  se: 'से', aur: 'और', ki: 'की', ka: 'का', par: 'पर', tak: 'तक',
  nahi: 'नहीं', haan: 'हाँ', theek: 'ठीक', sahi: 'सही', galat: 'गलत',
  dheere: 'धीरे', boliye: 'बोलिए', dobara: 'दोबारा', namaste: 'नमस्ते',
  ji: 'जी', paisa: 'पैसा', paise: 'पैसे', khata: 'खाता', khaate: 'खाते',
  dawai: 'दवाई', dava: 'दवा', parchi: 'पर्ची', kul: 'कुल',
  kal: 'कल', aaj: 'आज', parso: 'परसों', agle: 'अगले', mahine: 'महीने',
  hafte: 'हफ्ते', chhoot: 'छूट', milegi: 'मिलेगी', milega: 'मिलेगा',
  dena: 'देना', dijiye: 'दीजिए', lijiye: 'लीजिए', bataiye: 'बताइए',
  tha: 'था', the: 'थे', thi: 'थी', baje: 'बजे', ya: 'या',
  somvaar: 'सोमवार', mangalvaar: 'मंगलवार', budhvaar: 'बुधवार',
  guruvaar: 'गुरुवार', shukravaar: 'शुक्रवार', shanivaar: 'शनिवार', ravivaar: 'रविवार',
  janvari: 'जनवरी', farvari: 'फरवरी', agast: 'अगस्त', sitambar: 'सितंबर',
  aktubar: 'अक्टूबर', navambar: 'नवंबर', disambar: 'दिसंबर'
};

const DEVANAGARI_TO_ROMAN = {
  ...Object.fromEntries(Object.entries(ROMAN_TO_DEVANAGARI).map(([roman, dev]) => [dev, roman])),
  'हजार': 'hazaar',
  'रुपए': 'rupaye',
  'पांच': 'paanch',
  'परसों': 'parso',
  'पन्द्रह': 'pandrah',
  'गोलियां': 'goliyaan',
  'बोलो': 'bolo',
  'हाँ': 'haan',
  'हां': 'haan'
};

const DEVA_CONSONANTS = {
  'क': 'k', 'क़': 'k', 'ख': 'kh', 'ख़': 'kh', 'ग': 'g', 'ग़': 'g', 'घ': 'gh', 'ङ': 'ng',
  'च': 'ch', 'छ': 'chh', 'ज': 'j', 'ज़': 'z', 'झ': 'jh', 'ञ': 'n',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ड़': 'r', 'ढ': 'dh', 'ढ़': 'rh', 'ण': 'n',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'फ़': 'f', 'ब': 'b', 'भ': 'bh', 'म': 'm',
  'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h'
};

const DEVA_VOWELS = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo',
  'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऋ': 'ri'
};

const DEVA_MATRAS = {
  'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo',
  'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ृ': 'ri',
  'ं': 'n', 'ँ': 'n', 'ः': 'h', '्': '', '़': ''
};

const DEVA_DIGITS = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9'
};

function transliterateDevanagariWord(word) {
  const chars = Array.from(word);
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];
    if (DEVA_DIGITS[ch] !== undefined) {
      out += DEVA_DIGITS[ch];
    } else if (DEVA_VOWELS[ch] !== undefined) {
      out += DEVA_VOWELS[ch];
    } else if (DEVA_MATRAS[ch] !== undefined) {
      out += DEVA_MATRAS[ch];
    } else if (DEVA_CONSONANTS[ch] !== undefined) {
      out += DEVA_CONSONANTS[ch];
      // Add inherent schwa 'a' if next char is a consonant or vowel (no matra/virama)
      if (next && (DEVA_CONSONANTS[next] !== undefined || DEVA_VOWELS[next] !== undefined)) {
        out += 'a';
      }
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Render mixed Hindi-English text in the user's selected script ('devanagari' or 'roman').
 * Preserves token count, spacing, punctuation (danda -> '.' in Roman), digits,
 * English words, and My Words entries untouched.
 */
export function renderInScript(text, script = 'devanagari', myWords = []) {
  if (!text) return '';
  const myWordSet = new Set((myWords || []).map((w) => w.toLowerCase()));
  const tokens = text.split(/(\s+)/);

  return tokens
    .map((tok) => {
      if (/^\s+$/.test(tok) || tok === '') return tok;
      const match = tok.match(/^([.,!?;:"'()।॥]*)(.*?)([.,!?;:"'()।॥]*)$/);
      if (!match) return tok;
      let [, lead, core, trail] = match;
      if (script === 'roman') {
        lead = lead.replace(/[।॥]/g, '.');
        trail = trail.replace(/[।॥]/g, '.');
      }
      if (!core) return `${lead}${trail}`;

      // Keep My Words entries untouched in their saved form
      if (myWordSet.has(core.toLowerCase())) {
        return `${lead}${core}${trail}`;
      }

      const hasDevanagari = /[\u0900-\u097f]/.test(core);

      if (script === 'devanagari') {
        if (hasDevanagari) return `${lead}${core}${trail}`;
        const mapped = ROMAN_TO_DEVANAGARI[core.toLowerCase()];
        return mapped ? `${lead}${mapped}${trail}` : `${lead}${core}${trail}`;
      }

      // script === 'roman'
      if (!hasDevanagari) return `${lead}${core}${trail}`;
      const mapped = DEVANAGARI_TO_ROMAN[core];
      const roman = mapped || transliterateDevanagariWord(core);
      return `${lead}${roman}${trail}`;
    })
    .join('');
}
