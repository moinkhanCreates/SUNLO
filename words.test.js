// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import {
  getMyWords,
  addMyWord,
  removeMyWord,
  applyMyWords,
  phoneticKey,
  normalizedSimilarity,
  renderInScript
} from './words.js';
import { extractChips, extractDosageCard } from './numbers.js';

describe('SunLo My Words (Cross-Script Phonetic Matching & Persistence)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('maps Devanagari and Roman spellings to a common phonetic key', () => {
    expect(phoneticKey('पासबुक')).toBe('pasbuk');
    expect(phoneticKey('passbook')).toBe('pasbuk');
    expect(phoneticKey('मेटमोरफ़िज़्म').startsWith('met')).toBe(true);
  });

  it('matches "मेटमोरफ़िज़्म" -> Metformin and "पासबुक" -> passbook at >= 0.8 similarity', () => {
    expect(normalizedSimilarity('मेटमोरफ़िज़्म', 'Metformin')).toBeGreaterThanOrEqual(0.8);
    expect(applyMyWords('मेटमोरफ़िज़्म 500 एमजी सुबह शाम', ['Metformin'])).toBe(
      'Metformin 500 एमजी सुबह शाम'
    );
    expect(applyMyWords('अपनी पासबुक दिखाइए', ['passbook'])).toBe('अपनी passbook दिखाइए');
  });

  it('does NOT replace unrelated words', () => {
    expect(applyMyWords('metadata metaphor namaste', ['Metformin', 'passbook'])).toBe(
      'metadata metaphor namaste'
    );
  });

  it('handles duplicates and persists vocabulary in localStorage', () => {
    addMyWord('Metformin');
    addMyWord('metformin'); // case-insensitive duplicate
    addMyWord('passbook');
    expect(getMyWords()).toEqual(['Metformin', 'passbook']);

    removeMyWord('passbook');
    expect(getMyWords()).toEqual(['Metformin']);
  });

  it('shows matched drug name in structured dosage card', () => {
    const corrected = applyMyWords('मेटमोरफ़िज़्म 500 एमजी एक टैबलेट सुबह शाम पांच दिन', ['Metformin']);
    const { chips } = extractChips(corrected);
    expect(extractDosageCard(corrected, chips, ['Metformin'])).toEqual({
      drug: 'Metformin',
      strength: '500 mg',
      howMany: '1 tablet',
      howOften: '2 times a day',
      howLong: '5 days'
    });
  });

  const scriptSentences = [
    'Ye goli din mein do baar lena hai.',
    'Total pachhattar rupaye hue.',
    'Aapke account mein sattar hazaar rupaye jama hue hain.',
    'Aap pandrah tareekh ko aaiye.',
    'Metformin 500 mg ek goli subah shaam paanch din tak',
    'ये गोली दिन में दो बार लेना है।',
    'कुल पचहत्तर रुपये हुए।',
    'आपके खाते में सत्तर हजार रुपये जमा हुए हैं।',
    'आप पंद्रह तारीख को आइए।',
    'passbook और bill साथ लाइए।',
    '15 August ko subah 9 baje aaiye.',
    'das se pandrah percent chhoot milegi.',
    'dedh sau rupaye wapas lijiye.',
    'dhai hazaar rupaye jama karna hai.',
    'pachaas ya pachpan rupaye dijiye.'
  ];

  it.each(scriptSentences)(
    'Phase Q: preserves token count, English/MyWords, and chip values across script toggle for "%s"',
    (sentence) => {
      const origTokens = sentence.trim().split(/\s+/);
      const deva = renderInScript(sentence, 'devanagari', ['Metformin', 'passbook']);
      const roman = renderInScript(deva, 'roman', ['Metformin', 'passbook']);

      expect(deva.trim().split(/\s+/)).toHaveLength(origTokens.length);
      expect(roman.trim().split(/\s+/)).toHaveLength(origTokens.length);

      // Chip values stay identical regardless of display script
      const origChips = extractChips(sentence).chips.map((c) => c.display);
      const devaChips = extractChips(deva).chips.map((c) => c.display);
      expect(devaChips).toEqual(origChips);

      if (sentence.includes('Metformin')) expect(deva).toContain('Metformin');
      if (sentence.includes('passbook')) expect(roman).toContain('passbook');
      if (sentence.includes('account')) expect(deva).toContain('account');
      if (sentence.includes('bill')) expect(roman).toContain('bill');
      if (sentence.includes('।')) expect(roman).toContain('.');
    }
  );
});
