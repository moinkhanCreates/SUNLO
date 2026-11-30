import React, { useState, useEffect, useRef, useCallback } from 'react';
import { extractChips, extractDosageCard, formatIndianNumber, formatOrdinal } from './numbers.js';
import {
  getMyWords,
  addMyWord,
  removeMyWord,
  applyMyWords,
  renderInScript
} from './words.js';
import { DEMO_SCENARIOS, runDemoScenario } from './demo.js';
import { createSpeechEngine, checkLocalModelAvailable } from './speech.js';
import { matchCommand, normalizeCommandText } from './voiceCommands.js';

function isRangeChip(chip) {
  return Boolean(chip && (chip.kind === 'range' || String(chip.value).includes('-')));
}

function formatCorrectedValue(chip, rawInput) {
  const cleaned = rawInput.trim();
  if (!cleaned) return { ok: false, error: 'Enter a value' };

  if (chip.kind === 'time') {
    const timeMatch = cleaned.match(/^(\d{1,2})(?::(\d{1,2}))?$/);
    if (!timeMatch) return { ok: false, error: 'Enter time like 5:30 or 9' };
    const hrs = Number(timeMatch[1]);
    const mins = timeMatch[2] !== undefined ? Number(timeMatch[2]) : 0;
    if (hrs < 0 || hrs > 23 || mins < 0 || mins > 59) {
      return { ok: false, error: 'Enter a valid time' };
    }
    const suffix = chip.display.endsWith('AM') ? ' AM' : chip.display.endsWith('PM') ? ' PM' : '';
    return { ok: true, display: `${hrs}:${String(mins).padStart(2, '0')}${suffix}` };
  }

  const num = Number(cleaned);
  if (Number.isNaN(num)) return { ok: true, display: cleaned };

  if (chip.kind === 'date') {
    if (!Number.isInteger(num) || num < 1 || num > 31) {
      return { ok: false, error: 'Enter a day between 1 and 31' };
    }
    return { ok: true, display: formatOrdinal(num) };
  }

  if (chip.kind === 'percent') return { ok: true, display: `${num}%` };
  if (chip.kind === 'currency') return { ok: true, display: `₹${formatIndianNumber(num)}` };
  if (chip.kind === 'duration') {
    if (chip.display.includes('week')) return { ok: true, display: `${num} ${num === 1 ? 'week' : 'weeks'}` };
    if (chip.display.includes('month')) return { ok: true, display: `${num} ${num === 1 ? 'month' : 'months'}` };
    return { ok: true, display: `${num} ${num === 1 ? 'day' : 'days'}` };
  }
  if (chip.kind === 'dosage') {
    if (chip.display.includes('times a day')) return { ok: true, display: `${num} times a day` };
    if (chip.display.includes('tablet')) return { ok: true, display: `${num} ${num === 1 ? 'tablet' : 'tablets'}` };
    if (chip.display.endsWith('mg')) return { ok: true, display: `${num} mg` };
    if (chip.display.endsWith('ml')) return { ok: true, display: `${num} ml` };
    return { ok: true, display: String(num) };
  }
  return { ok: true, display: formatIndianNumber(num) };
}

function formatRangeCorrection(chip, fromRaw, toRaw) {
  const a = Number(fromRaw.trim());
  const b = Number(toRaw.trim());
  if (!fromRaw.trim() || !toRaw.trim() || Number.isNaN(a) || Number.isNaN(b)) {
    return { ok: false, error: 'Enter both range values' };
  }
  if (chip.kind === 'percent') return { ok: true, display: `${a}-${b}%`, value: `${a}-${b}` };
  if (chip.kind === 'currency') return { ok: true, display: `₹${formatIndianNumber(a)}-${formatIndianNumber(b)}`, value: `${a}-${b}` };
  if (chip.kind === 'duration') {
    const unit = chip.display.includes('week') ? 'weeks' : chip.display.includes('month') ? 'months' : 'days';
    return { ok: true, display: `${a}-${b} ${unit}`, value: `${a}-${b}` };
  }
  return { ok: true, display: `${formatIndianNumber(a)}-${formatIndianNumber(b)}`, value: `${a}-${b}` };
}

