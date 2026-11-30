/**
 * Rule-based Hindi & English number, currency, dosage, time, duration,
 * percentage, range, and date engine for SunLo.
 * Deterministic JavaScript — no AI. Supports Romanized Hindi, Devanagari Hindi, and English.
 */

const HINDI_UNITS_0_100 = {
  shunya: 0, zero: 0, sifar: 0,
  ek: 1, one: 1,
  do: 2, two: 2,
  teen: 3, tin: 3, three: 3,
  chaar: 4, char: 4, four: 4,
  paanch: 5, panch: 5, five: 5,
  chhah: 6, chhe: 6, che: 6, six: 6,
  saat: 7, sat: 7, seven: 7,
  aath: 8, ath: 8, eight: 8,
  nau: 9, no: 9, nine: 9,
  das: 10, ten: 10,
  gyaarah: 11, gyarah: 11, eleven: 11,
  baarah: 12, barah: 12, twelve: 12,
  terah: 13, thirteen: 13,
  chaudah: 14, chaudha: 14, fourteen: 14,
  pandrah: 15, pandra: 15, fifteen: 15,
  solah: 16, sola: 16, sixteen: 16,
  satrah: 17, satra: 17, seventeen: 17,
  athaarah: 18, atharah: 18, eighteen: 18,
  unnis: 19, unnees: 19, nineteen: 19,

  bees: 20, bis: 20, twenty: 20,
  ikkees: 21, ikkis: 21,
  baaees: 22, bais: 22,
  teyees: 23, teis: 23,
  chaubees: 24, chaubis: 24,
  pachchees: 25, pachchis: 25, pachis: 25,
  chhabbees: 26, chhabbis: 26,
  sattaees: 27, sattais: 27,
  atthaees: 28, atthais: 28,
  untees: 29, untis: 29,

  tees: 30, tis: 30, thirty: 30,
  ikattees: 31, ikattis: 31, iktis: 31,
  battees: 32, battis: 32,
  taintees: 33, taintis: 33, tetis: 33,
  chauntees: 34, chauntis: 34, chautis: 34,
  paintees: 35, paintis: 35,
  chhattees: 36, chhattis: 36,
  saintees: 37, saintis: 37,
  adtees: 38, adtis: 38,
  untaalees: 39, untalis: 39,

  chaalees: 40, chalis: 40, forty: 40,
  iktaalees: 41, iktalis: 41,
  bayaalees: 42, bayalis: 42,
  taintaalees: 43, taintalis: 43,
  chavaalees: 44, chawalis: 44, chauwalis: 44,
  paintaalees: 45, paintalis: 45,
  chhiyaalees: 46, chhiyalis: 46,
  saintaalees: 47, saintalis: 47,
  adtaalees: 48, adtalis: 48,
  unchaas: 49, unchas: 49,

  pachaas: 50, pachas: 50, fifty: 50,
  ikyaavan: 51, ikyavan: 51, ikavan: 51,
  baavan: 52, bavan: 52,
  tirpan: 53,
  chauvan: 54, chauwan: 54,
  pachpan: 55,
  chhappan: 56,
  sattaavan: 57, sattavan: 57,
  atthaavan: 58, atthavan: 58,
  unsath: 59,

  saath: 60, sath: 60, sixty: 60,
  iksath: 61,
  baasath: 62, basath: 62,
  tirsath: 63,
  chaunsath: 64, chausath: 64,
  painsath: 65, paisath: 65,
  chhiyaasath: 66, chhiyasath: 66,
  sadsath: 67, sarsath: 67,
  adsath: 68, arsath: 68,
  unhattar: 69,

  sattar: 70, seventy: 70,
  ikhattar: 71,
  bahattar: 72,
  tihattar: 73,
  chauhattar: 74,
  pachhattar: 75, pachattar: 75,
  chhihattar: 76, chihattar: 76,
  satahattar: 77, satattar: 77,
  athahattar: 78, athattar: 78,
  unyaasi: 79, unyasi: 79, unasi: 79,

  assi: 80, eighty: 80,
  ikyaasi: 81, ikyasi: 81, ikasi: 81,
  bayaasi: 82, bayasi: 82,
  tiraasi: 83, tirasi: 83,
  chauraasi: 84, chaurasi: 84,
  pachasi: 85, pachaasi: 85,
  chhiyaasi: 86, chhiyasi: 86,
  sataasi: 87, satasi: 87,
  atthaasi: 88, athasi: 88,
  navaasi: 89, navasi: 89, nawasi: 89,

  nabbe: 90, ninety: 90,
  ikyaanve: 91, ikyanve: 91, ikanve: 91,
  baanve: 92, banve: 92,
  tiraanve: 93, tiranve: 93,
  chauraanve: 94, chauranve: 94,
  pachaanve: 95, pachanve: 95,
  chhiyaanve: 96, chhiyanve: 96,
  sataanve: 97, satanve: 97,
  atthaanve: 98, athanve: 98,
  ninyaanve: 99, ninyanve: 99,
  hundred: 100
};

