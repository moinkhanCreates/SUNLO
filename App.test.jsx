// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

let latestCallbacks = null;
let mockEngineInstance = null;

vi.mock('./speech.js', () => ({
  checkLocalModelAvailable: vi.fn(async () => true),
  createSpeechEngine: vi.fn((callbacks) => {
    latestCallbacks = callbacks;
    mockEngineInstance = {
      start: vi.fn(() => {
        callbacks.onModeChange?.('fallback');
        callbacks.onStatusChange?.('listening');
      }),
      useFallback: vi.fn(),
      stop: vi.fn(() => {
        callbacks.onStatusChange?.('stopped');
      }),
      retry: vi.fn(),
      getMode: () => 'fallback'
    };
    return mockEngineInstance;
  })
}));

import App, { SunLoErrorBoundary, formatKeyFactsText } from './App.jsx';

function emitSpeech(text) {
  act(() => {
    latestCallbacks?.onResult?.({
      text,
      words: null,
      isFinal: true,
      mode: 'fallback',
      belowSpeechThreshold: false
    });
  });
}

function enterDigitsOnPad(digits) {
  // Clear existing digits
  const backBtn = screen.getByRole('button', { name: 'Backspace' });
  for (let i = 0; i < 10; i++) {
    fireEvent.click(backBtn);
  }
  for (const ch of digits) {
    const label = ch === ':' ? 'Colon' : ch === '.' ? 'Decimal' : ch;
    fireEvent.click(screen.getByRole('button', { name: label }));
  }
}

describe('SunLo App — Multi-conversation, Neither/NumberPad, & ErrorBoundary', () => {
  beforeEach(() => {
    localStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
    window.history.replaceState({}, '', '/');
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('survives Conversation 1 -> Stop -> Start new conversation -> Conversation 2 -> Neither -> 85000 -> Save -> Key Facts', () => {
    render(<App />);

    // Add a word to My words to verify it stays untouched after Start new conversation
    fireEvent.click(screen.getByRole('button', { name: /My words/i }));
    fireEvent.change(screen.getByLabelText('New vocabulary word'), { target: { value: 'Metformin' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    // Conversation 1
    fireEvent.click(screen.getByRole('button', { name: /Start Listening/i }));
    emitSpeech('Total pachaas rupaye hue');
    fireEvent.click(screen.getByRole('button', { name: /Skip/i }));
    fireEvent.click(screen.getByRole('button', { name: /Stop/i }));
    expect(screen.getByText('Key facts')).toBeInTheDocument();

    // Start new conversation
    fireEvent.click(screen.getByRole('button', { name: /Start new conversation/i }));
    expect(screen.getByRole('button', { name: /My words \(1\)/i })).toBeInTheDocument();

    // Conversation 2 with confusable currency chip (heard as ₹50,000)
    fireEvent.click(screen.getByRole('button', { name: /Start Listening/i }));
    emitSpeech('pachaas hazaar rupaye jama hue');

    expect(screen.getByText(/₹50,000 ya ₹55,000\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Neither' }));

    // Number pad opens without crashing
    expect(screen.getByText(/Enter correct currency/i)).toBeInTheDocument();
    enterDigitsOnPad('85000');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    // Stop and verify Key Facts
    fireEvent.click(screen.getByRole('button', { name: /Stop/i }));
    expect(screen.getByText('₹85,000')).toBeInTheDocument();
    expect(screen.getByText(/Corrected by staff/i)).toBeInTheDocument();
  });

  it('works cleanly across three conversations in a row', () => {
    render(<App />);

    for (let conv = 1; conv <= 3; conv++) {
      fireEvent.click(screen.getByRole('button', { name: /Start Listening/i }));
      emitSpeech('sattar hazaar rupaye jama hue');
      fireEvent.click(screen.getByRole('button', { name: 'Neither' }));
      enterDigitsOnPad('85000');
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
      fireEvent.click(screen.getByRole('button', { name: /Stop/i }));
      expect(screen.getByText('₹85,000')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Start new conversation/i }));
    }
  });

  it('opens the number pad via voice "nahi" on a confusable card in conversation 2', () => {
    render(<App />);

    // Conversation 1
    fireEvent.click(screen.getByRole('button', { name: /Start Listening/i }));
    emitSpeech('pandrah tareekh');
    fireEvent.click(screen.getByRole('button', { name: /Haan \/ Yes/i }));
    fireEvent.click(screen.getByRole('button', { name: /Stop/i }));
    fireEvent.click(screen.getByRole('button', { name: /Start new conversation/i }));

    // Conversation 2
    fireEvent.click(screen.getByRole('button', { name: /Start Listening/i }));
    emitSpeech('pachhattar rupaye');
    emitSpeech('nahi');

    expect(screen.getByText(/Enter correct currency/i)).toBeInTheDocument();
    enterDigitsOnPad('80');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.click(screen.getByRole('button', { name: /Stop/i }));
    expect(screen.getByText('₹80')).toBeInTheDocument();
  });

  it('corrects lakh currency, ranges (From/To), times (HH:MM), and validates dates (1-31)', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Start Listening/i }));

    // 1. Lakh currency
    emitSpeech('ek lakh pachchis hazaar');
    fireEvent.click(screen.getByRole('button', { name: /Nahi \/ No/i }));
    enterDigitsOnPad('250000');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    // 2. Range (From/To)
    emitSpeech('das se pandrah percent chhoot');
    fireEvent.click(screen.getByRole('button', { name: /Nahi \/ No/i }));
    enterDigitsOnPad('12');
    fireEvent.click(screen.getByRole('button', { name: /^To\b/i }));
    enterDigitsOnPad('18');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    // 3. Time (HH:MM)
    emitSpeech('subah saadhe nau baje');
    fireEvent.click(screen.getByRole('button', { name: /Nahi \/ No/i }));
    enterDigitsOnPad('10:15');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    // 4. Date (1-31 guard)
    emitSpeech('pandrah tareekh');
    fireEvent.click(screen.getByRole('button', { name: /Nahi \/ No/i }));
    enterDigitsOnPad('35');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText(/Enter a day between 1 and 31/i)).toBeInTheDocument();
    enterDigitsOnPad('20');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    fireEvent.click(screen.getByRole('button', { name: /Stop/i }));
    expect(screen.getByText('₹2,50,000')).toBeInTheDocument();
    expect(screen.getByText('12-18%')).toBeInTheDocument();
    expect(screen.getByText('10:15 AM')).toBeInTheDocument();
    expect(screen.getByText('20th')).toBeInTheDocument();
  });

  it('renders ErrorBoundary fallback with working Retry instead of a blank screen', () => {
    let shouldThrow = true;
    function Bomb() {
      if (shouldThrow) throw new Error('Simulated render crash');
      return <div>Recovered Cleanly</div>;
    }

    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <SunLoErrorBoundary>
        <Bomb />
      </SunLoErrorBoundary>
    );

    expect(screen.getByText(/Kuch gadbad hui \/ Something went wrong/i)).toBeInTheDocument();
    shouldThrow = false;
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(screen.getByText('Recovered Cleanly')).toBeInTheDocument();
    consoleSpy.mockRestore();
  });
});