function DosageCardView({ card }) {
  const fields = [
    ['Drug', card.drug],
    ['Strength', card.strength],
    ['How many', card.howMany],
    ['How often', card.howOften],
    ['How long', card.howLong]
  ].filter(([, val]) => Boolean(val));

  if (fields.length === 0) return null;

  return (
    <div className="p-3.5 rounded-2xl bg-surface-secondary border border-border">
      <div className="text-[14px] font-bold uppercase tracking-wide text-text-secondary mb-2">
        Dosage Summary (heard)
      </div>
      <div className="grid grid-cols-2 gap-2">
        {fields.map(([label, val]) => (
          <div key={label} className="bg-surface rounded-xl px-3 py-2 border border-border">
            <div className="text-[13px] text-text-secondary">{label}</div>
            <div className="text-[18px] font-bold text-text-primary">{val}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function formatKeyFactsText(chips = [], dosageCards = []) {
  const lines = ['SunLo — Key Facts'];

  if (dosageCards.length > 0) {
    lines.push('', 'Dosage Summary:');
    for (const dc of dosageCards) {
      const parts = [dc.drug, dc.strength, dc.howMany, dc.howOften, dc.howLong].filter(Boolean);
      if (parts.length > 0) lines.push(`- ${parts.join(' • ')}`);
    }
  }

  lines.push('', 'Values:');
  if (chips.length === 0) {
    lines.push('- No numbers, dosages, or dates detected.');
  } else {
    for (const chip of chips) {
      const statusLabel =
        chip.status === 'confirmed'
          ? '✓ Confirmed'
          : chip.status === 'corrected'
          ? `✓ Corrected by staff (was ${chip.originalDisplay})`
          : '⚠ Unconfirmed';
      lines.push(`- ${chip.display} [${chip.kind}] — ${statusLabel}`);
    }
  }

  return lines.join('\n');
}

const KIND_LABELS = {
  currency: 'Amount',
  dosage: 'Dosage',
  date: 'Date',
  time: 'Time',
  duration: 'Duration',
  percent: 'Percent',
  range: 'Range',
  number: 'Number'
};

function VoiceWaveBrandIcon({ className = 'w-9 h-9' }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
      <rect width="40" height="40" rx="12" fill="#315C4B" />
      <path
        d="M8 20c0-1.1.9-2 2-2s2 .9 2 2v0c0 1.1-.9 2-2 2s-2-.9-2-2zM14 14c0-1.1.9-2 2-2s2 .9 2 2v12c0 1.1-.9 2-2 2s-2-.9-2-2V14zM20 9c0-1.1.9-2 2-2s2 .9 2 2v22c0 1.1-.9 2-2 2s-2-.9-2-2V9zM26 14c0-1.1.9-2 2-2s2 .9 2 2v12c0 1.1-.9 2-2 2s-2-.9-2-2V14zM32 20c0-1.1.9-2 2-2s2 .9 2 2v0c0 1.1-.9 2-2 2s-2-.9-2-2z"
        fill="#FFB300"
      />
      <circle cx="20" cy="20" r="3" fill="#FFFFFF" />
    </svg>
  );
}

function LiveBackgroundWaves() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let animId;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', onResize);

    let step = 0;

    const render = () => {
      step += 0.015;
      ctx.clearRect(0, 0, width, height);

      // Wave 1 - Calm Emerald/Teal Voice Wave
      ctx.beginPath();
      ctx.moveTo(0, height * 0.25);
      for (let x = 0; x <= width; x += 15) {
        const y =
          height * 0.22 +
          Math.sin(x * 0.004 + step) * 28 +
          Math.cos(x * 0.008 + step * 0.7) * 16;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      const grad1 = ctx.createLinearGradient(0, height * 0.15, 0, height);
      grad1.addColorStop(0, 'rgba(49, 92, 75, 0.09)');
      grad1.addColorStop(1, 'rgba(49, 92, 75, 0.02)');
      ctx.fillStyle = grad1;
      ctx.fill();

      // Wave 2 - Warm Amber Counter Wave
      ctx.beginPath();
      ctx.moveTo(0, height * 0.65);
      for (let x = 0; x <= width; x += 15) {
        const y =
          height * 0.68 +
          Math.sin(x * 0.005 - step * 1.1) * 32 +
          Math.cos(x * 0.003 + step * 0.6) * 20;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      const grad2 = ctx.createLinearGradient(0, height * 0.55, 0, height);
      grad2.addColorStop(0, 'rgba(255, 179, 0, 0.13)');
      grad2.addColorStop(1, 'rgba(255, 179, 0, 0.02)');
      ctx.fillStyle = grad2;
      ctx.fill();

      animId = requestAnimationFrame(render);
    };

    render();

    return () => {
      window.removeEventListener('resize', onResize);
      cancelAnimationFrame(animId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-0 w-full h-full"
      aria-hidden="true"
    />
  );
}

function MicIcon() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <rect x="9" y="2" width="6" height="12" rx="3" fill="currentColor" />
      <path
        d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M12 3l7 3v6c0 4.5-3 8.2-7 9-4-.8-7-4.5-7-9V6l7-3z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function downloadKeyFactsPng(chips = [], dosageCards = []) {
  const canvas = document.createElement('canvas');
  const width = 780;
  const rowHeight = 84;
  const dosageRows = dosageCards.length > 0 ? dosageCards.length * 44 + 44 : 0;
  const height = Math.max(360, 150 + dosageRows + Math.max(1, chips.length) * rowHeight);
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  ctx.fillStyle = '#F7F7F4';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#202522';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText('SunLo — Key Facts', 32, 54);

  let y = 102;
  if (dosageCards.length > 0) {
    ctx.fillStyle = '#626B65';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('Dosage Summary (heard):', 32, y);
    y += 28;
    for (const dc of dosageCards) {
      const parts = [dc.drug, dc.strength, dc.howMany, dc.howOften, dc.howLong].filter(Boolean);
      ctx.fillStyle = '#202522';
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText(parts.join(' • '), 32, y);
      y += 36;
    }
    y += 14;
  }

  if (chips.length === 0) {
    ctx.fillStyle = '#626B65';
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText('No numbers, dosages, or dates detected.', 32, y);
  } else {
    for (const chip of chips) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(32, y - 34, width - 64, 70);
      ctx.strokeStyle = '#E3E6E1';
      ctx.strokeRect(32, y - 34, width - 64, 70);

      const typeLabel = KIND_LABELS[chip.kind] || chip.kind;
      ctx.fillStyle = '#626B65';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillText(typeLabel.toUpperCase(), 48, y - 14);

      ctx.fillStyle = '#202522';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.fillText(chip.display, 48, y + 14);

      if (chip.raw) {
        ctx.fillStyle = '#626B65';
        ctx.font = '15px system-ui, sans-serif';
        ctx.fillText(`"${chip.raw}"`, 230, y + 14);
      }

      const isOk = chip.status === 'confirmed' || chip.status === 'corrected';
      ctx.fillStyle = isOk ? '#2E7D32' : '#8A5000';
      ctx.font = 'bold 18px system-ui, sans-serif';
      const label =
        chip.status === 'confirmed'
          ? '✓ Confirmed'
          : chip.status === 'corrected'
          ? `✓ Corrected (was ${chip.originalDisplay})`
          : '⚠ Unconfirmed';
      ctx.fillText(label, 470, y + 12);
      y += rowHeight;
    }
  }

  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = 'sunlo-key-facts.png';
  a.click();
  return true;
}

export class SunLoErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, errorMessage: error?.message || 'Unexpected error' };
  }

  componentDidCatch(error) {
    console.error('[SunLo ErrorBoundary]', error);
  }

  handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-bg text-text-primary flex flex-col items-center justify-center p-4">
          <div
            role="alert"
            className="w-full max-w-[390px] bg-surface border-2 border-status-error rounded-3xl p-6 flex flex-col gap-4"
          >
            <h1 className="text-[24px] font-bold text-status-error">
              Kuch gadbad hui / Something went wrong
            </h1>
            <p className="text-[18px] text-text-secondary break-words">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={this.handleRetry}
              className="min-h-[56px] rounded-2xl bg-primary text-white text-[20px] font-bold"
            >
              Retry
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function SunLoApp() {
  const [view, setView] = useState('home'); // 'home' | 'listening' | 'keyfacts' | 'mywords' | 'demo-select'
  const [script, setScript] = useState('devanagari'); // 'devanagari' | 'roman'

  const [speechMode, setSpeechMode] = useState('offline'); // 'offline' | 'fallback'
  const [engineStatus, setEngineStatus] = useState('idle');
  const [modelAvailable, setModelAvailable] = useState(true);
  const [loadProgress, setLoadProgress] = useState(null); // { loadedMB, totalMB, stage } | null
  const [micLevel, setMicLevel] = useState(0);
  const [noiseWarning, setNoiseWarning] = useState(false);
  const [silenceWarning, setSilenceWarning] = useState(false);
  const [audioSkippedWarning, setAudioSkippedWarning] = useState(false);
  const [errorState, setErrorState] = useState(null);
  const [isDemoSession, setIsDemoSession] = useState(false);

  const [captions, setCaptions] = useState([]);
  const [interimText, setInterimText] = useState('');
  const [chipsById, setChipsById] = useState({});
  const [chipOrder, setChipOrder] = useState([]);
  const [dosageCards, setDosageCards] = useState([]);
  const [confirmQueue, setConfirmQueue] = useState([]);
  const [activeOverlay, setActiveOverlay] = useState(null); // null | 'slow' | 'repeat'

  // Number pad & range pad state
  const [numpadMode, setNumpadMode] = useState(false);
  const [numpadValue, setNumpadValue] = useState('');
  const [rangeToValue, setRangeToValue] = useState('');
  const [activeRangeField, setActiveRangeField] = useState('from'); // 'from' | 'to'
  const [numpadError, setNumpadError] = useState('');

  const [selectedUncertain, setSelectedUncertain] = useState(null);
  const [myWords, setMyWords] = useState(() => getMyWords());
  const [newWordInput, setNewWordInput] = useState('');

  // Dev-only line tester (?dev=1) & Voice-command 3s Undo state
  const isDevMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('dev') === '1';
  const [devLineInput, setDevLineInput] = useState('');
  const [debugStats, setDebugStats] = useState(null);
  const [lastNormalizedCmd, setLastNormalizedCmd] = useState('');
  const [demoWithVoice, setDemoWithVoice] = useState(false);
  const [pendingVoiceCmd, setPendingVoiceCmd] = useState(null); // { cmd, label, chipId }
  const [skippedCount, setSkippedCount] = useState(0);
  const [copiedFacts, setCopiedFacts] = useState(false);

  const speechEngineRef = useRef(null);
  const demoCancelRef = useRef(null);
  const voiceUndoTimerRef = useRef(null);
  const sessionActiveRef = useRef(false);
  const captionCounterRef = useRef(0);
  const vibratedChipIdsRef = useRef(new Set());
  const captionsEndRef = useRef(null);
  const myWordsRef = useRef(myWords);
  const uiContextRef = useRef({
    hasOpenCard: false,
    isConfusableCard: false,
    isNumpadOpen: false,
    activeChip: null
  });

  useEffect(() => {
    myWordsRef.current = myWords;
  }, [myWords]);

  useEffect(() => {
    let mounted = true;
    checkLocalModelAvailable().then((ok) => {
      if (mounted) setModelAvailable(ok);
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    captionsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [captions, interimText]);

  useEffect(() => {
    return () => {
      sessionActiveRef.current = false;
      speechEngineRef.current?.stop();
      demoCancelRef.current?.();
      if (voiceUndoTimerRef.current) clearTimeout(voiceUndoTimerRef.current);
    };
  }, []);

  const clearPendingVoiceCmd = useCallback(() => {
    if (voiceUndoTimerRef.current) {
      clearTimeout(voiceUndoTimerRef.current);
      voiceUndoTimerRef.current = null;
    }
    setPendingVoiceCmd(null);
  }, []);

  const activeConfirmId = confirmQueue[0] || null;
  const activeConfirmChip = activeConfirmId ? chipsById[activeConfirmId] : null;

  useEffect(() => {
    uiContextRef.current = {
      hasOpenCard: Boolean(view === 'listening' && activeConfirmChip && !activeOverlay),
      isConfusableCard: Boolean(activeConfirmChip?.confusable),
      isNumpadOpen: numpadMode,
      activeChip: activeConfirmChip
    };
  }, [view, activeConfirmChip, activeOverlay, numpadMode]);

  const closeNumpad = useCallback(() => {
    setNumpadMode(false);
    setNumpadValue('');
    setRangeToValue('');
    setActiveRangeField('from');
    setNumpadError('');
  }, []);

  const executeConfirmYesForChip = useCallback((chipId) => {
    if (!chipId) return;
    setChipsById((prev) => {
      if (!prev[chipId]) return prev;
      return {
        ...prev,
        [chipId]: { ...prev[chipId], status: 'confirmed' }
      };
    });
    setConfirmQueue((prev) => prev.filter((id) => id !== chipId));
    closeNumpad();
  }, [closeNumpad]);

  const executeSkipForChip = useCallback((chipId) => {
    if (!chipId) return;
    setSkippedCount((c) => c + 1);
    setConfirmQueue((prev) => prev.filter((id) => id !== chipId));
    closeNumpad();
  }, [closeNumpad]);

  const openNumpadForChip = useCallback((chip) => {
    if (!chip) return;
    if (isRangeChip(chip)) {
      const [fromPart, toPart] = String(chip.value).split('-');
      setNumpadValue(fromPart || '');
      setRangeToValue(toPart || '');
      setActiveRangeField('from');
    } else if (chip.kind === 'time') {
      const match = chip.display.match(/^(\d{1,2}:\d{2})/);
      setNumpadValue(match ? match[1] : String(chip.value ?? ''));
    } else {
      setNumpadValue(String(chip.value ?? ''));
    }
    setNumpadError('');
    setNumpadMode(true);
  }, []);

  const handleStop = useCallback(() => {
    sessionActiveRef.current = false;
    speechEngineRef.current?.stop();
    demoCancelRef.current?.();
    clearPendingVoiceCmd();
    setInterimText('');
    setActiveOverlay(null);
    setNumpadMode(false);
    setNumpadError('');
    setConfirmQueue([]);
    setEngineStatus('stopped');
    setView('keyfacts');
  }, [clearPendingVoiceCmd]);

  const processTranscriptLine = useCallback((payload) => {
    if (!sessionActiveRef.current) return;
    const { text, words, isFinal, belowSpeechThreshold } = payload;

    if (text && text.trim()) {
      setSilenceWarning(false);
    }

    const correctedText = applyMyWords(text, myWordsRef.current);

    if (!isFinal) {
      setInterimText(correctedText);
      return;
    }

    setInterimText('');

    // Step 4: Check voice command before adding caption or extracting chips
    if (!belowSpeechThreshold) {
      const ctx = uiContextRef.current;
      setLastNormalizedCmd(normalizeCommandText(correctedText));
      const cmd = matchCommand(correctedText, ctx);
      if (cmd) {
        if (cmd === 'slow') {
          setActiveOverlay('slow');
          return;
        }
        if (cmd === 'repeat') {
          setActiveOverlay('repeat');
          return;
        }
        if (cmd === 'no' && ctx.activeChip) {
          clearPendingVoiceCmd();
          openNumpadForChip(ctx.activeChip);
          return;
        }
        if (cmd === 'yes' && ctx.activeChip) {
          const targetId = ctx.activeChip.id;
          clearPendingVoiceCmd();
          setPendingVoiceCmd({ cmd: 'yes', label: correctedText, chipId: targetId });
          voiceUndoTimerRef.current = setTimeout(() => {
            voiceUndoTimerRef.current = null;
            setPendingVoiceCmd(null);
            executeConfirmYesForChip(targetId);
          }, 3000);
          return;
        }
        if (cmd === 'skip' && ctx.activeChip) {
          const targetId = ctx.activeChip.id;
          clearPendingVoiceCmd();
          setPendingVoiceCmd({ cmd: 'skip', label: correctedText, chipId: targetId });
          voiceUndoTimerRef.current = setTimeout(() => {
            voiceUndoTimerRef.current = null;
            setPendingVoiceCmd(null);
            executeSkipForChip(targetId);
          }, 3000);
          return;
        }
        if (cmd === 'stop') {
          clearPendingVoiceCmd();
          setPendingVoiceCmd({ cmd: 'stop', label: correctedText, chipId: null });
          voiceUndoTimerRef.current = setTimeout(() => {
            voiceUndoTimerRef.current = null;
            setPendingVoiceCmd(null);
            handleStop();
          }, 3000);
          return;
        }
      } else if (!ctx.isNumpadOpen) {
        // Suppress standalone yes/no/skip utterances when no card is open or on a confusable card
        const standaloneCardCmd = matchCommand(correctedText, {
          hasOpenCard: true,
          isConfusableCard: false,
          isNumpadOpen: false
        });
        if (standaloneCardCmd === 'yes' || standaloneCardCmd === 'no' || standaloneCardCmd === 'skip') {
          return;
        }
      }
    }

    captionCounterRef.current += 1;
    const lineId = `cap-${captionCounterRef.current}`;
    const { segments, chips } = extractChips(correctedText, lineId);
    const dosageCard = extractDosageCard(correctedText, chips, myWordsRef.current);

    let wordIdxCursor = 0;
    const indexedSegments = segments.map((seg) => {
      if (seg.type === 'chip') {
        const chipWordCount = seg.chip.raw.trim().split(/\s+/).filter(Boolean).length;
        wordIdxCursor += chipWordCount;
        return seg;
      }
      const tokens = seg.text.split(/(\s+)/).map((tok) => {
        if (/^\s+$/.test(tok) || tok === '') {
          return { text: tok, wordIdx: null };
        }
        const idx = wordIdxCursor;
        wordIdxCursor += 1;
        return { text: tok, wordIdx: idx };
      });
      return { ...seg, tokens };
    });

    setCaptions((prev) => [
      ...prev,
      { id: lineId, rawText: correctedText, words, segments: indexedSegments }
    ]);

    if (dosageCard) {
      setDosageCards((prev) => [...prev, { id: `${lineId}-dosage`, ...dosageCard }]);
    }

    if (chips.length > 0) {
      setChipsById((prev) => {
        const next = { ...prev };
        for (const c of chips) {
          next[c.id] = c;
        }
        return next;
      });
      setChipOrder((prev) => [...prev, ...chips.map((c) => c.id)]);
      setConfirmQueue((prev) => {
        const existing = new Set(prev);
        const toAdd = chips.map((c) => c.id).filter((id) => !existing.has(id));
        return [...prev, ...toAdd];
      });

      const hasUnvibrated = chips.some((c) => !vibratedChipIdsRef.current.has(c.id));
      if (hasUnvibrated) {
        chips.forEach((c) => vibratedChipIdsRef.current.add(c.id));
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(120);
        }
      }
    }
  }, [clearPendingVoiceCmd, executeConfirmYesForChip, executeSkipForChip, handleStop, openNumpadForChip]);

  const resetConversationState = useCallback(() => {
    setCaptions([]);
    setInterimText('');
    setChipsById({});
    setChipOrder([]);
    setDosageCards([]);
    setConfirmQueue([]);
    setActiveOverlay(null);
    setNumpadMode(false);
    setNumpadValue('');
    setRangeToValue('');
    setActiveRangeField('from');
    setNumpadError('');
    setSelectedUncertain(null);
    setNoiseWarning(false);
    setSilenceWarning(false);
    setAudioSkippedWarning(false);
    setErrorState(null);
    setLoadProgress(null);
    setDebugStats(null);
    setSkippedCount(0);
    setCopiedFacts(false);
    setMicLevel(0);
    vibratedChipIdsRef.current = new Set();
    captionCounterRef.current = 0;
  }, []);

  useEffect(() => {
    if (!isDevMode) return undefined;
    window.__sunloPush = (payload) => processTranscriptLine(payload);
    return () => {
      delete window.__sunloPush;
    };
  }, [isDevMode, processTranscriptLine]);

  const startLiveListening = useCallback(() => {
    if (sessionActiveRef.current && !isDemoSession && view === 'listening') return;
    demoCancelRef.current?.();
    speechEngineRef.current?.stop();
    resetConversationState();
    setIsDemoSession(false);
    setView('listening');
    sessionActiveRef.current = true;

    const engine = createSpeechEngine({
      onResult: processTranscriptLine,
      onLevel: (lvl) => {
        if (sessionActiveRef.current) setMicLevel(lvl);
      },
      onNoiseWarning: (val) => {
        if (sessionActiveRef.current) setNoiseWarning(val);
      },
      onSilence: (val) => {
        if (sessionActiveRef.current) setSilenceWarning(val);
      },
      onModeChange: (newMode) => {
        if (sessionActiveRef.current) setSpeechMode(newMode);
      },
      onStatusChange: (status) => {
        if (sessionActiveRef.current) {
          setEngineStatus(status);
          if (status === 'listening') setLoadProgress(null);
        }
      },
      onLoadProgress: (prog) => {
        if (sessionActiveRef.current) setLoadProgress(prog);
      },
      onDebugStats: (stats) => {
        if (sessionActiveRef.current) setDebugStats(stats);
      },
      onAudioSkipped: (skipped) => {
        if (sessionActiveRef.current) setAudioSkippedWarning(skipped);
      },
      onError: (err) => {
        if (sessionActiveRef.current) setErrorState(err);
      }
    });

    speechEngineRef.current = engine;
    engine.start();
  }, [isDemoSession, processTranscriptLine, resetConversationState, view]);

  const startDemo = useCallback(
    (scenarioId) => {
      speechEngineRef.current?.stop();
      demoCancelRef.current?.();
      resetConversationState();
      setSpeechMode('offline');
      setIsDemoSession(true);
      setEngineStatus('listening');
      setView('listening');
      sessionActiveRef.current = true;

      clearPendingVoiceCmd();
      demoCancelRef.current = runDemoScenario(scenarioId, {
        withVoiceReplies: demoWithVoice,
        onLine: processTranscriptLine,
        onComplete: () => {
          if (sessionActiveRef.current) setEngineStatus('listening');
        }
      });
    },
    [clearPendingVoiceCmd, demoWithVoice, processTranscriptLine, resetConversationState]
  );

  const handleStartNewConversation = useCallback(() => {
    sessionActiveRef.current = false;
    speechEngineRef.current?.stop();
    demoCancelRef.current?.();
    clearPendingVoiceCmd();
    resetConversationState();
    setSpeechMode('offline');
    setIsDemoSession(false);
    setView('home');
  }, [clearPendingVoiceCmd, resetConversationState]);

  const handleConfirmYes = () => {
    if (!activeConfirmChip) return;
    clearPendingVoiceCmd();
    executeConfirmYesForChip(activeConfirmChip.id);
  };

  const handleConfirmConfusableChoice = (chosenDisplay, chosenValue) => {
    if (!activeConfirmChip) return;
    clearPendingVoiceCmd();
    setChipsById((prev) => ({
      ...prev,
      [activeConfirmChip.id]: {
        ...prev[activeConfirmChip.id],
        display: chosenDisplay,
        value: chosenValue,
        status: 'confirmed'
      }
    }));
    setConfirmQueue((prev) => prev.filter((id) => id !== activeConfirmChip.id));
    closeNumpad();
  };

  const handleConfirmNo = () => {
    if (!activeConfirmChip) return;
    clearPendingVoiceCmd();
    openNumpadForChip(activeConfirmChip);
  };

  const handleConfirmSkip = () => {
    if (!activeConfirmChip) return;
    clearPendingVoiceCmd();
    executeSkipForChip(activeConfirmChip.id);
  };

  const handleSaveCorrection = () => {
    if (!activeConfirmChip) return;
    if (isRangeChip(activeConfirmChip)) {
      const result = formatRangeCorrection(activeConfirmChip, numpadValue, rangeToValue);
      if (!result.ok) {
        setNumpadError(result.error);
        return;
      }
      setChipsById((prev) => ({
        ...prev,
        [activeConfirmChip.id]: {
          ...prev[activeConfirmChip.id],
          display: result.display,
          value: result.value,
          status: 'corrected'
        }
      }));
    } else {
      const result = formatCorrectedValue(activeConfirmChip, numpadValue);
      if (!result.ok) {
        setNumpadError(result.error);
        return;
      }
      setChipsById((prev) => ({
        ...prev,
        [activeConfirmChip.id]: {
          ...prev[activeConfirmChip.id],
          display: result.display,
          status: 'corrected'
        }
      }));
    }
    setConfirmQueue((prev) => prev.slice(1));
    closeNumpad();
  };

  const handleReopenChip = (chipId) => {
    setConfirmQueue((prev) => (prev.includes(chipId) ? prev : [chipId, ...prev]));
    closeNumpad();
  };

  const handleAddWord = (e) => {
    e.preventDefault();
    if (!newWordInput.trim()) return;
    setMyWords(addMyWord(newWordInput));
    setNewWordInput('');
  };

  const handleRemoveWord = (term) => {
    setMyWords(removeMyWord(term));
  };

  const lastSentence = captions.length > 0 ? captions[captions.length - 1].rawText : '';

  const privacyBadgeText =
    speechMode === 'fallback'
      ? 'Prototype mode: audio may leave this phone'
      : 'Works offline: nothing leaves this phone';

  const padKeys =
    activeConfirmChip?.kind === 'time'
      ? ['1', '2', '3', '4', '5', '6', '7', '8', '9', ':', '0', '⌫']
      : ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];

  const handlePadKey = (key) => {
    setNumpadError('');
    const isRange = isRangeChip(activeConfirmChip);
    const setter = isRange && activeRangeField === 'to' ? setRangeToValue : setNumpadValue;
    const currentVal = isRange && activeRangeField === 'to' ? rangeToValue : numpadValue;

    if (key === '⌫') {
      setter((v) => v.slice(0, -1));
    } else if ((key === '.' || key === ':') && currentVal.includes(key)) {
      return;
    } else {
      setter((v) => v + key);
    }
  };

  const [showSplash, setShowSplash] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setShowSplash(false);
    }, 2400);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="relative min-h-dvh bg-bg text-text-primary flex flex-col items-center overflow-hidden">
      {/* Dynamic Voice Waveform Background Animation */}
      <LiveBackgroundWaves />

      {/* Intro Minimal Touch Splash Animation */}
      {showSplash && (
        <div
          className="sunlo-splash-screen fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#F7F7F4]/98 backdrop-blur-md transition-opacity duration-700"
          aria-hidden="true"
        >
          <div className="sunlo-pop flex flex-col items-center gap-3">
            <div className="sunlo-hero-pulse rounded-3xl p-4 bg-primary/15 shadow-2xl border border-primary/25">
              <VoiceWaveBrandIcon className="w-16 h-16" />
            </div>
            <div className="text-[44px] font-black tracking-tight text-text-primary">
              SunLo
            </div>
            <div className="text-[17px] font-bold text-primary px-4 py-1.5 rounded-full bg-primary/10 border border-primary/25 shadow-sm">
              सुन लो • Live Voice-First Counter Aid
            </div>
          </div>
        </div>
      )}

      {/* Ambient gradient breathing lights */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0" aria-hidden="true">
        <div className="sunlo-orb-a absolute -top-16 -left-16 w-80 h-80 rounded-full bg-[#315C4B]/20 blur-2xl will-change-transform" />
        <div className="sunlo-orb-b absolute -bottom-16 -right-16 w-88 h-88 rounded-full bg-[#FFB300]/25 blur-2xl will-change-transform" />
        <div className="sunlo-orb-c absolute top-1/3 left-1/2 -translate-x-1/2 w-64 h-64 rounded-full bg-[#2E7D32]/15 blur-2xl will-change-transform" />
      </div>

      <div className="relative z-10 w-full max-w-[390px] min-h-dvh flex flex-col bg-transparent px-4 py-4">
        <header className="mb-4">
          <div
            role="status"
            className={`w-full rounded-2xl px-4 py-2.5 text-[15px] font-medium border shadow-sm backdrop-blur-sm flex items-center justify-between gap-2 ${
              speechMode === 'fallback'
                ? 'bg-[#FFF8E1]/95 border-status-unconfirmed text-text-primary'
                : 'bg-surface/90 border-border text-text-primary'
            }`}
          >
            <span className="flex items-center gap-2">
              <ShieldIcon />
              <span>{privacyBadgeText}</span>
            </span>
          </div>
        </header>

        {/* ==================== HOME VIEW ==================== */}
        {view === 'home' && (
          <main className="flex-1 flex flex-col justify-between gap-6">
            <div className="rounded-3xl bg-surface/85 backdrop-blur-sm border border-border/80 p-5 shadow-sm">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-[13px] font-bold tracking-wide mb-3">
                <span className="w-2 h-2 rounded-full bg-status-confirmed animate-pulse" />
                <span>सुन लो • Live Voice-First Counter Aid</span>
              </div>
              <div className="flex items-center gap-3.5">
                <div className="sunlo-hero-pulse rounded-2xl p-1.5 bg-primary/10">
                  <VoiceWaveBrandIcon className="w-10 h-10" />
                </div>
                <h1 className="text-[44px] leading-none font-extrabold tracking-tight text-text-primary">
                  SunLo
                </h1>
              </div>
              <p className="text-[21px] font-semibold text-text-primary mt-3 leading-snug">
                बुजुर्गों, माताओं और बैंक-दवा काउंटर के लिए लाइव आवाज़ अनुवादक
              </p>
              <p className="text-[17px] font-normal text-text-secondary mt-1 leading-snug">
                Simplifying complex counter words, dosages &amp; big cash amounts into clear high-contrast digits.
              </p>

              {!modelAvailable && (
                <div
                  role="status"
                  className="mt-4 p-3 rounded-xl bg-[#FFF8E1] border border-status-unconfirmed text-[16px] text-text-primary"
                >
                  Offline speech model files are not bundled in <code>/models</code>. Live speech
                  will use browser fallback, or you can run <strong>Demo</strong> mode offline.
                </div>
              )}

              <div className="mt-5">
                <span className="block text-[16px] font-bold text-text-primary mb-2">
                  1. Script / लिपि चुनें (Instant Toggle)
                </span>
                <div
                  className="grid grid-cols-2 gap-2 bg-surface-secondary p-1.5 rounded-2xl border border-border"
                  role="group"
                  aria-label="Select caption script"
                >
                  <button
                    type="button"
                    onClick={() => setScript('devanagari')}
                    className={`min-h-[56px] rounded-xl text-[20px] font-bold transition-all ${
                      script === 'devanagari'
                        ? 'bg-primary text-white shadow-sm'
                        : 'text-text-primary hover:bg-surface'
                    }`}
                    aria-pressed={script === 'devanagari'}
                  >
                    देवनागरी (हिंदी/मराठी)
                  </button>
                  <button
                    type="button"
                    onClick={() => setScript('roman')}
                    className={`min-h-[56px] rounded-xl text-[20px] font-bold transition-all ${
                      script === 'roman'
                        ? 'bg-primary text-white shadow-sm'
                        : 'text-text-primary hover:bg-surface'
                    }`}
                    aria-pressed={script === 'roman'}
                  >
                    English (Roman)
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={startLiveListening}
                className="w-full min-h-[84px] rounded-2xl bg-primary text-white text-[26px] font-bold shadow-md hover:shadow-lg transition-all active:scale-[0.99] active:opacity-95 flex items-center justify-center gap-3"
              >
                <MicIcon />
                <span>Start Listening / सुनना शुरू करें</span>
              </button>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setView('demo-select')}
                  className="min-h-[60px] rounded-2xl bg-surface border-2 border-primary/30 text-primary text-[20px] font-bold hover:bg-primary/5 flex items-center justify-center gap-2"
                >
                  <span>▶ Demo Mode</span>
                </button>
                <button
                  type="button"
                  onClick={() => setView('mywords')}
                  className="min-h-[60px] rounded-2xl bg-surface border border-border text-text-primary text-[20px] font-semibold hover:bg-surface-secondary"
                >
                  My words ({myWords.length})
                </button>
              </div>

              {isDevMode && (
                <button
                  type="button"
                  onClick={() => {
                    resetConversationState();
                    setIsDemoSession(true);
                    setEngineStatus('listening');
                    setView('listening');
                    sessionActiveRef.current = true;
                  }}
                  className="min-h-[56px] rounded-2xl bg-surface-secondary border-2 border-primary text-text-primary text-[18px] font-bold"
                >
                  Dev: Open Listening
                </button>
              )}
            </div>

            <p className="text-[20px] text-text-secondary text-center leading-snug pb-1">
              SunLo एक सहायक मदद है—दुभाषिए या मेडिकल, पैसे और कानूनी जानकारी की पुष्टि का विकल्प नहीं है। /
              SunLo is an aid, not a substitute for an interpreter or for confirming medical, money, or legal details.
            </p>
          </main>
        )}

        {/* ==================== DEMO SELECTOR ==================== */}
        {view === 'demo-select' && (
          <main className="flex-1 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[24px] font-bold">Choose Demo</h2>
              <button
                type="button"
                onClick={() => setView('home')}
                className="min-h-[56px] px-4 rounded-xl bg-surface border border-border text-[20px] font-medium"
              >
                Back
              </button>
            </div>
            <p className="text-[20px] text-text-secondary">
              Runs scripted counter speech through the real caption &amp; number engine without a mic.
            </p>
            <label className="flex items-center gap-3 p-3 rounded-xl bg-surface border border-border min-h-[56px] cursor-pointer">
              <input
                type="checkbox"
                checked={demoWithVoice}
                onChange={(e) => setDemoWithVoice(e.target.checked)}
                className="w-6 h-6 accent-primary"
              />
              <span className="text-[18px] font-medium text-text-primary">
                Include scripted voice replies (hands-free)
              </span>
            </label>
            <div className="flex flex-col gap-3 mt-1">
              {DEMO_SCENARIOS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => startDemo(s.id)}
                  className="w-full min-h-[72px] p-4 rounded-2xl bg-surface border border-border text-left hover:bg-surface-secondary flex flex-col justify-center"
                >
                  <span className="text-[22px] font-bold text-text-primary">{s.label}</span>
                  <span className="text-[18px] text-text-secondary">{s.sublabel}</span>
                </button>
              ))}
            </div>
          </main>
        )}

        {/* ==================== MY WORDS VIEW ==================== */}
        {view === 'mywords' && (
          <main className="flex-1 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[24px] font-bold">My words</h2>
              <button
                type="button"
                onClick={() => setView('home')}
                className="min-h-[56px] px-4 rounded-xl bg-surface border border-border text-[20px] font-medium"
              >
                Back
              </button>
            </div>
            <p className="text-[18px] text-text-secondary">
              Add medicine names or bank terms (e.g. Metformin, passbook). Saved only on this phone.
            </p>

            <form onSubmit={handleAddWord} className="flex gap-2">
              <input
                type="text"
                value={newWordInput}
                onChange={(e) => setNewWordInput(e.target.value)}
                placeholder="Type a word..."
                aria-label="New vocabulary word"
                className="flex-1 min-h-[56px] px-4 rounded-xl bg-surface border border-border text-[20px] text-text-primary"
              />
              <button
                type="submit"
                className="min-h-[56px] px-5 rounded-xl bg-primary text-white text-[20px] font-semibold"
              >
                Add
              </button>
            </form>

            <ul className="flex flex-col gap-2 mt-2">
              {myWords.length === 0 ? (
                <li className="p-4 rounded-xl bg-surface-secondary text-text-secondary text-[20px]">
                  No saved words yet.
                </li>
              ) : (
                myWords.map((word) => (
                  <li
                    key={word}
                    className="flex items-center justify-between p-3 pl-4 rounded-xl bg-surface border border-border"
                  >
                    <span className="text-[20px] font-medium">{word}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveWord(word)}
                      aria-label={`Remove ${word}`}
                      className="min-h-[56px] min-w-[56px] rounded-xl text-status-error font-semibold text-[18px] hover:bg-surface-secondary"
                    >
                      Remove
                    </button>
                  </li>
                ))
              )}
            </ul>
          </main>
        )}

        {/* ==================== LISTENING VIEW ==================== */}
        {view === 'listening' && (
          <main className="flex-1 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center justify-between bg-surface border border-border rounded-2xl px-4 py-3 gap-2">
                <div className="min-w-0">
                  <div className="text-[20px] font-bold text-text-primary truncate">
                    {isDemoSession
                      ? 'Demo Mode / डेमो'
                      : engineStatus === 'loading-model'
                      ? 'Loading model…'
                      : 'Sun raha hoon / Listening'}
                  </div>
                  {!isDemoSession && (
                    <span className="inline-block mt-0.5 px-2 py-0.5 rounded-lg bg-surface-secondary border border-border text-[13px] font-semibold text-text-secondary">
                      {speechMode === 'fallback' ? 'Browser fallback' : 'Whisper'}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setScript((s) => (s === 'devanagari' ? 'roman' : 'devanagari'))}
                  className="min-h-[56px] px-3 rounded-xl bg-surface-secondary border border-border text-[16px] font-semibold shrink-0"
                >
                  {script === 'devanagari' ? 'देवनागरी' : 'Roman'}
                </button>
              </div>

              {!isDemoSession && engineStatus === 'loading-model' && !errorState && (
                <div className="mt-2 p-3 rounded-2xl bg-surface border border-border">
                  <div className="text-[18px] font-semibold text-text-primary">
                    {loadProgress
                      ? `Loading model ${loadProgress.loadedMB} of ${loadProgress.totalMB} MB`
                      : 'Preparing offline speech model…'}
                  </div>
                  <div className="text-[15px] text-text-secondary mt-0.5">
                    Demo mode works immediately if you want to preview meanwhile.
                  </div>
                </div>
              )}

              {!isDemoSession && !errorState && (
                <div className="mt-2 h-3 w-full bg-surface-secondary rounded-full overflow-hidden border border-border">
                  <div
                    className="h-full bg-primary transition-all duration-150"
                    style={{ width: `${Math.max(6, Math.round(micLevel * 100))}%` }}
                  />
                </div>
              )}

              {isDevMode && debugStats && (
                <div className="mt-2 p-2.5 rounded-xl bg-surface-secondary border border-border text-[12px] font-mono text-text-primary leading-snug">
                  <div>
                    <strong>Engine:</strong> {debugStats.activeEngine} ({debugStats.backend}) |{' '}
                    <strong>Load:</strong> {(debugStats.modelLoadMs / 1000).toFixed(2)}s |{' '}
                    <strong>Call:</strong> {debugStats.lastInferenceMs}ms
                  </div>
                  <div>
                    <strong>Peak:</strong> {debugStats.micPeak} | <strong>Floor:</strong>{' '}
                    {debugStats.noiseFloor} | <strong>Thresh:</strong> {debugStats.threshold}
                  </div>
                  <div>
                    <strong>Chunks:</strong> cap={debugStats.chunksCaptured} sent={debugStats.chunksSent}{' '}
                    drop={debugStats.chunksDropped} skip={debugStats.overflowDropped || 0}
                  </div>
                  <div className="truncate">
                    <strong>Raw:</strong> {debugStats.rawOutput || '(empty)'}
                  </div>
                  <div className="truncate">
                    <strong>Norm:</strong> {lastNormalizedCmd || '(empty)'}
                  </div>
                </div>
              )}

              {noiseWarning && !errorState && (
                <div
                  role="alert"
                  className="mt-2 p-3 rounded-xl bg-[#FFF8E1] border-2 border-status-unconfirmed text-text-primary text-[18px] font-semibold"
                >
                  Bahut shor hai. Phone ko bolne wale ke paas rakhiye.
                </div>
              )}

              {silenceWarning && !errorState && (
                <div
                  role="status"
                  className="mt-2 p-3 rounded-xl bg-surface-secondary border border-border text-text-primary text-[18px] font-medium"
                >
                  Awaaz nahi aayi / No speech heard
                </div>
              )}

              {audioSkippedWarning && !errorState && (
                <div
                  role="status"
                  className="mt-2 p-3 rounded-xl bg-[#FFF8E1] border border-status-unconfirmed text-text-primary text-[16px] font-semibold"
                >
                  Speech is slow, some audio was skipped. Ask the speaker to repeat. / कुछ हिस्सा छूट गया, कृपया दोबारा बोलने को कहें।
                </div>
              )}
            </div>

            {errorState ? (
              <div
                role="alert"
                className="flex-1 flex flex-col justify-center gap-4 p-5 rounded-2xl bg-surface border-2 border-status-error"
              >
                {errorState.code === 'mic-denied' ? (
                  <>
                    <h2 className="text-[24px] font-bold text-status-error">
                      Microphone permission needed
                    </h2>
                    <p className="text-[20px] text-text-primary">
                      To caption live speech, tap the lock icon in your browser address bar, allow
                      Microphone access, and tap Retry.
                    </p>
                    <div className="flex flex-col gap-3 mt-2">
                      <button
                        type="button"
                        onClick={startLiveListening}
                        className="min-h-[56px] rounded-xl bg-primary text-white text-[20px] font-bold"
                      >
                        Retry Microphone
                      </button>
                      <button
                        type="button"
                        onClick={() => setView('demo-select')}
                        className="min-h-[56px] rounded-xl bg-surface-secondary border border-border text-text-primary text-[20px] font-semibold"
                      >
                        Try Demo Instead
                      </button>
                    </div>
                  </>
                ) : errorState.code === 'offline-not-ready' ? (
                  <>
                    <h2 className="text-[24px] font-bold text-status-error">
                      Offline speech is not ready
                    </h2>
                    <p className="text-[18px] text-text-primary select-all break-words bg-surface-secondary p-3 rounded-xl border border-border">
                      Offline speech is not ready: {errorState.message}
                    </p>
                    <div className="flex flex-col gap-3 mt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setErrorState(null);
                          speechEngineRef.current?.retry();
                        }}
                        className="min-h-[56px] rounded-xl bg-primary text-white text-[20px] font-bold"
                      >
                        Retry
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          handleStop();
                          setView('demo-select');
                        }}
                        className="min-h-[56px] rounded-xl bg-surface-secondary border border-border text-text-primary text-[20px] font-semibold"
                      >
                        Open Demo
                      </button>
                    </div>
                  </>
                ) : errorState.code === 'model-load-failed' ? (
                  <>
                    <h2 className="text-[24px] font-bold text-status-error">
                      Model could not load
                    </h2>
                    <p className="text-[18px] text-text-primary select-all break-words bg-surface-secondary p-3 rounded-xl border border-border">
                      <strong>Stage:</strong> {errorState.stage}
                      <br />
                      <strong>Error:</strong> {errorState.message}
                    </p>
                    <div className="flex flex-col gap-3 mt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setErrorState(null);
                          speechEngineRef.current?.retry();
                        }}
                        className="min-h-[56px] rounded-xl bg-primary text-white text-[20px] font-bold"
                      >
                        Retry
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setErrorState(null);
                          speechEngineRef.current?.useFallback();
                        }}
                        className="min-h-[56px] rounded-xl bg-surface-secondary border border-border text-text-primary text-[20px] font-semibold"
                      >
                        Use fallback
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <h2 className="text-[24px] font-bold text-status-error">
                      Kuch gadbad hui / Something went wrong
                    </h2>
                    <p className="text-[20px] text-text-secondary">
                      Speech recognition hit an error. You can retry or switch to Demo mode.
                    </p>
                    <div className="flex flex-col gap-3 mt-2">
                      <button
                        type="button"
                        onClick={() => speechEngineRef.current?.retry()}
                        className="min-h-[56px] rounded-xl bg-primary text-white text-[20px] font-bold"
                      >
                        Retry
                      </button>
                      <button
                        type="button"
                        onClick={() => setView('demo-select')}
                        className="min-h-[56px] rounded-xl bg-surface-secondary border border-border text-text-primary text-[20px] font-semibold"
                      >
                        Open Demo
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div
                aria-live="polite"
                className="flex-1 overflow-y-auto bg-surface border border-border rounded-2xl p-4 flex flex-col justify-end gap-4 min-h-[240px] max-h-[52dvh]"
              >
                {captions.length === 0 && !interimText && (
                  <p className="text-[22px] text-text-secondary my-auto text-center">
                    Place phone on the counter facing the staff member…
                  </p>
                )}

                {captions.map((cap, capIdx) => {
                  const isLatest = capIdx === captions.length - 1 && !interimText;
                  return (
                    <p
                      key={cap.id}
                      className={`text-[28px] leading-[1.5] break-words ${
                        isLatest ? 'text-text-primary font-medium' : 'text-text-secondary'
                      }`}
                    >
                    {cap.segments.map((seg, idx) => {
                      if (seg.type === 'chip') {
                        const chip = chipsById[seg.chip.id] || seg.chip;
                        const isConfirmed = chip.status === 'confirmed';
                        const isCorrected = chip.status === 'corrected';
                        return (
                          <button
                            key={chip.id}
                            type="button"
                            onClick={() => handleReopenChip(chip.id)}
                            className={`inline-flex items-center gap-1.5 mx-1 px-3 py-1 rounded-xl font-bold align-baseline min-h-[56px] ${
                              isConfirmed || isCorrected
                                ? 'bg-status-confirmed text-white'
                                : 'bg-status-unconfirmed text-text-primary'
                            }`}
                          >
                            <span>{chip.display}</span>
                            {isConfirmed && <span aria-label="Confirmed">✓</span>}
                            {isCorrected && (
                              <span className="text-[14px] font-semibold underline">
                                (corrected by staff)
                              </span>
                            )}
                          </button>
                        );
                      }

                      return seg.tokens.map((tokObj, tIdx) => {
                        const renderedTok = renderInScript(tokObj.text, script, myWords);
                        const wordMeta =
                          tokObj.wordIdx !== null && cap.words
                            ? cap.words[tokObj.wordIdx]
                            : null;

                        if (wordMeta && wordMeta.confidence < 0.6) {
                          return (
                            <button
                              key={`${idx}-${tIdx}`}
                              type="button"
                              onClick={() =>
                                setSelectedUncertain({
                                  word: renderedTok,
                                  alternatives: wordMeta.alternatives || []
                                })
                              }
                              className="underline decoration-2 decoration-status-error underline-offset-4 font-semibold"
                            >
                              {renderedTok}
                            </button>
                          );
                        }
                        return <span key={`${idx}-${tIdx}`}>{renderedTok}</span>;
                      });
                    })}
                    </p>
                  );
                })}

                {interimText && (
                  <p className="text-[28px] leading-[1.4] text-text-secondary italic">
                    {renderInScript(interimText, script, myWords)}
                  </p>
                )}

                <div ref={captionsEndRef} />
              </div>
            )}

            {/* Structured Dosage Card in Listening */}
            {dosageCards.length > 0 && (
              <DosageCardView card={dosageCards[dosageCards.length - 1]} />
            )}

            {selectedUncertain && (
              <div className="p-3 rounded-xl bg-surface-secondary border border-border flex items-center justify-between gap-2">
                <div className="text-[18px]">
                  <span className="font-bold">"{selectedUncertain.word}"</span>:{' '}
                  {selectedUncertain.alternatives.length > 0
                    ? selectedUncertain.alternatives.slice(0, 2).join(' / ')
                    : 'Low confidence — ask staff to confirm'}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedUncertain(null)}
                  className="min-h-[56px] px-3 rounded-xl bg-surface border border-border font-semibold"
                >
                  Close
                </button>
              </div>
            )}

            <nav aria-label="Conversation controls" className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setActiveOverlay('slow')}
                className="min-h-[64px] px-2 rounded-2xl bg-surface border border-border text-text-primary text-[16px] font-bold leading-tight"
              >
                Dheere boliye
              </button>
              <button
                type="button"
                onClick={() => setActiveOverlay('repeat')}
                disabled={!lastSentence}
                className="min-h-[64px] px-2 rounded-2xl bg-surface border border-border text-text-primary text-[16px] font-bold leading-tight disabled:opacity-40"
              >
                Dobara / Repeat
              </button>
              <button
                type="button"
                onClick={handleStop}
                className="min-h-[64px] px-2 rounded-2xl bg-status-error text-white text-[18px] font-bold"
              >
                Stop
              </button>
            </nav>
          </main>
        )}

        {/* ==================== KEY FACTS SUMMARY ==================== */}
        {view === 'keyfacts' && (
          <main className="flex-1 flex flex-col justify-between gap-5">
            <div>
              <h2 className="text-[28px] font-bold text-text-primary">Key facts</h2>
              <p className="text-[18px] text-text-secondary mt-1">
                Screenshot, copy, or save this summary.
              </p>

              <div className="grid grid-cols-2 gap-3 mt-3">
                <button
                  type="button"
                  onClick={async () => {
                    const text = formatKeyFactsText(
                      chipOrder.map((id) => chipsById[id]).filter(Boolean),
                      dosageCards
                    );
                    try {
                      await navigator.clipboard?.writeText(text);
                    } catch {
                      // Clipboard may be unavailable in restricted contexts
                    }
                    setCopiedFacts(true);
                    setTimeout(() => setCopiedFacts(false), 2000);
                  }}
                  className="min-h-[56px] rounded-2xl bg-surface border border-border text-text-primary text-[18px] font-bold"
                >
                  {copiedFacts ? '✓ Copied' : 'Copy text'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadKeyFactsPng(
                      chipOrder.map((id) => chipsById[id]).filter(Boolean),
                      dosageCards
                    )
                  }
                  className="min-h-[56px] rounded-2xl bg-surface border border-border text-text-primary text-[18px] font-bold"
                >
                  Save image
                </button>
              </div>

              {isDevMode && chipOrder.length > 0 && skippedCount / chipOrder.length > 0.3 && (
                <div
                  role="alert"
                  className="mt-3 p-3 rounded-xl bg-[#FFF8E1] border-2 border-status-unconfirmed text-text-primary text-[15px] font-semibold"
                >
                  Dev Stop-Rule Warning: Skip rate is{' '}
                  {Math.round((skippedCount / chipOrder.length) * 100)}% (&gt; 30%). Redesign
                  confirmation card UX.
                </div>
              )}

              {isDevMode && (
                <div className="mt-3 p-3 rounded-xl bg-surface-secondary border border-border text-[14px] text-text-secondary">
                  <div className="font-bold text-text-primary">Dev Accuracy Panel</div>
                  <div>
                    First-display &amp; after-confirmation accuracy: empty until real eval data is
                    loaded (run <code>npm run eval</code>).
                  </div>
                </div>
              )}

              {dosageCards.length > 0 && (
                <div className="mt-4 flex flex-col gap-3">
                  {dosageCards.map((dc) => (
                    <DosageCardView key={dc.id} card={dc} />
                  ))}
                </div>
              )}

              <div className="mt-4 flex flex-col gap-3">
                {chipOrder.length === 0 ? (
                  <div className="p-5 rounded-2xl bg-surface border border-border text-[20px] text-text-secondary">
                    No numbers, dosages, or dates were detected in this conversation.
                  </div>
                ) : (
                  chipOrder.map((id) => {
                    const chip = chipsById[id];
                    if (!chip) return null;
                    const isConfirmed = chip.status === 'confirmed';
                    const isCorrected = chip.status === 'corrected';
                    return (
                      <div
                        key={id}
                        className="p-4 rounded-2xl bg-surface border border-border flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-[13px] font-bold uppercase tracking-wide text-text-secondary">
                            {KIND_LABELS[chip.kind] || chip.kind}
                          </div>
                          <div className="text-[28px] font-bold text-text-primary leading-tight">
                            {chip.display}
                          </div>
                          <div className="text-[15px] text-text-secondary truncate mt-0.5">
                            &ldquo;{chip.raw}&rdquo;
                            {isCorrected && chip.originalDisplay !== chip.display
                              ? ` • was ${chip.originalDisplay}`
                              : ''}
                          </div>
                        </div>
                        <span
                          className={`px-3 py-1.5 rounded-xl text-[16px] font-bold shrink-0 ${
                            isConfirmed || isCorrected
                              ? 'bg-status-confirmed text-white'
                              : 'bg-status-unconfirmed text-text-primary'
                          }`}
                        >
                          {isConfirmed
                            ? '✓ Confirmed'
                            : isCorrected
                            ? '✓ Corrected by staff'
                            : '⚠ Unconfirmed'}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={handleStartNewConversation}
                className="w-full min-h-[68px] rounded-2xl bg-primary text-white text-[22px] font-bold"
              >
                Start new conversation
              </button>
              <p className="text-[20px] text-text-secondary text-center leading-snug">
                SunLo एक सहायक मदद है—दुभाषिए या मेडिकल, पैसे और कानूनी जानकारी की पुष्टि का विकल्प नहीं है। /
                SunLo is an aid, not a substitute for an interpreter or for confirming medical, money, or legal details.
              </p>
            </div>
          </main>
        )}
      </div>

      {/* ==================== FULL-SCREEN STAFF CONFIRMATION CARD ==================== */}
      {view === 'listening' && activeConfirmChip && !activeOverlay && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Staff confirmation"
          className="fixed inset-0 z-50 bg-bg flex flex-col items-center justify-center p-4"
        >
          <div className="w-full max-w-[390px] bg-surface border-2 border-border rounded-3xl p-6 flex flex-col gap-5 shadow-sm">
            {!numpadMode ? (
              activeConfirmChip.confusable ? (
                /* Confusable Guard Card (R3: explicit tap, no pre-selection) */
                <>
                  <div className="text-center">
                    <p className="text-[18px] text-text-secondary font-medium">
                      Confusable Number Check ({confirmQueue.length} remaining)
                    </p>
                    <h2 className="text-[28px] font-bold text-text-primary mt-2">
                      {activeConfirmChip.display} ya{' '}
                      {activeConfirmChip.confusable.alternativeDisplay}?
                    </h2>
                    {activeConfirmChip.hindiWord && (
                      <p className="text-[20px] text-text-secondary mt-1">
                        {activeConfirmChip.value} •{' '}
                        {script === 'devanagari'
                          ? renderInScript(activeConfirmChip.hindiWord, 'devanagari')
                          : activeConfirmChip.hindiWord}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3 mt-1">
                    <button
                      type="button"
                      onClick={() =>
                        handleConfirmConfusableChoice(
                          activeConfirmChip.display,
                          activeConfirmChip.value
                        )
                      }
                      className="min-h-[80px] rounded-2xl bg-surface-secondary border-2 border-primary text-text-primary text-[24px] font-bold flex flex-col items-center justify-center"
                    >
                      <span>{activeConfirmChip.display}</span>
                      <span className="text-[15px] font-normal text-text-secondary">
                        {script === 'devanagari'
                          ? renderInScript(activeConfirmChip.confusable.word, 'devanagari')
                          : activeConfirmChip.confusable.word}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleConfirmConfusableChoice(
                          activeConfirmChip.confusable.alternativeDisplay,
                          activeConfirmChip.confusable.alternativeValue
                        )
                      }
                      className="min-h-[80px] rounded-2xl bg-surface-secondary border-2 border-primary text-text-primary text-[24px] font-bold flex flex-col items-center justify-center"
                    >
                      <span>{activeConfirmChip.confusable.alternativeDisplay}</span>
                      <span className="text-[15px] font-normal text-text-secondary">
                        {script === 'devanagari'
                          ? renderInScript(
                              activeConfirmChip.confusable.alternativeWord,
                              'devanagari'
                            )
                          : activeConfirmChip.confusable.alternativeWord}
                      </span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={handleConfirmNo}
                      className="min-h-[56px] rounded-2xl bg-status-error text-white text-[20px] font-bold"
                    >
                      Neither
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmSkip}
                      className="min-h-[56px] rounded-2xl bg-surface-secondary border border-border text-text-primary text-[20px] font-semibold"
                    >
                      Skip
                    </button>
                  </div>
                </>
              ) : (
                /* Standard Confirmation Card with Digit + Hindi Word Read-Back */
                <>
                  <div className="text-center">
                    <p className="text-[20px] text-text-secondary font-medium">
                      Staff Confirmation ({confirmQueue.length} remaining)
                    </p>
                    <h2 className="text-[28px] font-bold text-text-primary mt-2">
                      Aapne kaha {activeConfirmChip.display}?
                    </h2>
                    <p className="text-[22px] text-text-secondary mt-1">
                      Did you say {activeConfirmChip.display}?
                    </p>
                    {activeConfirmChip.hindiWord && (
                      <div className="mt-2 inline-block px-3 py-1 rounded-xl bg-surface-secondary border border-border text-[20px] font-semibold text-text-primary">
                        {activeConfirmChip.value} •{' '}
                        {script === 'devanagari'
                          ? renderInScript(activeConfirmChip.hindiWord, 'devanagari')
                          : activeConfirmChip.hindiWord}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3 mt-2">
                    <button
                      type="button"
                      onClick={handleConfirmYes}
                      className="min-h-[76px] rounded-2xl bg-status-confirmed text-white text-[24px] font-bold"
                    >
                      Haan / Yes
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmNo}
                      className="min-h-[76px] rounded-2xl bg-status-error text-white text-[24px] font-bold"
                    >
                      Nahi / No
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleConfirmSkip}
                    className="min-h-[56px] rounded-2xl bg-surface-secondary border border-border text-text-primary text-[20px] font-semibold"
                  >
                    Skip
                  </button>
                </>
              )
            ) : (
              /* Functional Staff Number Pad (supports single values, time, and dual-end ranges) */
              <>
                <div className="text-center">
                  <p className="text-[18px] text-text-secondary font-medium">
                    Enter correct {activeConfirmChip.kind}
                  </p>
                  {isRangeChip(activeConfirmChip) ? (
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveRangeField('from')}
                        className={`p-3 rounded-xl border-2 text-[28px] font-bold min-h-[60px] ${
                          activeRangeField === 'from'
                            ? 'bg-surface border-primary'
                            : 'bg-surface-secondary border-border'
                        }`}
                      >
                        <span className="block text-[12px] text-text-secondary font-medium">
                          From
                        </span>
                        {numpadValue || '0'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveRangeField('to')}
                        className={`p-3 rounded-xl border-2 text-[28px] font-bold min-h-[60px] ${
                          activeRangeField === 'to'
                            ? 'bg-surface border-primary'
                            : 'bg-surface-secondary border-border'
                        }`}
                      >
                        <span className="block text-[12px] text-text-secondary font-medium">
                          To
                        </span>
                        {rangeToValue || '0'}
                      </button>
                    </div>
                  ) : (
                    <div className="mt-2 p-3 rounded-xl bg-surface-secondary border border-border text-[32px] font-bold min-h-[60px]">
                      {numpadValue || '0'}
                    </div>
                  )}
                  {numpadError && (
                    <p role="alert" className="mt-2 text-[16px] font-semibold text-status-error">
                      {numpadError}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {padKeys.map((key) => (
                    <button
                      key={key}
                      type="button"
                      aria-label={key === '⌫' ? 'Backspace' : key === ':' ? 'Colon' : key === '.' ? 'Decimal' : key}
                      onClick={() => handlePadKey(key)}
                      className="min-h-[56px] rounded-xl bg-surface-secondary border border-border text-[24px] font-bold active:bg-border"
                    >
                      {key}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={closeNumpad}
                    className="min-h-[56px] rounded-2xl bg-surface border border-border text-text-primary text-[20px] font-semibold"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveCorrection}
                    className="min-h-[56px] rounded-2xl bg-primary text-white text-[20px] font-bold"
                  >
                    Save
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ==================== DHEERE BOLIYE / DOBARA OVERLAYS ==================== */}
      {activeOverlay && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-bg flex flex-col items-center justify-center p-4"
        >
          <div className="w-full max-w-[390px] bg-surface border-2 border-border rounded-3xl p-6 flex flex-col justify-between gap-6 min-h-[360px]">
            {activeOverlay === 'slow' ? (
              <div className="my-auto text-center">
                <h2 className="text-[36px] font-bold text-text-primary leading-tight">
                  Kripya dheere boliye
                </h2>
                <p className="text-[28px] text-text-secondary mt-3 leading-snug">
                  Please speak slowly
                </p>
              </div>
            ) : (
              <div className="my-auto text-center">
                <p className="text-[18px] text-text-secondary mb-2">Dobara / Repeat</p>
                <p className="text-[48px] font-bold text-text-primary leading-[1.2] break-words">
                  {renderInScript(lastSentence, script, myWords)}
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setActiveOverlay(null)}
              className="w-full min-h-[64px] rounded-2xl bg-primary text-white text-[22px] font-bold"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* ==================== 3-SECOND VOICE COMMAND UNDO BANNER ==================== */}
      {pendingVoiceCmd && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-2rem)] max-w-[358px] bg-text-primary text-white rounded-2xl p-4 shadow-lg flex items-center justify-between gap-3"
        >
          <span className="text-[20px] font-semibold truncate">
            Heard: {pendingVoiceCmd.label}
          </span>
          <button
            type="button"
            onClick={clearPendingVoiceCmd}
            className="min-h-[56px] px-5 rounded-xl bg-status-unconfirmed text-text-primary text-[20px] font-bold shrink-0"
          >
            Undo
          </button>
        </div>
      )}

      {/* ==================== DEV-ONLY LINE TESTER (?dev=1) ==================== */}
      {isDevMode && view === 'listening' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!devLineInput.trim()) return;
            processTranscriptLine({
              text: devLineInput.trim(),
              words: null,
              isFinal: true,
              mode: 'offline'
            });
            setDevLineInput('');
          }}
          className="fixed top-2 left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-2rem)] max-w-[358px] flex gap-2 bg-surface border-2 border-primary rounded-xl p-1.5 shadow-sm"
        >
          <input
            type="text"
            value={devLineInput}
            onChange={(e) => setDevLineInput(e.target.value)}
            placeholder="Dev: type line & Enter..."
            aria-label="Dev line tester"
            className="flex-1 min-h-[44px] px-3 rounded-lg bg-surface-secondary text-[16px] text-text-primary"
          />
          <button
            type="submit"
            className="min-h-[44px] px-3 rounded-lg bg-primary text-white text-[15px] font-bold"
          >
            Send
          </button>
        </form>
      )}
    </div>
  );
}

export default function App() {
  const [resetKey, setResetKey] = useState(0);
  return (
    <SunLoErrorBoundary onReset={() => setResetKey((k) => k + 1)}>
      <SunLoApp key={resetKey} />
    </SunLoErrorBoundary>
  );
}
