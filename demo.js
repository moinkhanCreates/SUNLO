/**
 * Scripted Demo Mode for SunLo.
 * Feeds the three specified counter conversations through the exact same
 * captioning, My Words, voice-command, and number-extraction pipeline without a microphone.
 */

export const DEMO_SCENARIOS = [
  {
    id: 'pharmacy',
    label: 'Pharmacy (दवाई दुकान)',
    sublabel: 'Elderly dosage & ₹75 bill / बुजुर्गों की खुराक और बिल',
    lines: [
      'Ye goli din mein do baar lena hai.',
      'Total pachhattar rupaye hue.'
    ],
    voiceReplies: [
      { delayMs: 1300, text: 'haan' },
      { delayMs: 4900, text: 'skip' },
      { delayMs: 8500, text: 'band karo' }
    ]
  },
  {
    id: 'bank',
    label: 'Bank Counter (बैंक काउंटर)',
    sublabel: 'Elderly passbook deposit / ₹70,000 जमा की सरल पुष्टि',
    lines: [
      'Aapke account mein sattar hazaar rupaye jama hue hain.'
    ],
    voiceReplies: [
      { delayMs: 1300, text: 'skip' },
      { delayMs: 4900, text: 'band karo' }
    ]
  },
  {
    id: 'marathi_clinic',
    label: 'Marathi Clinic (दवाखाना)',
    sublabel: 'आई-वडिलांसाठी सोप्या भाषेत औषध व ₹75 बिल',
    lines: [
      'ही गोळी दिवसातून दोन वेळा घ्या, तुमचं बिल पंचाहत्तर रुपये झालं आहे.'
    ],
    voiceReplies: [
      { delayMs: 1400, text: 'haan' },
      { delayMs: 5000, text: 'band karo' }
    ]
  },
  {
    id: 'office',
    label: 'Aadhaar / Office (सरकारी कार्यालय)',
    sublabel: 'Appointment date / पंद्रह तारीख की तारीख चिप',
    lines: [
      'Aap pandrah tareekh ko aaiye.'
    ],
    voiceReplies: [
      { delayMs: 1300, text: 'haan' },
      { delayMs: 4900, text: 'band karo' }
    ]
  }
];

/**
 * Run a scripted demo scenario sequentially through the live caption callback.
 * Optionally emits scripted staff voice replies to test the hands-free voice flow.
 */
export function runDemoScenario(scenarioId, { withVoiceReplies = false, onLine, onComplete }) {
  const scenario = DEMO_SCENARIOS.find((s) => s.id === scenarioId);
  if (!scenario) {
    onComplete?.();
    return () => {};
  }

  let cancelled = false;
  const timers = [];

  scenario.lines.forEach((line, index) => {
    const t = setTimeout(() => {
      if (cancelled) return;
      onLine({
        text: line,
        words: null,
        isFinal: true,
        mode: 'offline'
      });
      if (!withVoiceReplies && index === scenario.lines.length - 1) {
        onComplete?.();
      }
    }, index * 1100 + 250);
    timers.push(t);
  });

  if (withVoiceReplies && Array.isArray(scenario.voiceReplies)) {
    const baseOffset = scenario.lines.length * 1100 + 400;
    scenario.voiceReplies.forEach((reply, idx) => {
      const t = setTimeout(() => {
        if (cancelled) return;
        onLine({
          text: reply.text,
          words: null,
          isFinal: true,
          mode: 'offline'
        });
        if (idx === scenario.voiceReplies.length - 1) {
          onComplete?.();
        }
      }, baseOffset + reply.delayMs);
      timers.push(t);
    });
  }

  return () => {
    cancelled = true;
    timers.forEach((t) => clearTimeout(t));
  };
}
