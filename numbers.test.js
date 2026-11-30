import { describe, it, expect } from 'vitest';
import { extractChips, extractDosageCard, formatIndianNumber } from './numbers.js';

describe('SunLo Rule-Based Number Engine', () => {
  describe('All 7 required README examples', () => {
    it('converts "pachhattar rupaye" to ₹75', () => {
      const res = extractChips('Total pachhattar rupaye hue.');
      expect(res.chips).toHaveLength(1);
      expect(res.chips[0].display).toBe('₹75');
      expect(res.chips[0].kind).toBe('currency');
    });

    it('converts "dedh sau" to 150', () => {
      const res = extractChips('dedh sau');
      expect(res.chips[0].display).toBe('150');
    });

    it('converts "dhai sau" to 250', () => {
      const res = extractChips('dhai sau');
      expect(res.chips[0].display).toBe('250');
    });

    it('converts "saadhe teen sau" to 350', () => {
      const res = extractChips('saadhe teen sau');
      expect(res.chips[0].display).toBe('350');
    });

    it('converts "ek lakh pachchis hazaar" to ₹1,25,000 with Indian grouping', () => {
      const res = extractChips('ek lakh pachchis hazaar');
      expect(res.chips[0].display).toBe('₹1,25,000');
      expect(res.chips[0].kind).toBe('currency');
    });

    it('converts "din mein do baar" to 2 times a day', () => {
      const res = extractChips('Ye goli din mein do baar lena hai.');
      expect(res.chips[0].display).toBe('2 times a day');
      expect(res.chips[0].kind).toBe('dosage');
    });

    it('converts "pandrah tareekh" to 15th', () => {
      const res = extractChips('Aap pandrah tareekh ko aaiye.');
      expect(res.chips[0].display).toBe('15th');
      expect(res.chips[0].kind).toBe('date');
    });
  });

  describe('Confusable Hindi number pairs', () => {
    it('distinguishes sattar (70) and pachhattar (75)', () => {
      expect(extractChips('sattar').chips[0].value).toBe(70);
      expect(extractChips('pachhattar').chips[0].value).toBe(75);
    });

    it('distinguishes pachaas (50) and pachpan (55)', () => {
      expect(extractChips('pachaas').chips[0].value).toBe(50);
      expect(extractChips('pachpan').chips[0].value).toBe(55);
    });

    it('distinguishes saath (60) and painsath (65)', () => {
      expect(extractChips('saath').chips[0].value).toBe(60);
      expect(extractChips('painsath').chips[0].value).toBe(65);
    });

    it('distinguishes assi (80) and pachasi (85)', () => {
      expect(extractChips('assi').chips[0].value).toBe(80);
      expect(extractChips('pachasi').chips[0].value).toBe(85);
    });
  });

  describe('Hindi & English numbers 0 to 100', () => {
    const samples = [
      ['shunya', 0], ['ek', 1], ['do', 2], ['teen', 3], ['chaar', 4],
      ['paanch', 5], ['das', 10], ['pandrah', 15], ['bees', 20],
      ['pachchis', 25], ['tees', 30], ['paintees', 35], ['chaalees', 40],
      ['paintaalees', 45], ['pachaas', 50], ['pachpan', 55], ['saath', 60],
      ['painsath', 65], ['sattar', 70], ['pachhattar', 75], ['assi', 80],
      ['pachasi', 85], ['nabbe', 90], ['pachaanve', 95], ['ninyaanve', 99],
      ['zero', 0], ['one', 1], ['ten', 10], ['twenty five', 25],
      ['fifty', 50], ['seventy five', 75], ['hundred', 100]
    ];

    it.each(samples)('parses "%s" as %i', (word, expected) => {
      const res = extractChips(word);
      expect(res.chips).toHaveLength(1);
      expect(res.chips[0].value).toBe(expected);
    });
  });

  describe('Multipliers, fractions, Indian grouping & Devanagari', () => {
    it('handles sau, hazaar, lakh, and sava', () => {
      expect(extractChips('teen sau').chips[0].value).toBe(300);
      expect(extractChips('sattar hazaar rupaye').chips[0].display).toBe('₹70,000');
      expect(extractChips('sava sau').chips[0].value).toBe(125);
      expect(extractChips('sava do hazaar').chips[0].value).toBe(2250);
    });

    it('formats Indian grouping properly', () => {
      expect(formatIndianNumber(1000)).toBe('1,000');
      expect(formatIndianNumber(70000)).toBe('70,000');
      expect(formatIndianNumber(125000)).toBe('1,25,000');
      expect(formatIndianNumber(1250000)).toBe('12,50,000');
    });

    it('handles Devanagari Hindi numbers', () => {
      expect(extractChips('पचहत्तर रुपये').chips[0].display).toBe('₹75');
      expect(extractChips('सत्तर हजार रुपये').chips[0].display).toBe('₹70,000');
      expect(extractChips('पंद्रह तारीख').chips[0].display).toBe('15th');
    });
  });

  describe('Context & boundary conditions', () => {
    it('does not treat every number as currency', () => {
      const res = extractChips('teen sau');
      expect(res.chips[0].kind).toBe('number');
      expect(res.chips[0].display).toBe('300');
    });

    it('keeps adjacent independent numbers separate', () => {
      const res = extractChips('pachhattar rupaye aur pandrah tareekh');
      expect(res.chips).toHaveLength(2);
      expect(res.chips[0].display).toBe('₹75');
      expect(res.chips[1].display).toBe('15th');
    });

    it('ignores non-numeric text and handles empty input', () => {
      expect(extractChips('').chips).toHaveLength(0);
      expect(extractChips('Namaste aap kaise hain').chips).toHaveLength(0);
    });
  });

  describe('Step 2 upgrades: confusable metadata, times, durations, dosages, percents, ranges, dates', () => {
    it('attaches confusable pair metadata for 70/75, 50/55, 60/65, 80/85 and scaled values', () => {
      const c75 = extractChips('pachhattar rupaye').chips[0];
      expect(c75.confusable).toMatchObject({
        value: 75,
        alternativeValue: 70,
        alternativeDisplay: '₹70'
      });

      const c70k = extractChips('sattar hazaar rupaye').chips[0];
      expect(c70k.confusable).toMatchObject({
        value: 70000,
        alternativeValue: 75000,
        alternativeDisplay: '₹75,000'
      });

      expect(extractChips('pachpan').chips[0].confusable.alternativeValue).toBe(50);
      expect(extractChips('painsath').chips[0].confusable.alternativeValue).toBe(60);
      expect(extractChips('pachasi').chips[0].confusable.alternativeValue).toBe(80);
    });

    it('parses dhai hazaar and sava do sau', () => {
      expect(extractChips('dhai hazaar rupaye').chips[0].display).toBe('₹2,500');
      expect(extractChips('sava do sau').chips[0].display).toBe('225');
    });

    it('parses times with AM/PM hints', () => {
      const t1 = extractChips('subah 9 baje').chips[0];
      expect(t1.kind).toBe('time');
      expect(t1.display).toBe('9:00 AM');

      const t2 = extractChips('saadhe paanch baje').chips[0];
      expect(t2.kind).toBe('time');
      expect(t2.display).toBe('5:30');

      const t3 = extractChips('shaam 6 baje').chips[0];
      expect(t3.kind).toBe('time');
      expect(t3.display).toBe('6:00 PM');
    });

    it('parses durations (teen din, do hafte)', () => {
      const d1 = extractChips('teen din tak lena').chips[0];
      expect(d1.kind).toBe('duration');
      expect(d1.display).toBe('3 days');

      const d2 = extractChips('do hafte baad aana').chips[0];
      expect(d2.kind).toBe('duration');
      expect(d2.display).toBe('2 weeks');
    });

    it('parses tablet counts, subah shaam, subah dopahar shaam, and mg strength', () => {
      expect(extractChips('do goli raat ko').chips[0].display).toBe('2 tablets');
      expect(extractChips('ek tablet').chips[0].display).toBe('1 tablet');
      expect(extractChips('subah shaam lena').chips[0].display).toBe('2 times a day');
      expect(extractChips('subah dopahar shaam').chips[0].display).toBe('3 times a day');
      expect(extractChips('paanch sau mg').chips[0].display).toBe('500 mg');
      expect(extractChips('Metformin 500 mg').chips[0].display).toBe('500 mg');
    });

    it('parses percentages and ranges', () => {
      expect(extractChips('das percent').chips[0].display).toBe('10%');
      expect(extractChips('10% chhoot').chips[0].display).toBe('10%');
      expect(extractChips('das se pandrah').chips[0].display).toBe('10-15');
      expect(extractChips('das se pandrah percent').chips[0].display).toBe('10-15%');
    });

    it('parses relative dates, month names, and combined dates', () => {
      expect(extractChips('kal subah aaiye').chips[0].display).toBe('Tomorrow');
      expect(extractChips('parso aana').chips[0].display).toBe('Day after tomorrow');
      expect(extractChips('agle mahine paanch tareekh').chips[0].display).toBe('Next month, 5th');
      expect(extractChips('15 August').chips[0].display).toBe('15th August');
      expect(extractChips('January 1').chips[0].display).toBe('1st January');
      expect(extractChips('पंद्रह अगस्त').chips[0].display).toBe('15th August');
    });
  });

  describe('Fix A: False-positive guards & structured dosage card', () => {
    it('does not treat "saath" (with) in "mere saath aaiye" as 60', () => {
      expect(extractChips('mere saath aaiye').chips).toHaveLength(0);
    });

    it('does not treat "do" (give) in "paise mujhe do" as 2', () => {
      expect(extractChips('paise mujhe do').chips).toHaveLength(0);
    });

    it('does not treat past "kal ki baat hai" as Tomorrow', () => {
      expect(extractChips('kal ki baat hai').chips).toHaveLength(0);
    });

    it('treats "assi saal purana hai" as number 80 (not currency)', () => {
      const res = extractChips('assi saal purana hai');
      expect(res.chips).toHaveLength(1);
      expect(res.chips[0].kind).toBe('number');
      expect(res.chips[0].display).toBe('80');
      expect(res.chips[0].status).toBe('unconfirmed');
    });

    it('does not treat conversational "ek baar dekhiye" as a dosage', () => {
      expect(extractChips('ek baar dekhiye').chips).toHaveLength(0);
    });

    it('treats "sau percent sahi hai" as 100% percent (not ₹100)', () => {
      const res = extractChips('sau percent sahi hai');
      expect(res.chips).toHaveLength(1);
      expect(res.chips[0].kind).toBe('percent');
      expect(res.chips[0].display).toBe('100%');
    });

    it('treats "pachaas log the" as number 50 (not currency)', () => {
      const res = extractChips('pachaas log the');
      expect(res.chips).toHaveLength(1);
      expect(res.chips[0].kind).toBe('number');
      expect(res.chips[0].display).toBe('50');
    });

    it('extracts structured dosage card only from heard fields without guessing', () => {
      const line = 'Metformin 500 mg ek tablet subah shaam paanch din';
      const { chips } = extractChips(line);
      const card = extractDosageCard(line, chips, ['Metformin']);
      expect(card).toEqual({
        drug: 'Metformin',
        strength: '500 mg',
        howMany: '1 tablet',
        howOften: '2 times a day',
        howLong: '5 days'
      });

      const partial = '500 mg subah shaam';
      const partialRes = extractChips(partial);
      expect(extractDosageCard(partial, partialRes.chips, [])).toEqual({
        strength: '500 mg',
        howOften: '2 times a day'
      });
    });
  });

  describe('Fix D: Additional false-positive and ambiguous count checks', () => {
    it('ignores "saath chaliye" (no chip)', () => {
      expect(extractChips('saath chaliye').chips).toHaveLength(0);
    });

    it('extracts 2 from "mujhe do minute dijiye" (real number, unconfirmed)', () => {
      const res = extractChips('mujhe do minute dijiye');
      expect(res.chips).toHaveLength(1);
      expect(res.chips[0].display).toBe('2');
      expect(res.chips[0].status).toBe('unconfirmed');
    });

    it('ignores "unke saath" (with) and extracts only 2 in "unke saath do log aaye"', () => {
      const res = extractChips('unke saath do log aaye');
      expect(res.chips).toHaveLength(1);
      expect(res.chips[0].display).toBe('2');
      expect(res.chips[0].kind).toBe('number');
    });

    it('parses "kal aana" as Tomorrow and ignores past "kal wo aaya tha"', () => {
      expect(extractChips('kal aana').chips[0].display).toBe('Tomorrow');
      expect(extractChips('kal wo aaya tha').chips).toHaveLength(0);
    });

    it('extracts 30 as number (not currency) from "tees saal ka hai"', () => {
      const res = extractChips('tees saal ka hai');
      expect(res.chips).toHaveLength(1);
      expect(res.chips[0].display).toBe('30');
      expect(res.chips[0].kind).toBe('number');
    });

    it('ignores "ek ek karke boliye" (no chip)', () => {
      expect(extractChips('ek ek karke boliye').chips).toHaveLength(0);
    });

    it('extracts 3 as number (not currency) from "teen cheezein hain"', () => {
      const res = extractChips('teen cheezein hain');
      expect(res.chips).toHaveLength(1);
      expect(res.chips[0].display).toBe('3');
      expect(res.chips[0].kind).toBe('number');
    });
  });

  describe('Phase A: Full Devanagari unit, confusable, false-positive, and demo support', () => {
    it('parses Devanagari strength, tablet, duration, time, percent, and date units', () => {
      expect(extractChips('500 एमजी').chips[0].display).toBe('500 mg');
      expect(extractChips('500 मिलीग्राम').chips[0].display).toBe('500 mg');
      expect(extractChips('10 एमएल').chips[0].display).toBe('10 ml');
      expect(extractChips('दो गोली').chips[0].display).toBe('2 tablets');
      expect(extractChips('एक टैबलेट').chips[0].display).toBe('1 tablet');
      expect(extractChips('तीन दिन').chips[0].display).toBe('3 days');
      expect(extractChips('दो हफ्ते').chips[0].display).toBe('2 weeks');
      expect(extractChips('सुबह 9 बजे').chips[0].display).toBe('9:00 AM');
      expect(extractChips('दस प्रतिशत').chips[0].display).toBe('10%');
      expect(extractChips('दस परसेंट').chips[0].display).toBe('10%');
      expect(extractChips('सुबह शाम').chips[0].display).toBe('2 times a day');
      expect(extractChips('कल आना').chips[0].display).toBe('Tomorrow');
      expect(extractChips('परसों आना').chips[0].display).toBe('Day after tomorrow');
      expect(extractChips('अगले महीने पांच तारीख').chips[0].display).toBe('Next month, 5th');
    });

    it('parses Devanagari confusables and fractions', () => {
      expect(extractChips('पचास').chips[0].value).toBe(50);
      expect(extractChips('पचपन').chips[0].value).toBe(55);
      expect(extractChips('साठ').chips[0].value).toBe(60);
      expect(extractChips('पैंसठ').chips[0].value).toBe(65);
      expect(extractChips('सत्तर').chips[0].value).toBe(70);
      expect(extractChips('पचहत्तर').chips[0].value).toBe(75);
      expect(extractChips('अस्सी').chips[0].value).toBe(80);
      expect(extractChips('पचासी').chips[0].value).toBe(85);
      expect(extractChips('डेढ़ सौ').chips[0].value).toBe(150);
      expect(extractChips('ढाई सौ').chips[0].value).toBe(250);
      expect(extractChips('सवा सौ').chips[0].value).toBe(125);
      expect(extractChips('साढ़े तीन सौ').chips[0].value).toBe(350);
    });

    it('keeps false-positive guards working in Devanagari', () => {
      expect(extractChips('मेरे साथ आइए').chips).toHaveLength(0);
      expect(extractChips('पैसे मुझे दो').chips).toHaveLength(0);
      expect(extractChips('कल की बात है').chips).toHaveLength(0);
    });

    it('parses Devanagari versions of all 3 demo lines and builds dosage card', () => {
      const pharmacy = extractChips('ये गोली दिन में दो बार लेना है. कुल पचहत्तर रुपये हुए.');
      expect(pharmacy.chips.map((c) => c.display)).toEqual(['2 times a day', '₹75']);

      const bank = extractChips('आपके खाते में सत्तर हजार रुपये जमा हुए हैं.');
      expect(bank.chips[0].display).toBe('₹70,000');

      const office = extractChips('आप पंद्रह तारीख को आइए.');
      expect(office.chips[0].display).toBe('15th');

      const line = 'Metformin 500 एमजी एक टैबलेट सुबह शाम पांच दिन';
      const { chips } = extractChips(line);
      expect(extractDosageCard(line, chips, ['Metformin'])).toEqual({
        drug: 'Metformin',
        strength: '500 mg',
        howMany: '1 tablet',
        howOften: '2 times a day',
        howLong: '5 days'
      });
    });
  });
});
