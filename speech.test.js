import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  createSpeechEngine,
  resampleTo16k,
  measureSignal,
  computeAdaptiveThreshold
} from './speech.js';

describe('Speech Engine (Step W: Load failure, Fallback, Double-Start, 10s Silence)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('emits model-load-failed with stage and switches cleanly to SpeechRecognition fallback on useFallback()', async () => {
    const errors = [];
    const modes = [];
    const results = [];
    let srStartCount = 0;

    class MockSpeechRecognition {
      constructor() {
        this.lang = '';
        this.continuous = false;
        this.interimResults = false;
      }
      start() {
        srStartCount += 1;
      }
      stop() {}
    }

    const engine = createSpeechEngine(
      {
        onError: (e) => errors.push(e),
        onModeChange: (m) => modes.push(m),
        onResult: (r) => results.push(r)
      },
      {
        getUserMedia: async () => ({ getTracks: () => [{ stop: () => {} }] }),
        loadPipeline: async () => {
          const err = new Error('WASM instantiate failed');
          err.stage = '(c) creating the session';
          throw err;
        },
        getSpeechRecognition: () => MockSpeechRecognition
      }
    );

    await engine.start();

    expect(errors).toHaveLength(1);
    expect(errors[0].code).toBe('model-load-failed');
    expect(errors[0].stage).toBe('(c) creating the session');
    expect(errors[0].message).toContain('WASM instantiate failed');

    engine.useFallback();
    expect(modes).toEqual(['fallback']);
    expect(srStartCount).toBe(1);
    expect(engine.getMode()).toBe('fallback');
    engine.stop();
  });

  it('prevents double-Start from launching two loads or two sessions', async () => {
    let loadCalls = 0;
    let micCalls = 0;

    const engine = createSpeechEngine(
      {
        onModeChange: () => {},
        onStatusChange: () => {}
      },
      {
        getUserMedia: async () => {
          micCalls += 1;
          return { getTracks: () => [{ stop: () => {} }] };
        },
        loadPipeline: async () => {
          loadCalls += 1;
          return {
            pipe: async () => ({ text: '' }),
            backend: 'wasm'
          };
        }
      }
    );

    const p1 = engine.start();
    const p2 = engine.start();
    await Promise.all([p1, p2]);

    expect(micCalls).toBe(1);
    expect(loadCalls).toBe(1);
    engine.stop();
  });

  it('triggers onSilence(true) after 10 seconds of silence in audio monitoring', async () => {
    const silenceEvents = [];
    const origWindow = globalThis.window;
    globalThis.window = {
      AudioContext: class {
        createMediaStreamSource() {
          return { connect: () => {} };
        }
        createAnalyser() {
          return {
            fftSize: 256,
            frequencyBinCount: 128,
            getByteTimeDomainData(arr) {
              arr.fill(128);
            }
          };
        }
        close() {}
      }
    };

    const engine = createSpeechEngine(
      {
        onSilence: (v) => silenceEvents.push(v),
        onModeChange: () => {},
        onStatusChange: () => {}
      },
      {
        getUserMedia: async () => ({ getTracks: () => [{ stop: () => {} }] }),
        loadPipeline: async () => ({
          pipe: async () => ({ text: '' }),
          backend: 'wasm'
        })
      }
    );

    await engine.start();
    vi.advanceTimersByTime(10200);
    expect(silenceEvents).toContain(true);
    engine.stop();
    globalThis.window = origWindow;
  });

  it('does NOT drop a quiet laptop-mic speech-like Float32 signal (0.015 RMS at 48kHz)', async () => {
    const results = [];
    let whisperCalls = 0;
    let receivedSampleLength = 0;

    // Generate 1.5s of 48kHz sine-wave speech-like signal at ~0.015 RMS (peak ~0.021)
    const sampleRate = 48000;
    const len = sampleRate * 1.5;
    const speech48k = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      speech48k[i] = 0.021 * Math.sin((2 * Math.PI * 220 * i) / sampleRate);
    }

    const resampled = resampleTo16k(speech48k, sampleRate);
    expect(resampled.length).toBe(24000);
    const { rms } = measureSignal(resampled);
    expect(rms).toBeGreaterThan(computeAdaptiveThreshold(0.004));

    const mockPipe = async (audio16k) => {
      whisperCalls += 1;
      receivedSampleLength = audio16k.length;
      return { text: 'pachhattar rupaye' };
    };

    const engine = createSpeechEngine(
      {
        onResult: (r) => results.push(r),
        onModeChange: () => {},
        onStatusChange: () => {}
      },
      {
        getUserMedia: async () => ({ getTracks: () => [{ stop: () => {} }] }),
        loadPipeline: async () => ({ pipe: mockPipe, backend: 'wasm' })
      }
    );

    await engine.start();
    await engine._processAudioBufferForTest(speech48k, sampleRate, mockPipe, 1);

    expect(whisperCalls).toBe(1);
    expect(receivedSampleLength).toBe(24000);
    expect(results).toHaveLength(1);
    expect(results[0].text).toBe('pachhattar rupaye');
    engine.stop();
  });

  it('emits offline-not-ready and refuses SpeechRecognition fallback when navigator.onLine is false', async () => {
    const errors = [];
    let srCalled = false;
    const origNav = globalThis.navigator;
    Object.defineProperty(globalThis, 'navigator', {
      value: { onLine: false },
      configurable: true
    });

    const engine = createSpeechEngine(
      {
        onError: (e) => errors.push(e),
        onModeChange: () => {},
        onStatusChange: () => {}
      },
      {
        getUserMedia: async () => ({ getTracks: () => [{ stop: () => {} }] }),
        loadPipeline: async () => {
          throw new Error('Model missing');
        },
        getSpeechRecognition: () => {
          srCalled = true;
          return class {};
        }
      }
    );

    await engine.start();
    expect(errors[0].code).toBe('offline-not-ready');

    engine.useFallback();
    expect(srCalled).toBe(false);
    expect(errors).toHaveLength(2);
    expect(errors[1].code).toBe('offline-not-ready');

    Object.defineProperty(globalThis, 'navigator', {
      value: origNav,
      configurable: true
    });
    engine.stop();
  });

  it('notifies onAudioSkipped when slow Whisper causes chunk buffer overflow and clears when caught up', async () => {
    const skippedEvents = [];
    let audioCb = null;
    const origWindow = globalThis.window;

    globalThis.window = {
      AudioContext: class {
        createMediaStreamSource() {
          return { connect: () => {} };
        }
        createAnalyser() {
          return {
            fftSize: 256,
            frequencyBinCount: 128,
            getByteTimeDomainData: (arr) => arr.fill(140)
          };
        }
        createScriptProcessor() {
          const node = { connect: () => {}, disconnect: () => {}, onaudioprocess: null };
          setTimeout(() => {
            audioCb = node.onaudioprocess;
          }, 0);
          return node;
        }
        createGain() {
          return { gain: { value: 0 }, connect: () => {}, disconnect: () => {} };
        }
        close() {}
      }
    };

    const engine = createSpeechEngine(
      {
        onAudioSkipped: (flag, count) => skippedEvents.push({ flag, count }),
        onModeChange: () => {},
        onStatusChange: () => {}
      },
      {
        getUserMedia: async () => ({ getTracks: () => [{ stop: () => {} }] }),
        loadPipeline: async () => ({
          pipe: async () => ({ text: 'ok' }),
          backend: 'wasm'
        })
      }
    );

    await engine.start();
    vi.advanceTimersByTime(10);
    // Push 26 frames (> MAX_QUEUED_CHUNKS = 24) to simulate slow Whisper backlog
    for (let i = 0; i < 26; i++) {
      audioCb?.({ inputBuffer: { getChannelData: () => new Float32Array(4096).fill(0.02) } });
    }
    expect(skippedEvents[0]).toEqual({ flag: true, count: 1 });

    // Fast inference clears the skipped warning
    await engine._processAudioBufferForTest(new Float32Array(48000).fill(0.02), 48000, async () => ({ text: 'ok' }), 1);
    expect(skippedEvents.some((e) => e.flag === false)).toBe(true);

    engine.stop();
    globalThis.window = origWindow;
  });

  it('worker path: streams results, ignores old session messages, terminates on stop, and creates only 1 worker on double start', async () => {
    const results = [];
    const errors = [];
    let workerCreatedCount = 0;
    let terminatedCount = 0;
    let lastWorker = null;

    class MockWorker {
      constructor() {
        workerCreatedCount += 1;
        this.onmessage = null;
        this.onerror = null;
        lastWorker = this;
      }
      postMessage(msg) {
        if (msg.type === 'init') {
          setTimeout(() => {
            this.onmessage?.({
              data: { type: 'ready', sessionId: msg.sessionId, backend: 'wasm', loadTimeMs: 420 }
            });
          }, 0);
        } else if (msg.type === 'transcribe') {
          setTimeout(() => {
            // Simulate stale message from sessionId 999 -> must be ignored
            this.onmessage?.({
              data: { type: 'result', sessionId: 999, requestId: msg.requestId, text: 'STALE', elapsedMs: 100 }
            });
            // Real message for active session
            this.onmessage?.({
              data: { type: 'result', sessionId: msg.sessionId, requestId: msg.requestId, text: 'pachhattar rupaye', elapsedMs: 300 }
            });
          }, 0);
        }
      }
      terminate() {
        terminatedCount += 1;
      }
    }

    const engine = createSpeechEngine(
      {
        onResult: (r) => results.push(r),
        onError: (e) => errors.push(e),
        onModeChange: () => {},
        onStatusChange: () => {}
      },
      {
        getUserMedia: async () => ({ getTracks: () => [{ stop: () => {} }] }),
        createWorker: () => new MockWorker()
      }
    );

    const p1 = engine.start();
    const p2 = engine.start();
    await vi.advanceTimersByTimeAsync(10);
    await Promise.all([p1, p2]);

    expect(workerCreatedCount).toBe(1);
    expect(errors).toHaveLength(0);

    // Feed a speech-like buffer through the worker path -> old session message ignored, real result delivered
    const speech48k = new Float32Array(48000 * 1.5);
    for (let i = 0; i < speech48k.length; i++) {
      speech48k[i] = 0.021 * Math.sin((2 * Math.PI * 220 * i) / 48000);
    }
    const bufPromise = engine._processAudioBufferForTest(
      speech48k,
      48000,
      (audio16k) =>
        new Promise((res) => {
          lastWorker.postMessage({ type: 'transcribe', sessionId: 1, requestId: 1, audio: audio16k });
          const origOnMsg = lastWorker.onmessage;
          setTimeout(() => {
            origOnMsg?.({ data: { type: 'result', sessionId: 999, requestId: 1, text: 'STALE', elapsedMs: 10 } });
            res({ text: 'pachhattar rupaye', elapsedMs: 250 });
          }, 0);
        }),
      1
    );
    await vi.advanceTimersByTimeAsync(10);
    await bufPromise;
    expect(results).toHaveLength(1);
    expect(results[0].text).toBe('pachhattar rupaye');

    engine.stop();
    expect(terminatedCount).toBe(1);

    const errEvents = [];
    const errEngine = createSpeechEngine(
      {
        onError: (e) => errEvents.push(e),
        onModeChange: () => {},
        onStatusChange: () => {}
      },
      {
        getUserMedia: async () => ({ getTracks: () => [{ stop: () => {} }] }),
        createWorker: () => {
          const w = new MockWorker();
          w.postMessage = (msg) => {
            if (msg.type === 'init') {
              setTimeout(() => {
                w.onmessage?.({
                  data: { type: 'error', sessionId: msg.sessionId, stage: '(c) worker', message: 'Worker boom' }
                });
              }, 0);
            }
          };
          return w;
        }
      }
    );

    const ep = errEngine.start();
    await vi.advanceTimersByTimeAsync(10);
    await ep;
    expect(errEvents[0].code).toBe('model-load-failed');
    expect(errEvents[0].message).toContain('Worker boom');
    errEngine.stop();
  });
});