const DEVANAGARI_NUMBER_WORDS = {
  'शून्य': 'shunya', 'सिफर': 'sifar',
  'एक': 'ek', 'दो': 'do', 'तीन': 'teen', 'चार': 'chaar', 'पांच': 'paanch', 'पाँच': 'paanch',
  'छह': 'chhah', 'छे': 'chhe', 'सात': 'saat', 'आठ': 'aath', 'नौ': 'nau', 'दस': 'das',
  'ग्यारह': 'gyaarah', 'बारह': 'baarah', 'तेरह': 'terah', 'चौदह': 'chaudah',
  'पंद्रह': 'pandrah', 'पन्द्रह': 'pandrah', 'सोलह': 'solah', 'सत्रह': 'satrah',
  'अठारह': 'athaarah', 'उन्नीस': 'unnis', 'बीस': 'bees',
  'इक्कीस': 'ikkees', 'बाईस': 'baaees', 'तेईस': 'teyees', 'चौबीस': 'chaubees',
  'पच्चीस': 'pachchis', 'छब्बीस': 'chhabbees', 'सत्ताईस': 'sattaees', 'अट्ठाईस': 'atthaees', 'उनतीस': 'untees',
  'तीस': 'tees', 'इकतीस': 'ikattees', 'बत्तीस': 'battees', 'तैंतीस': 'taintees',
  'चौंतीस': 'chauntees', 'पैंतीस': 'paintees', 'छत्तीस': 'chhattees', 'सैंतीस': 'saintees',
  'अड़तीस': 'adtees', 'उनतालीस': 'untaalees', 'चालीस': 'chaalees',
  'इकतालीस': 'iktaalees', 'बयालीस': 'bayaalees', 'तैंतालीस': 'taintaalees', 'चवालीस': 'chavaalees',
  'पैंतालीस': 'paintaalees', 'छियालीस': 'chhiyaalees', 'सैंतालीस': 'saintaalees', 'अड़तालीस': 'adtaalees', 'उनचास': 'unchaas',
  'पचास': 'pachaas', 'इक्यावन': 'ikyaavan', 'बावन': 'baavan', 'तिरपन': 'tirpan', 'चौवन': 'chauvan',
  'पचपन': 'pachpan', 'छप्पन': 'chhappan', 'सत्तावन': 'sattaavan', 'अट्ठावन': 'atthaavan', 'उनसठ': 'unsath',
  'साठ': 'saath', 'इकसठ': 'iksath', 'बासठ': 'baasath', 'तिरसठ': 'tirsath', 'चौंसठ': 'chaunsath',
  'पैंसठ': 'painsath', 'छियासठ': 'chhiyaasath', 'सड़सठ': 'sadsath', 'अड़सठ': 'adsath', 'उनहत्तर': 'unhattar',
  'सत्तर': 'sattar', 'इकहत्तर': 'ikhattar', 'बहत्तर': 'bahattar', 'तिहत्तर': 'tihattar', 'चौहत्तर': 'chauhattar',
  'पचहत्तर': 'pachhattar', 'छिहत्तर': 'chhihattar', 'सतहत्तर': 'satahattar', 'अठहत्तर': 'athahattar', 'उनासी': 'unyaasi',
  'अस्सी': 'assi', 'इक्यासी': 'ikyaasi', 'बयासी': 'bayaasi', 'तिरासी': 'tiraasi', 'चौरासी': 'chauraasi',
  'पचासी': 'pachasi', 'छियासी': 'chhiyaasi', 'सत्तासी': 'sataasi', 'अट्ठासी': 'atthaasi', 'नवासी': 'navaasi',
  'नब्बे': 'nabbe', 'इक्यानवे': 'ikyaanve', 'बानवे': 'baanve', 'तिरानवे': 'tiraanve', 'चौरानवे': 'chauraanve',
  'पचानवे': 'pachaanve', 'छियानवे': 'chhiyaanve', 'सत्तानवे': 'sataanve', 'अट्ठानवे': 'atthaanve', 'निन्यानवे': 'ninyaanve',
  'सौ': 'sau', 'हजार': 'hazaar', 'हज़ार': 'hazaar', 'लाख': 'lakh',
  'डेढ़': 'dedh', 'ढाई': 'dhai', 'सवा': 'sava', 'साढ़े': 'saadhe',
  'रुपये': 'rupaye', 'रुपए': 'rupaye', 'रुपया': 'rupaye',
  'दिन': 'din', 'में': 'mein', 'बार': 'baar', 'तारीख': 'tareekh',
  'बजे': 'baje', 'सुबह': 'subah', 'दोपहर': 'dopahar', 'शाम': 'shaam', 'रात': 'raat',
  'गोली': 'goli', 'गोलियाँ': 'goli', 'गोलियां': 'goli', 'टैबलेट': 'tablet', 'कैप्सूल': 'capsule',
  'एमजी': 'mg', 'मिलीग्राम': 'mg', 'मिग्रा': 'mg', 'एमएल': 'ml', 'मिलीलीटर': 'ml',
  'हफ्ते': 'hafte', 'हफ़्ते': 'hafte', 'हफ्ता': 'hafta', 'महीने': 'mahine', 'महीना': 'mahina', 'अगले': 'agle',
  'कल': 'kal', 'परसों': 'parso', 'परसो': 'parso',
  'प्रतिशत': 'percent', 'परसेंट': 'percent', 'फीसदी': 'percent', 'फ़ीसदी': 'percent',
  'से': 'se', 'और': 'aur',
  // Common Devanagari words needed for false-positive guards
  'मेरे': 'mere', 'उनके': 'unke', 'आपके': 'aapke', 'हमारे': 'hamare', 'के': 'ke',
  'पैसे': 'paise', 'मुझे': 'mujhe', 'की': 'ki', 'का': 'ka', 'था': 'tha', 'थे': 'the', 'थी': 'thi',
  'आइए': 'aaiye', 'चलिए': 'chaliye', 'बात': 'baat', 'है': 'hai', 'छः': 'chhah'
};