describe('Phase C: Voice Flow Verification (a-h, interim guard, & 3s Undo edge cases)', () => {
  beforeEach(() => {
    localStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
    window.history.replaceState({}, '', '/?dev=1');
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    vi.clearAllMocks();
  });

  it('a-d: handles 3+ field dosage card, range pad, time pad, and queued confusable cards via dev tester', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Dev: Open Listening/i }));
    const devInput = screen.getByLabelText('Dev line tester');

    // a. Structured dosage card (heard fields only)
    fireEvent.change(devInput, { target: { value: 'Metformin 500 mg ek goli subah shaam paanch din tak' } });
    fireEvent.submit(devInput.closest('form'));
    expect(screen.getByText('Dosage Summary (heard)')).toBeInTheDocument();
    expect(screen.getAllByText('Metformin').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('500 mg').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('1 tablet').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('2 times a day').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('5 days').length).toBeGreaterThanOrEqual(1);
    // Clear 4 chips
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole('button', { name: /Skip/i }));

    // b. Range card (From/To)
    fireEvent.change(devInput, { target: { value: 'das se pandrah percent chhoot milegi' } });
    fireEvent.submit(devInput.closest('form'));
    fireEvent.click(screen.getByRole('button', { name: /Nahi \/ No/i }));
    enterDigitsOnPad('12');
    fireEvent.click(screen.getByRole('button', { name: /^To\b/i }));
    enterDigitsOnPad('18');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    // c. Time card (HH:MM)
    fireEvent.change(devInput, { target: { value: 'subah saadhe nau baje aaiye' } });
    fireEvent.submit(devInput.closest('form'));
    fireEvent.click(screen.getByRole('button', { name: /Nahi \/ No/i }));
    enterDigitsOnPad('10:15');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    // d. Two confusable chips in one sentence -> one card at a time
    fireEvent.change(devInput, { target: { value: 'pachaas ya pachpan rupaye' } });
    fireEvent.submit(devInput.closest('form'));
    expect(screen.getByText(/Confusable Number Check \(2 remaining\)/i)).toBeInTheDocument();
    const dDialog = screen.getByRole('dialog', { name: 'Staff confirmation' });
    fireEvent.click(within(dDialog).getByRole('button', { name: /50\s+पचास/i }));
    expect(screen.getByText(/Confusable Number Check \(1 remaining\)/i)).toBeInTheDocument();
    const dDialog2 = screen.getByRole('dialog', { name: 'Staff confirmation' });
    fireEvent.click(within(dDialog2).getByRole('button', { name: /₹55/i }));

    fireEvent.click(screen.getByRole('button', { name: /Stop/i }));
    expect(screen.getByText('12-18%')).toBeInTheDocument();
    expect(screen.getByText('10:15 AM')).toBeInTheDocument();
  });

  it('e-h: tests voice haan + 3s Undo, confusable ignoring haan, no-card haan, band karo, interim & concurrent events', () => {
    vi.useFakeTimers();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Start Listening/i }));

    // g. No card open + "haan" -> no caption, no chip
    emitSpeech('haan');
    expect(screen.queryByText(/^haan$/i)).not.toBeInTheDocument();

    // Interim SpeechRecognition result must NEVER trigger matchCommand
    act(() => {
      latestCallbacks?.onResult?.({
        text: 'band karo',
        words: null,
        isFinal: false,
        mode: 'fallback',
        belowSpeechThreshold: false
      });
    });
    expect(screen.queryByText(/Heard: band karo/i)).not.toBeInTheDocument();

    // e. Open standard card + "haan" -> Undo keeps open; without Undo confirms after 3s
    emitSpeech('pandrah tareekh');
    emitSpeech('haan');
    expect(screen.getByText(/Heard: haan/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByText(/Did you say 15th\?/i)).toBeInTheDocument();

    // Send "haan" again AND a new chip arrives during 3s Undo
    emitSpeech('haan');
    emitSpeech('teen din');
    act(() => {
      vi.advanceTimersByTime(3100);
    });
    // 15th confirmed & removed from queue; 3 days card is now open!
    expect(screen.getByText(/Did you say 3 days\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Skip/i }));

    // f. Confusable card + "haan" does nothing
    emitSpeech('pachhattar rupaye');
    emitSpeech('haan');
    expect(screen.getByText(/₹75 ya ₹70\?/i)).toBeInTheDocument();
    expect(screen.queryByText(/Heard: haan/i)).not.toBeInTheDocument();
    const dialog = screen.getByRole('dialog', { name: 'Staff confirmation' });
    fireEvent.click(within(dialog).getByRole('button', { name: /₹75/i }));

    // h. "band karo" with Undo, then without Undo -> Key Facts
    emitSpeech('band karo');
    expect(screen.getByText(/Heard: band karo/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.queryByText('Key facts')).not.toBeInTheDocument();

    emitSpeech('band karo');
    act(() => {
      vi.advanceTimersByTime(3100);
    });
    expect(screen.getByText('Key facts')).toBeInTheDocument();
    expect(screen.getByText('15th')).toBeInTheDocument();
    expect(screen.getAllByText('✓ Confirmed')).toHaveLength(2);
  });
});

