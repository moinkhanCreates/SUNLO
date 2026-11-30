import { describe, it, expect } from 'vitest';
import { matchCommand, normalizeCommandText } from './voiceCommands.js';

describe('SunLo Voice Command Matcher (Phase P & R2)', () => {
  const openStandard = { hasOpenCard: true, isConfusableCard: false, isNumpadOpen: false };
  const openConfusable = { hasOpenCard: true, isConfusableCard: true, isNumpadOpen: false };
  const noCard = { hasOpenCard: false, isConfusableCard: false, isNumpadOpen: false };
  const numpadOpen = { hasOpenCard: true, isConfusableCard: false, isNumpadOpen: true };

  const table = [
    // yes
    ['haan', 'yes'], ['ha', 'yes'], ['haanji', 'yes'], ['haan ji', 'yes'], ['ji haan', 'yes'],
    ['yes', 'yes'], ['yeah', 'yes'], ['theek hai', 'yes'], ['sahi hai', 'yes'],
    ['हाँ', 'yes'], ['हां', 'yes'], ['हा', 'yes'], ['हाँ जी', 'yes'], ['जी हाँ', 'yes'],
    ['यस', 'yes'], ['येस', 'yes'], ['ठीक है', 'yes'], ['सही है', 'yes'],
    // no
    ['nahi', 'no'], ['nahin', 'no'], ['nahi ji', 'no'], ['no', 'no'], ['galat', 'no'],
    ['नहीं', 'no'], ['नही', 'no'], ['नो', 'no'], ['गलत', 'no'],
    // skip
    ['skip', 'skip'], ['skipp', 'skip'], ['chhodo', 'skip'], ['chhod do', 'skip'], ['agla', 'skip'], ['next', 'skip'],
    ['स्किप', 'skip'], ['स्कीप', 'skip'], ['स्किप्', 'skip'], ['छोड़ो', 'skip'], ['छोड़ दो', 'skip'], ['अगला', 'skip'], ['नेक्स्ट', 'skip'],
    // slow
    ['dheere boliye', 'slow'], ['dheere bolo', 'slow'], ['slowly', 'slow'], ['धीरे बोलिए', 'slow'], ['धीरे बोलो', 'slow'],
    // repeat
    ['dobara', 'repeat'], ['phir se', 'repeat'], ['repeat', 'repeat'], ['दोबारा', 'repeat'], ['फिर से', 'repeat'],
    // stop
    ['band karo', 'stop'], ['stop', 'stop'], ['बंद करो', 'stop'], ['स्टॉप', 'stop']
  ];

  it.each(table)('matches "%s" -> %s when standard card is open', (utterance, expected) => {
    expect(matchCommand(`${utterance}।`, openStandard)).toBe(expected);
  });

  it('normalizes chandrabindu/anusvara, nukta, zero-width chars, and danda', () => {
    expect(normalizeCommandText('हाँ\u200B।')).toBe(normalizeCommandText('हां'));
    expect(normalizeCommandText('छोड़ो!')).toBe(normalizeCommandText('छोडो'));
  });

  it('rejects yes/no/skip when no confirmation card is open', () => {
    expect(matchCommand('haan', noCard)).toBeNull();
    expect(matchCommand('स्किप', noCard)).toBeNull();
    expect(matchCommand('nahi', noCard)).toBeNull();
  });

  it('rejects yes on a confusable card while allowing no and skip', () => {
    expect(matchCommand('haan', openConfusable)).toBeNull();
    expect(matchCommand('हाँ', openConfusable)).toBeNull();
    expect(matchCommand('nahi', openConfusable)).toBe('no');
    expect(matchCommand('skip', openConfusable)).toBe('skip');
  });

  it('ignores all voice commands while the number pad is open', () => {
    expect(matchCommand('haan', numpadOpen)).toBeNull();
    expect(matchCommand('nahi', numpadOpen)).toBeNull();
    expect(matchCommand('skip', numpadOpen)).toBeNull();
    expect(matchCommand('dheere boliye', numpadOpen)).toBeNull();
    expect(matchCommand('dobara', numpadOpen)).toBeNull();
    expect(matchCommand('band karo', numpadOpen)).toBeNull();
  });

  const falsePositives = [
    'मैं हाँ बोल रहा था',
    'skip karna mat',
    'haan ji aapka total pachhattar hai',
    'nahi nahi galat number hai',
    'main yes bol raha tha kal',
    'ha ha ha',
    'हाँ हाँ हाँ'
  ];

  it.each(falsePositives)('rejects false-positive sentence "%s"', (sentence) => {
    expect(matchCommand(sentence, openStandard)).toBeNull();
  });
});