const MULTIPLIERS = {
  sau: 100, hundred: 100,
  hazaar: 1000, hazar: 1000, thousand: 1000,
  lakh: 100000, lac: 100000
};

const FRACTION_PREFIXES = { dedh: 1.5, dhai: 2.5, adhaai: 2.5 };
const OFFSET_PREFIXES = { sava: 0.25, sawa: 0.25, saadhe: 0.5, sadhe: 0.5 };

const CURRENCY_WORDS = new Set(['rupaye', 'rupaya', 'rupees', 'rupee', 'rs', 'inr']);
const DATE_WORDS = new Set(['tareekh', 'tarikh', 'date']);
const PERCENT_WORDS = new Set(['percent', 'pratishat', 'pct']);
const TABLET_WORDS = new Set(['goli', 'goliyaan', 'goliyan', 'tablet', 'tablets', 'capsule', 'capsules', 'chamach', 'spoon']);

const SAATH_WITH_PREFIXES = new Set([
  'mere', 'unke', 'aapke', 'hamare', 'tumhare', 'iske', 'uske', 'sabke', 'ke', 'apne', 'saath'
]);
const SAATH_WITH_FOLLOWERS = new Set(['chaliye', 'chalo', 'aaiye', 'aao', 'raho', 'rehna', 'mein', 'me']);
const DO_VERB_PREFIXES = new Set([
  'mujhe', 'humein', 'hume', 'unhe', 'usko', 'inko', 'wapas', 'de', 'kar', 'bata', 'dikha', 'bhej', 'rakh', 'la'
]);
const KAL_PAST_FOLLOWERS = new Set(['ki', 'ka', 'ke', 'tha', 'the', 'thi']);
const KAL_PAST_SENTENCE_MARKERS = new Set(['tha', 'the', 'thi', 'aaya', 'gaya', 'diya', 'liya', 'bola', 'kiya', 'hui', 'hua']);
const NON_DRUG_CAPITALIZED = new Set([
  'Total', 'Aap', 'Aapke', 'Ye', 'Yeh', 'Kal', 'Parso', 'Subah', 'Shaam', 'Raat',
  'Aadhaar', 'Bank', 'Office', 'Pharmacy', 'January', 'February', 'March', 'April',
  'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'
]);
const DURATION_UNITS = {
  din: { singular: 'day', plural: 'days' },
  day: { singular: 'day', plural: 'days' },
  days: { singular: 'day', plural: 'days' },
  hafte: { singular: 'week', plural: 'weeks' },
  hafta: { singular: 'week', plural: 'weeks' },
  week: { singular: 'week', plural: 'weeks' },
  weeks: { singular: 'week', plural: 'weeks' },
  mahine: { singular: 'month', plural: 'months' },
  mahina: { singular: 'month', plural: 'months' },
  month: { singular: 'month', plural: 'months' },
  months: { singular: 'month', plural: 'months' }
};

const TIME_PERIODS = {
  subah: 'AM',
  morning: 'AM',
  dopahar: 'PM',
  shaam: 'PM',
  sham: 'PM',
  evening: 'PM',
  raat: 'PM',
  night: 'PM'
};

const MONTHS = {
  january: 'January', jan: 'January', janvari: 'January', 'जनवरी': 'January',
  february: 'February', feb: 'February', farvari: 'February', 'फरवरी': 'February',
  march: 'March', mar: 'March', 'मार्च': 'March',
  april: 'April', apr: 'April', aprail: 'April', 'अप्रैल': 'April',
  may: 'May', mai: 'May', 'मई': 'May',
  june: 'June', jun: 'June', joon: 'June', 'जून': 'June',
  july: 'July', jul: 'July', julai: 'July', 'जुलाई': 'July',
  august: 'August', aug: 'August', agast: 'August', 'अगस्त': 'August',
  september: 'September', sep: 'September', sept: 'September', sitambar: 'September', 'सितंबर': 'September',
  october: 'October', oct: 'October', aktubar: 'October', 'अक्टूबर': 'October',
  november: 'November', nov: 'November', navambar: 'November', 'नवंबर': 'November',
  december: 'December', dec: 'December', disambar: 'December', 'दिसंबर': 'December'
};