describe('Phase E: Key Facts Copy/Save PNG, Skip-rate tracker, & Dev Accuracy Panel', () => {
  beforeEach(() => {
    localStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('formatKeyFactsText formats confirmed, corrected (with original), unconfirmed, and dosage summary', () => {
    const text = formatKeyFactsText(
      [
        { display: '₹80', originalDisplay: '₹75', kind: 'currency', status: 'corrected' },
        { display: '2 times a day', originalDisplay: '2 times a day', kind: 'dosage', status: 'confirmed' },
        { display: '15th', originalDisplay: '15th', kind: 'date', status: 'unconfirmed' }
      ],
      [{ drug: 'Metformin', strength: '500 mg', howOften: '2 times a day' }]
    );
    expect(text).toContain('Metformin • 500 mg • 2 times a day');
    expect(text).toContain('₹80 [currency] — ✓ Corrected by staff (was ₹75)');
    expect(text).toContain('2 times a day [dosage] — ✓ Confirmed');
    expect(text).toContain('15th [date] — ⚠ Unconfirmed');
  });

  it('shows Copy text, Save image, skip-rate warning (>30%), and empty Dev Accuracy Panel when ?dev=1', async () => {
    window.history.replaceState({}, '', '/?dev=1');
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true
    });

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Start Listening/i }));
    emitSpeech('pandrah tareekh');
    fireEvent.click(screen.getByRole('button', { name: /Skip/i }));
    fireEvent.click(screen.getByRole('button', { name: /Stop/i }));

    expect(screen.getByText(/Dev Stop-Rule Warning: Skip rate is 100%/i)).toBeInTheDocument();
    expect(screen.getByText(/Dev Accuracy Panel/i)).toBeInTheDocument();
    expect(screen.getByText(/empty until real eval data/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Copy text' }));
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0][0]).toContain('15th [date] — ⚠ Unconfirmed');
    expect(screen.getByRole('button', { name: 'Save image' })).toBeInTheDocument();
  });
});
