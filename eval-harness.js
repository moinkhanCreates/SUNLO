/**
 * SunLo Evaluation Harness (`npm run eval`).
 * Feeds 42 Hinglish counter lines (Roman, Devanagari, and false-positive guards)
 * through applyMyWords + extractChips and prints a value-level accuracy table
 * and per-sentence processing time.
 */

import { extractChips } from './numbers.js';
import { applyMyWords } from './words.js';

const MY_WORDS = ['Metformin', 'passbook'];

const EVAL_DATASET = [
  // Roman Hindi & Hinglish
  { line: 'Ye goli din mein do baar lena hai. Total pachhattar rupaye hue.', expected: ['2 times a day', '₹75'] },
  { line: 'Aapke account mein sattar hazaar rupaye jama hue hain.', expected: ['₹70,000'] },
  { line: 'Aap pandrah tareekh ko aaiye.', expected: ['15th'] },
  { line: 'dedh sau rupaye dijiye', expected: ['₹150'] },
  { line: 'dhai sau', expected: ['250'] },
  { line: 'saadhe teen sau', expected: ['350'] },
  { line: 'ek lakh pachchis hazaar', expected: ['₹1,25,000'] },
  { line: 'dhai hazaar rupaye jama karo', expected: ['₹2,500'] },
  { line: 'sava do sau', expected: ['225'] },
  { line: 'subah 9 baje khana', expected: ['9:00 AM'] },
  { line: 'saadhe paanch baje aana', expected: ['5:30'] },
  { line: 'shaam 6 baje aaiye', expected: ['6:00 PM'] },
  { line: 'teen din tak lena', expected: ['3 days'] },
  { line: 'do hafte baad aana', expected: ['2 weeks'] },
  { line: 'do goli raat ko', expected: ['2 tablets'] },
  { line: 'ek tablet subah shaam', expected: ['1 tablet', '2 times a day'] },
  { line: 'Metformin 500 mg subah dopahar shaam', expected: ['500 mg', '3 times a day'] },
  { line: 'paanch sau mg lena', expected: ['500 mg'] },
  { line: 'das se pandrah percent chhoot', expected: ['10-15%'] },
  { line: 'das se bees rupaye lagenge', expected: ['₹10-20'] },
  { line: 'kal subah aaiye', expected: ['Tomorrow'] },
  { line: 'parso aana', expected: ['Day after tomorrow'] },
  { line: 'agle mahine paanch tareekh', expected: ['Next month, 5th'] },
  { line: '15 August ko aana', expected: ['15th August'] },
  { line: 'pachaas ya pachpan rupaye', expected: ['50', '₹55'] },
  { line: 'saath ya painsath rupaye', expected: ['60', '₹65'] },
  { line: 'assi ya pachasi rupaye', expected: ['80', '₹85'] },
  { line: 'sau percent sahi hai', expected: ['100%'] },

  // Devanagari & cross-script My Words
  { line: 'मेटमोरफ़िज़्म 500 एमजी सुबह शाम पांच दिन', expected: ['500 mg', '2 times a day', '5 days'] },
  { line: 'ये गोली दिन में दो बार लेना है. कुल पचहत्तर रुपये हुए.', expected: ['2 times a day', '₹75'] },
  { line: 'आपके खाते में सत्तर हजार रुपये जमा हुए हैं.', expected: ['₹70,000'] },
  { line: 'आप पंद्रह तारीख को आइए.', expected: ['15th'] },
  { line: 'दस प्रतिशत छूट मिलेगी', expected: ['10%'] },
  { line: 'अगले महीने पांच तारीख', expected: ['Next month, 5th'] },

  // False-positive guards (expected: [])
  { line: 'mere saath aaiye', expected: [] },
  { line: 'paise mujhe do', expected: [] },
  { line: 'kal ki baat hai', expected: [] },
  { line: 'ek baar dekhiye', expected: [] },
  { line: 'saath chaliye', expected: [] },
  { line: 'kal wo aaya tha', expected: [] },
  { line: 'ek ek karke boliye', expected: [] },
  { line: 'मेरे साथ आइए', expected: [] }
];

let exactMatches = 0;
let totalTimeMs = 0;
const errors = [];

for (let i = 0; i < EVAL_DATASET.length; i++) {
  const { line, expected } = EVAL_DATASET[i];
  const t0 = performance.now();
  const afterWords = applyMyWords(line, MY_WORDS);
  const { chips } = extractChips(afterWords, `eval-${i}`);
  const dt = performance.now() - t0;
  totalTimeMs += dt;

  const actual = chips.map((c) => c.display);
  const ok =
    actual.length === expected.length &&
    actual.every((v, idx) => v === expected[idx]);

  if (ok) {
    exactMatches += 1;
  } else {
    errors.push({
      index: i + 1,
      line,
      expected: expected.join(', ') || '(none)',
      actual: actual.join(', ') || '(none)'
    });
  }
}

const pct = ((exactMatches / EVAL_DATASET.length) * 100).toFixed(1);
const avgMs = (totalTimeMs / EVAL_DATASET.length).toFixed(3);

console.log(`\nSunLo Number & MyWords Eval (${EVAL_DATASET.length} lines)`);
console.log(`Exact line-level match: ${exactMatches}/${EVAL_DATASET.length} (${pct}%)`);
console.log(`Avg per-sentence processing time: ${avgMs} ms\n`);

if (errors.length === 0) {
  console.log('Value-level errors: 0');
} else {
  console.table(errors);
}