const CONFUSABLE_PAIRS = {
  50: { word: 'pachaas', altValue: 55, altWord: 'pachpan' },
  55: { word: 'pachpan', altValue: 50, altWord: 'pachaas' },
  60: { word: 'saath', altValue: 65, altWord: 'painsath' },
  65: { word: 'painsath', altValue: 60, altWord: 'saath' },
  70: { word: 'sattar', altValue: 75, altWord: 'pachhattar' },
  75: { word: 'pachhattar', altValue: 70, altWord: 'sattar' },
  80: { word: 'assi', altValue: 85, altWord: 'pachasi' },
  85: { word: 'pachasi', altValue: 80, altWord: 'assi' }
};

const HINDI_WORD_BY_VALUE = {
  0: 'shunya', 1: 'ek', 2: 'do', 3: 'teen', 4: 'chaar', 5: 'paanch',
  6: 'chhah', 7: 'saat', 8: 'aath', 9: 'nau', 10: 'das',
  15: 'pandrah', 20: 'bees', 25: 'pachchis', 30: 'tees', 40: 'chaalees',
  50: 'pachaas', 55: 'pachpan', 60: 'saath', 65: 'painsath',
  70: 'sattar', 75: 'pachhattar', 80: 'assi', 85: 'pachasi', 90: 'nabbe', 100: 'sau'
};

export function formatIndianNumber(value) {
  if (typeof value !== 'number' || Number.isNaN(value)) return String(value);
  const isNeg = value < 0;
  const abs = Math.abs(value);
  const [intPart, decPart] = abs.toString().split('.');
  if (intPart.length <= 3) {
    return `${isNeg ? '-' : ''}${intPart}${decPart ? '.' + decPart : ''}`;
  }
  const lastThree = intPart.slice(-3);
  const rest = intPart.slice(0, -3);
  const groupedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${isNeg ? '-' : ''}${groupedRest},${lastThree}${decPart ? '.' + decPart : ''}`;
}

export function formatOrdinal(day) {
  const n = Math.trunc(day);
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1: return `${n}st`;
    case 2: return `${n}nd`;
    case 3: return `${n}rd`;
    default: return `${n}th`;
  }
}

function formatByKind(value, kind, unitSuffix = '') {
  if (kind === 'currency') return `₹${formatIndianNumber(value)}`;
  if (kind === 'date') return formatOrdinal(value);
  if (kind === 'percent') return `${value}%`;
  if (kind === 'dosage' && unitSuffix) return `${value} ${unitSuffix}`;
  if (kind === 'time') {
    const hrs = Math.trunc(value);
    const mins = Math.round((value - hrs) * 60);
    return `${hrs}:${String(mins).padStart(2, '0')}${unitSuffix ? ' ' + unitSuffix : ''}`;
  }
  return formatIndianNumber(value);
}

function getConfusableMeta(value, kind, unitSuffix = '') {
  // Check exact 0-100 confusable or scaled (e.g. 70,000 -> 70 * 1000)
  let scale = 1;
  let base = value;
  if (value >= 1000 && value % 1000 === 0 && CONFUSABLE_PAIRS[value / 1000]) {
    scale = 1000;
    base = value / 1000;
  } else if (value >= 100000 && value % 100000 === 0 && CONFUSABLE_PAIRS[value / 100000]) {
    scale = 100000;
    base = value / 100000;
  }

  const pair = CONFUSABLE_PAIRS[base];
  if (!pair) return null;

  const altValue = pair.altValue * scale;
  const scaleWord = scale === 1000 ? ' hazaar' : scale === 100000 ? ' lakh' : '';
  return {
    value,
    word: `${pair.word}${scaleWord}`,
    alternativeValue: altValue,
    alternativeWord: `${pair.altWord}${scaleWord}`,
    alternativeDisplay: formatByKind(altValue, kind, unitSuffix)
  };
}

function normalizeToken(raw) {
  const asciiDigits = raw.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));
  const stripped = asciiDigits.replace(/^[.,!?;:"'()₹]+|[.,!?;:"'()]+$/g, '');
  if (DEVANAGARI_NUMBER_WORDS[stripped]) return DEVANAGARI_NUMBER_WORDS[stripped];
  if (MONTHS[stripped]) return stripped;
  return stripped.toLowerCase();
}

function isNumericToken(norm, prevNorm, nextNorm) {
  if (/^\d+(\.\d+)?%?$/.test(norm)) return true;
  if (norm === 'no') {
    return Boolean(
      (nextNorm && (MULTIPLIERS[nextNorm] || CURRENCY_WORDS.has(nextNorm) || DATE_WORDS.has(nextNorm))) ||
      (prevNorm && MULTIPLIERS[prevNorm])
    );
  }
  if (HINDI_UNITS_0_100[norm] !== undefined) return true;
  if (MULTIPLIERS[norm] !== undefined) return true;
  if (FRACTION_PREFIXES[norm] !== undefined) return true;
  if (OFFSET_PREFIXES[norm] !== undefined) return true;
  return false;
}

function parseNumberTokens(norms) {
  let total = 0;
  let current = 0;
  let hasLakh = false;
  let i = 0;

  while (i < norms.length) {
    const t = norms[i].replace(/%$/, '');

    if (FRACTION_PREFIXES[t] !== undefined) {
      const frac = FRACTION_PREFIXES[t];
      const next = norms[i + 1];
      if (next && MULTIPLIERS[next]) {
        if (MULTIPLIERS[next] === 100000) hasLakh = true;
        total += frac * MULTIPLIERS[next];
        i += 2;
      } else {
        current += frac;
        i += 1;
      }
      continue;
    }

    if (OFFSET_PREFIXES[t] !== undefined) {
      const offset = OFFSET_PREFIXES[t];
      const next = norms[i + 1];
      const afterNext = norms[i + 2];
      if (next && HINDI_UNITS_0_100[next] !== undefined) {
        const base = HINDI_UNITS_0_100[next] + offset;
        if (afterNext && MULTIPLIERS[afterNext]) {
          if (MULTIPLIERS[afterNext] === 100000) hasLakh = true;
          total += base * MULTIPLIERS[afterNext];
          i += 3;
        } else {
          current += base;
          i += 2;
        }
        continue;
      } else if (next && MULTIPLIERS[next]) {
        if (MULTIPLIERS[next] === 100000) hasLakh = true;
        total += (1 + offset) * MULTIPLIERS[next];
        i += 2;
        continue;
      }
    }

    if (/^\d+(\.\d+)?$/.test(t)) {
      current += parseFloat(t);
      i += 1;
      continue;
    }

    if (HINDI_UNITS_0_100[t] !== undefined) {
      current += HINDI_UNITS_0_100[t];
      i += 1;
      continue;
    }

    if (MULTIPLIERS[t] !== undefined) {
      const mult = MULTIPLIERS[t];
      if (mult === 100000) hasLakh = true;
      const base = current === 0 ? 1 : current;
      if (mult === 100 && norms[i + 1] && MULTIPLIERS[norms[i + 1]] > 100) {
        current = base * mult;
      } else {
        total += base * mult;
        current = 0;
      }
      i += 1;
      continue;
    }

    i += 1;
  }

  return { value: total + current, hasLakh };
}

function collectNumberSpan(wordTokens, startW) {
  const numNorms = [];
  let endW = startW;

  while (endW < wordTokens.length) {
    const curr = wordTokens[endW].norm;
    const pN = endW > 0 ? wordTokens[endW - 1].norm : null;
    const nN = endW + 1 < wordTokens.length ? wordTokens[endW + 1].norm : null;
    if (!isNumericToken(curr, pN, nN)) break;

    if (numNorms.length > 0) {
      const prev = numNorms[numNorms.length - 1];
      const prevIsUnit = HINDI_UNITS_0_100[prev] !== undefined || /^\d/.test(prev);
      const currIsUnit = HINDI_UNITS_0_100[curr] !== undefined || /^\d/.test(curr);
      const isEnglishCompound =
        ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'].includes(prev) &&
        HINDI_UNITS_0_100[curr] >= 1 &&
        HINDI_UNITS_0_100[curr] <= 9;
      if (prevIsUnit && currIsUnit && !isEnglishCompound) {
        break;
      }
    }
    numNorms.push(curr);
    endW++;
  }

  const onlyOffset = numNorms.length === 1 && OFFSET_PREFIXES[numNorms[0]] !== undefined;
  if (onlyOffset || numNorms.length === 0) return null;

  return { numNorms, endW };
}

/**
 * Extract numbers, currency, dosages, times, durations, percentages, ranges, and dates.
 * Preserves the original sentence intact.
 */
export function extractChips(text, idPrefix = 'chip') {
  if (!text || typeof text !== 'string') {
    return { text: text || '', segments: [{ type: 'text', text: text || '' }], chips: [] };
  }

  const rawTokens = text.split(/(\s+)/);
  const wordTokens = [];
  for (let idx = 0; idx < rawTokens.length; idx++) {
    if (!/^\s+$/.test(rawTokens[idx]) && rawTokens[idx] !== '') {
      wordTokens.push({
        rawIndex: idx,
        raw: rawTokens[idx],
        norm: normalizeToken(rawTokens[idx])
      });
    }
  }

  const matches = [];
  let w = 0;

  while (w < wordTokens.length) {
    const curr = wordTokens[w].norm;

    // 1. Dosage frequency: "din mein <num> baar"
    if (
      w + 3 < wordTokens.length &&
      curr === 'din' &&
      (wordTokens[w + 1].norm === 'mein' || wordTokens[w + 1].norm === 'me')
    ) {
      const span = collectNumberSpan(wordTokens, w + 2);
      if (
        span &&
        span.endW < wordTokens.length &&
        (wordTokens[span.endW].norm === 'baar' || wordTokens[span.endW].norm === 'bar')
      ) {
        const { value } = parseNumberTokens(span.numNorms);
        matches.push({
          startRaw: wordTokens[w].rawIndex,
          endRaw: wordTokens[span.endW].rawIndex,
          kind: 'dosage',
          value,
          display: `${value} times a day`,
          hindiWord: HINDI_WORD_BY_VALUE[value] || null,
          confusable: null
        });
        w = span.endW + 1;
        continue;
      }
    }

    // 2. Dosage frequency: "subah dopahar shaam" -> 3 times a day
    if (
      w + 2 < wordTokens.length &&
      curr === 'subah' &&
      wordTokens[w + 1].norm === 'dopahar' &&
      (wordTokens[w + 2].norm === 'shaam' || wordTokens[w + 2].norm === 'sham')
    ) {
      matches.push({
        startRaw: wordTokens[w].rawIndex,
        endRaw: wordTokens[w + 2].rawIndex,
        kind: 'dosage',
        value: 3,
        display: '3 times a day',
        hindiWord: 'subah dopahar shaam',
        confusable: null
      });
      w += 3;
      continue;
    }

    // 3. Dosage frequency: "subah shaam" -> 2 times a day
    if (
      w + 1 < wordTokens.length &&
      curr === 'subah' &&
      (wordTokens[w + 1].norm === 'shaam' || wordTokens[w + 1].norm === 'sham')
    ) {
      matches.push({
        startRaw: wordTokens[w].rawIndex,
        endRaw: wordTokens[w + 1].rawIndex,
        kind: 'dosage',
        value: 2,
        display: '2 times a day',
        hindiWord: 'subah shaam',
        confusable: null
      });
      w += 2;
      continue;
    }

    // 4. Relative dates: "kal", "parso", and "agle mahine [<num> tareekh]"
    if (curr === 'kal') {
      const nextWord = w + 1 < wordTokens.length ? wordTokens[w + 1].norm : null;
      const hasPastMarker = wordTokens.some((wt) => KAL_PAST_SENTENCE_MARKERS.has(wt.norm));
      if (!hasPastMarker && (!nextWord || !KAL_PAST_FOLLOWERS.has(nextWord))) {
        matches.push({
          startRaw: wordTokens[w].rawIndex,
          endRaw: wordTokens[w].rawIndex,
          kind: 'date',
          value: 'Tomorrow',
          display: 'Tomorrow',
          hindiWord: 'kal',
          confusable: null
        });
      }
      w += 1;
      continue;
    }

    if (curr === 'parso' || curr === 'parson') {
      matches.push({
        startRaw: wordTokens[w].rawIndex,
        endRaw: wordTokens[w].rawIndex,
        kind: 'date',
        value: 'Day after tomorrow',
        display: 'Day after tomorrow',
        hindiWord: 'parso',
        confusable: null
      });
      w += 1;
      continue;
    }

    if (
      w + 1 < wordTokens.length &&
      curr === 'agle' &&
      (wordTokens[w + 1].norm === 'mahine' || wordTokens[w + 1].norm === 'mahina')
    ) {
      const span = w + 2 < wordTokens.length ? collectNumberSpan(wordTokens, w + 2) : null;
      const afterSpan = span && span.endW < wordTokens.length ? wordTokens[span.endW] : null;
      if (span && afterSpan && DATE_WORDS.has(afterSpan.norm)) {
        const { value } = parseNumberTokens(span.numNorms);
        if (value >= 1 && value <= 31) {
          matches.push({
            startRaw: wordTokens[w].rawIndex,
            endRaw: afterSpan.rawIndex,
            kind: 'date',
            value,
            display: `Next month, ${formatOrdinal(value)}`,
            hindiWord: 'agle mahine',
            confusable: null
          });
          w = span.endW + 1;
          continue;
        }
      }
      matches.push({
        startRaw: wordTokens[w].rawIndex,
        endRaw: wordTokens[w + 1].rawIndex,
        kind: 'date',
        value: 'Next month',
        display: 'Next month',
        hindiWord: 'agle mahine',
        confusable: null
      });
      w += 2;
      continue;
    }

    // 5. Time with period prefix: "subah 9 baje", "shaam saadhe paanch baje"
    if (TIME_PERIODS[curr] && w + 1 < wordTokens.length) {
      const span = collectNumberSpan(wordTokens, w + 1);
      if (
        span &&
        span.endW < wordTokens.length &&
        wordTokens[span.endW].norm === 'baje'
      ) {
        const { value } = parseNumberTokens(span.numNorms);
        const period = TIME_PERIODS[curr];
        matches.push({
          startRaw: wordTokens[w].rawIndex,
          endRaw: wordTokens[span.endW].rawIndex,
          kind: 'time',
          value,
          display: formatByKind(value, 'time', period),
          hindiWord: HINDI_WORD_BY_VALUE[Math.trunc(value)] || null,
          confusable: null
        });
        w = span.endW + 1;
        continue;
      }
    }

    // 6. Month-first date: "August 15"
    if (MONTHS[curr] && w + 1 < wordTokens.length) {
      const span = collectNumberSpan(wordTokens, w + 1);
      if (span) {
        const { value } = parseNumberTokens(span.numNorms);
        if (value >= 1 && value <= 31) {
          matches.push({
            startRaw: wordTokens[w].rawIndex,
            endRaw: wordTokens[span.endW - 1].rawIndex,
            kind: 'date',
            value,
            display: `${formatOrdinal(value)} ${MONTHS[curr]}`,
            hindiWord: null,
            confusable: null
          });
          w = span.endW;
          continue;
        }
      }
    }

    // 7. General numeric expression (ranges, times, durations, tablets, mg/ml, %, currency, dates)
    const prevNorm = w > 0 ? wordTokens[w - 1].norm : null;
    const nextNorm = w + 1 < wordTokens.length ? wordTokens[w + 1].norm : null;

    // False-positive guards for Hindi homographs ("saath" = with, "do" = give, "ek baar" = once, "ek ek" = one by one)
    if (
      curr === 'saath' &&
      ((prevNorm && SAATH_WITH_PREFIXES.has(prevNorm)) ||
        (nextNorm && SAATH_WITH_FOLLOWERS.has(nextNorm)))
    ) {
      w += 1;
      continue;
    }
    if (curr === 'ek' && nextNorm === 'ek') {
      // "ek ek karke" = one by one
      w += 2;
      continue;
    }
    if (curr === 'do' && prevNorm && DO_VERB_PREFIXES.has(prevNorm)) {
      const hasUnitFollower =
        nextNorm &&
        (MULTIPLIERS[nextNorm] ||
          CURRENCY_WORDS.has(nextNorm) ||
          TABLET_WORDS.has(nextNorm) ||
          DURATION_UNITS[nextNorm] ||
          DATE_WORDS.has(nextNorm) ||
          PERCENT_WORDS.has(nextNorm) ||
          nextNorm === 'baje' ||
          nextNorm === 'baar' ||
          nextNorm === 'minute' ||
          nextNorm === 'minutes' ||
          nextNorm === 'ghante' ||
          nextNorm === 'ghanta' ||
          nextNorm === 'log');
      if (!hasUnitFollower) {
        w += 1;
        continue;
      }
    }
    if (curr === 'ek' && nextNorm === 'baar') {
      // "ek baar" without "din mein" is conversational ("once"), not a dosage
      w += 2;
      continue;
    }

    if (isNumericToken(curr, prevNorm, nextNorm)) {
      const span = collectNumberSpan(wordTokens, w);
      if (span) {
        const { numNorms, endW } = span;
        const { value, hasLakh } = parseNumberTokens(numNorms);
        const afterToken = endW < wordTokens.length ? wordTokens[endW] : null;
        const beforeToken = w > 0 ? wordTokens[w - 1] : null;
        const hasRupeeSymbolPrefix = wordTokens[w].raw.startsWith('₹');
        const hasPercentSuffix = wordTokens[endW - 1].raw.replace(/[.,!?;:"'()]+$/g, '').endsWith('%');

        // 7a. Range: "<num1> se <num2> [unit]"
        if (afterToken && afterToken.norm === 'se' && endW + 1 < wordTokens.length) {
          const span2 = collectNumberSpan(wordTokens, endW + 1);
          if (span2) {
            const { value: value2 } = parseNumberTokens(span2.numNorms);
            const after2 = span2.endW < wordTokens.length ? wordTokens[span2.endW] : null;
            let rKind = 'range';
            let rDisplay = `${formatIndianNumber(value)}-${formatIndianNumber(value2)}`;
            let lastRawIdx = wordTokens[span2.endW - 1].rawIndex;
            let nextW = span2.endW;

            if (after2 && PERCENT_WORDS.has(after2.norm)) {
              rKind = 'percent';
              rDisplay = `${value}-${value2}%`;
              lastRawIdx = after2.rawIndex;
              nextW = span2.endW + 1;
            } else if (after2 && DURATION_UNITS[after2.norm]) {
              rKind = 'duration';
              rDisplay = `${value}-${value2} ${DURATION_UNITS[after2.norm].plural}`;
              lastRawIdx = after2.rawIndex;
              nextW = span2.endW + 1;
            } else if (after2 && CURRENCY_WORDS.has(after2.norm)) {
              rKind = 'currency';
              rDisplay = `₹${formatIndianNumber(value)}-${formatIndianNumber(value2)}`;
              lastRawIdx = after2.rawIndex;
              nextW = span2.endW + 1;
            }

            matches.push({
              startRaw: wordTokens[w].rawIndex,
              endRaw: lastRawIdx,
              kind: rKind,
              value: `${value}-${value2}`,
              display: rDisplay,
              hindiWord: null,
              confusable: null
            });
            w = nextW;
            continue;
          }
        }

        let kind = 'number';
        let unitSuffix = '';
        let display = formatIndianNumber(value);
        let lastRawIdx = wordTokens[endW - 1].rawIndex;
        let nextW = endW;

        if (hasPercentSuffix || (afterToken && PERCENT_WORDS.has(afterToken.norm))) {
          kind = 'percent';
          display = `${value}%`;
          if (afterToken && PERCENT_WORDS.has(afterToken.norm)) {
            lastRawIdx = afterToken.rawIndex;
            nextW = endW + 1;
          }
        } else if (afterToken && CURRENCY_WORDS.has(afterToken.norm)) {
          kind = 'currency';
          display = `₹${formatIndianNumber(value)}`;
          lastRawIdx = afterToken.rawIndex;
          nextW = endW + 1;
        } else if (hasRupeeSymbolPrefix || (beforeToken && CURRENCY_WORDS.has(beforeToken.norm))) {
          kind = 'currency';
          display = `₹${formatIndianNumber(value)}`;
        } else if (afterToken && afterToken.norm === 'baje') {
          kind = 'time';
          display = formatByKind(value, 'time');
          lastRawIdx = afterToken.rawIndex;
          nextW = endW + 1;
        } else if (afterToken && DURATION_UNITS[afterToken.norm]) {
          kind = 'duration';
          const u = DURATION_UNITS[afterToken.norm];
          display = `${value} ${value === 1 ? u.singular : u.plural}`;
          lastRawIdx = afterToken.rawIndex;
          nextW = endW + 1;
        } else if (afterToken && TABLET_WORDS.has(afterToken.norm)) {
          kind = 'dosage';
          unitSuffix = value === 1 ? 'tablet' : 'tablets';
          display = `${value} ${unitSuffix}`;
          lastRawIdx = afterToken.rawIndex;
          nextW = endW + 1;
        } else if (afterToken && (afterToken.norm === 'mg' || afterToken.norm === 'ml')) {
          kind = 'dosage';
          unitSuffix = afterToken.norm;
          display = `${value} ${afterToken.norm}`;
          lastRawIdx = afterToken.rawIndex;
          nextW = endW + 1;
        } else if (afterToken && DATE_WORDS.has(afterToken.norm) && value >= 1 && value <= 31) {
          kind = 'date';
          display = formatOrdinal(value);
          lastRawIdx = afterToken.rawIndex;
          nextW = endW + 1;
        } else if (afterToken && MONTHS[afterToken.norm] && value >= 1 && value <= 31) {
          kind = 'date';
          display = `${formatOrdinal(value)} ${MONTHS[afterToken.norm]}`;
          lastRawIdx = afterToken.rawIndex;
          nextW = endW + 1;
        } else if (hasLakh) {
          kind = 'currency';
          display = `₹${formatIndianNumber(value)}`;
        }

        const confusable =
          typeof value === 'number' ? getConfusableMeta(value, kind, unitSuffix) : null;

        matches.push({
          startRaw: wordTokens[w].rawIndex,
          endRaw: lastRawIdx,
          kind,
          value,
          display,
          hindiWord:
            confusable?.word ||
            (typeof value === 'number' ? HINDI_WORD_BY_VALUE[value] || null : null),
          confusable
        });

        w = nextW;
        continue;
      }
    }

    w++;
  }

  const segments = [];
  const chips = [];
  let cursor = 0;

  matches.forEach((m, idx) => {
    if (m.startRaw > cursor) {
      segments.push({
        type: 'text',
        text: rawTokens.slice(cursor, m.startRaw).join('')
      });
    }
    const rawPhrase = rawTokens.slice(m.startRaw, m.endRaw + 1).join('');
    const chip = {
      id: `${idPrefix}-${idx}`,
      raw: rawPhrase,
      display: m.display,
      value: m.value,
      kind: m.kind,
      status: 'unconfirmed',
      originalDisplay: m.display,
      hindiWord: m.hindiWord || null,
      confusable: m.confusable || null
    };
    chips.push(chip);
    segments.push({ type: 'chip', chip });
    cursor = m.endRaw + 1;
  });

  if (cursor < rawTokens.length) {
    segments.push({
      type: 'text',
      text: rawTokens.slice(cursor).join('')
    });
  }

  return { text, segments, chips };
}

/**
 * Group heard dosage fields from a single sentence into a structured Dosage Card.
 * Never guesses a drug name: only includes `drug` if it matches `myWords` or is an
 * explicit medicine name immediately preceding strength/dosage.
 * Omits any field that was not heard. Returns null if fewer than 2 fields exist.
 */
export function extractDosageCard(text, chips = [], myWords = []) {
  if (!text || !Array.isArray(chips) || chips.length === 0) return null;

  let drug = null;
  const tokens = text.split(/\s+/).map((t) => t.replace(/[.,!?;:"'()]+$/g, '')).filter(Boolean);
  const myWordSet = new Set((myWords || []).map((w) => w.toLowerCase()));

  for (const tok of tokens) {
    if (myWordSet.has(tok.toLowerCase())) {
      drug = tok;
      break;
    }
  }

  // Fallback: capitalized word right before a strength chip (e.g. "Paracetamol 500 mg")
  if (!drug) {
    for (let i = 0; i < tokens.length - 1; i++) {
      const t = tokens[i];
      if (
        /^[A-Z][a-z]{3,}$/.test(t) &&
        !NON_DRUG_CAPITALIZED.has(t) &&
        chips.some((c) => c.kind === 'dosage' && c.raw.toLowerCase().includes('mg'))
      ) {
        drug = t;
        break;
      }
    }
  }

  let strength = null;
  let howMany = null;
  let howOften = null;
  let howLong = null;

  for (const c of chips) {
    if (c.kind === 'dosage') {
      if (/\b(mg|ml)\b/i.test(c.display)) strength = c.display;
      else if (/\b(tablet|tablets)\b/i.test(c.display)) howMany = c.display;
      else if (/times a day/i.test(c.display)) howOften = c.display;
    } else if (c.kind === 'duration') {
      howLong = c.display;
    }
  }

  const fieldCount = [drug, strength, howMany, howOften, howLong].filter(Boolean).length;
  if (fieldCount < 2) return null;

  const card = {};
  if (drug) card.drug = drug;
  if (strength) card.strength = strength;
  if (howMany) card.howMany = howMany;
  if (howOften) card.howOften = howOften;
  if (howLong) card.howLong = howLong;
  return card;
}
