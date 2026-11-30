/**
 * Unified Speech Engine for SunLo.
 *
 * 1. Primary (Offline): Xenova/whisper-tiny via Web Worker (whisperWorker.js)
 *    with ?noworker=1 main-thread fallback for debugging.
 * 2. Fallback: Browser SpeechRecognition (hi-IN, continuous, interim results).
 */

import { pipeline, env } from '@huggingface/transformers';

const WHISPER_MODEL = 'Xenova/whisper-tiny';
const EXPECTED_MODEL_MB = 43;
const MODEL_LOAD_TIMEOUT_MS = 60000;
const WARMUP_TIMEOUT_MS = 15000;
const LATENCY_LIMIT_MS = 2000;
const CONSECUTIVE_SLOW_LIMIT = 2;
const NOISE_DURATION_MS = 3000;
const SILENCE_DURATION_MS = 10000;
const CHUNK_INTERVAL_MS = 2000;
const OVERLAP_SAMPLES_16K = 4000; // 0.25s overlap at 16kHz
const MAX_QUEUED_CHUNKS = 24; // cap buffered frames so chunks never queue unbounded
export const MIN_RMS_THRESHOLD = 0.006;
export const SPEECH_LEVEL_THRESHOLD = 0.06;

let cachedWhisperPipe = null;
let cachedBackend = 'wasm';
let cachedLoadTimeMs = 0;
let inFlightLoadPromise = null;

function configureLocalTransformers() {
  env.allowLocalModels = true;
  env.localModelPath = '/models/';
  env.allowRemoteModels = false;
  env.useBrowserCache = true;

  if (env.backends?.onnx?.wasm) {
    env.backends.onnx.wasm.wasmPaths = '/ort/';
    env.backends.onnx.wasm.numThreads = 1;
  }
}

export async function checkLocalModelAvailable() {
  try {
    const res = await fetch(`/models/${WHISPER_MODEL}/config.json`, { method: 'GET' });
    if (!res.ok) return false;
    const text = await res.text();
    return text.trim().startsWith('{');
  } catch {
    return false;
  }
}

function defaultGetSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function resampleTo16k(buffer, sourceRate) {
  if (!sourceRate || sourceRate === 16000) return buffer;
  const ratio = sourceRate / 16000;
  const newLength = Math.round(buffer.length / ratio);
  const result = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const idx = Math.min(Math.round(i * ratio), buffer.length - 1);
    result[i] = buffer[idx];
  }
  return result;
}

export function measureSignal(samples) {
  if (!samples || samples.length === 0) return { rms: 0, peak: 0 };
  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const abs = Math.abs(samples[i]);
    if (abs > peak) peak = abs;
    sumSq += samples[i] * samples[i];
  }
  return {
    rms: Math.sqrt(sumSq / samples.length),
    peak
  };
}

export function computeAdaptiveThreshold(noiseFloorRms) {
  return Math.max(MIN_RMS_THRESHOLD, Math.min(0.05, noiseFloorRms * 2.5));
}

function shouldUseWorker(deps) {
  if (deps.loadPipeline) return false;
  if (deps.createWorker) return true;
  if (typeof Worker === 'undefined') return false;
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('noworker') === '1') return false;
  }
  return true;
}

export function createSpeechEngine(callbacks, deps = {}) {
  const {
    onResult,
    onLevel,
    onNoiseWarning,
    onSilence,
    onModeChange,
    onStatusChange,
    onLoadProgress,
    onDebugStats,
    onAudioSkipped,
    onError
  } = callbacks;

  const loadPipelineMainThread = deps.loadPipeline || (async (onProgress) => {
    if (cachedWhisperPipe) {
      return { pipe: cachedWhisperPipe, backend: cachedBackend, loadTimeMs: cachedLoadTimeMs };
    }
    if (inFlightLoadPromise) return inFlightLoadPromise;

    configureLocalTransformers();

    const fileBytes = new Map();
    let currentStage = '(a) fetching model files';
    const tStart = performance.now();

    const loadTask = (async () => {
      const ortCheck = await fetch('/ort/ort-wasm-simd-threaded.jsep.wasm', { method: 'HEAD' });
      if (!ortCheck.ok) {
        currentStage = '(b) loading ONNX runtime .wasm';
        throw new Error(`ORT wasm HTTP ${ortCheck.status} at /ort/ort-wasm-simd-threaded.jsep.wasm`);
      }

      currentStage = '(c) creating the session';
      const useWebGPU =
        typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).get('webgpu') === '1' &&
        typeof navigator !== 'undefined' &&
        Boolean(navigator.gpu);

      const createWithDevice = async (device) =>
        pipeline('automatic-speech-recognition', WHISPER_MODEL, {
          dtype: 'q8',
          device,
          progress_callback: (info) => {
            if (info?.file && typeof info.loaded === 'number') {
              fileBytes.set(info.file, info.loaded);
              let totalLoaded = 0;
              for (const b of fileBytes.values()) totalLoaded += b;
              const loadedMB = Math.min(EXPECTED_MODEL_MB, Math.round(totalLoaded / (1024 * 1024)));
              onProgress?.({
                loadedMB,
                totalMB: EXPECTED_MODEL_MB,
                file: info.file,
                stage: currentStage
              });
            }
          }
        });

      let selectedBackend = 'wasm';
      let pipe;
      if (useWebGPU) {
        try {
          pipe = await createWithDevice('webgpu');
          selectedBackend = 'webgpu';
        } catch {
          pipe = await createWithDevice('wasm');
          selectedBackend = 'wasm';
        }
      } else {
        pipe = await createWithDevice('wasm');
        selectedBackend = 'wasm';
      }

      const loadTimeMs = Math.round(performance.now() - tStart);
      cachedWhisperPipe = pipe;
      cachedBackend = selectedBackend;
      cachedLoadTimeMs = loadTimeMs;

      Promise.race([
        pipe(new Float32Array(8000), { language: 'hi', task: 'transcribe' }),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Warm-up exceeded 15s')), WARMUP_TIMEOUT_MS)
        )
      ]).catch(() => {});

      return { pipe, backend: selectedBackend, loadTimeMs };
    })();

    const timeoutTask = new Promise((_, reject) =>
      setTimeout(() => {
        const err = new Error(`Timed out after 60s during ${currentStage}`);
        err.stage = currentStage;
        reject(err);
      }, MODEL_LOAD_TIMEOUT_MS)
    );

    inFlightLoadPromise = Promise.race([loadTask, timeoutTask]).catch((err) => {
      err.stage = err.stage || currentStage;
      throw err;
    }).finally(() => {
      inFlightLoadPromise = null;
    });

    return inFlightLoadPromise;
  });

  const getSRCtor = deps.getSpeechRecognition || defaultGetSpeechRecognitionCtor;

  let active = false;
  let isStarting = false;
  let sessionId = 0;
  let mode = 'offline';
  let activeBackend = 'wasm';
  let modelLoadMs = 0;
  let mediaStream = null;
  let audioCtx = null;
  let processorNode = null;
  let silentGainNode = null;
  let analyserNode = null;
  let recognition = null;
  let worker = null;
  let workerRequestCounter = 0;
  const pendingInferResolvers = new Map();
  let levelTimer = null;
  let chunkTimer = null;
  let audioChunks = [];
  let tailOverlap16k = new Float32Array(0);
  let lowOrNoisySince = null;
  let lastSpeechAt = Date.now();
  let silenceNotified = false;
  let noiseNotified = false;
  let isProcessingChunk = false;
  let consecutiveSlowSentences = 0;

  let noiseFloorRms = 0.004;
  let chunkPeakLevel = 0;
  let chunksCaptured = 0;
  let chunksSent = 0;
  let chunksDropped = 0;
  let overflowDropped = 0;
  let audioSkippedActive = false;
  let lastRawOutput = '';
  let lastInferenceMs = 0;

  function emitDebug(extra = {}) {
    onDebugStats?.({
      micPeak: Number(chunkPeakLevel.toFixed(4)),
      noiseFloor: Number(noiseFloorRms.toFixed(4)),
      threshold: Number(computeAdaptiveThreshold(noiseFloorRms).toFixed(4)),
      chunksCaptured,
      chunksSent,
      chunksDropped,
      overflowDropped,
      rawOutput: lastRawOutput,
      lastInferenceMs: Math.round(lastInferenceMs),
      modelLoadMs: Math.round(modelLoadMs),
      activeEngine: mode === 'offline' ? 'whisper-tiny' : 'speech-recognition',
      backend: mode === 'offline' ? activeBackend : 'browser',
      sampleRate: audioCtx?.sampleRate || 0,
      overlapSamples: OVERLAP_SAMPLES_16K,
      ...extra
    });
  }

  function cleanupResources() {
    if (levelTimer) {
      clearInterval(levelTimer);
      levelTimer = null;
    }
    if (chunkTimer) {
      clearInterval(chunkTimer);
      chunkTimer = null;
    }
    if (worker) {
      try {
        worker.terminate();
      } catch {
        // Ignore terminate errors
      }
      worker = null;
    }
    for (const [, rejectFn] of pendingInferResolvers.entries()) {
      rejectFn(new Error('Session stopped'));
    }
    pendingInferResolvers.clear();

    if (recognition) {
      try {
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;
        recognition.stop();
      } catch {
        // Ignore stop errors
      }
      recognition = null;
    }
    if (processorNode) {
      try {
        processorNode.disconnect();
      } catch {
        // Ignore
      }
      processorNode = null;
    }
    if (silentGainNode) {
      try {
        silentGainNode.disconnect();
      } catch {
        // Ignore
      }
      silentGainNode = null;
    }
    if (audioCtx) {
      try {
        audioCtx.close();
      } catch {
        // Ignore
      }
      audioCtx = null;
    }
    if (mediaStream) {
      mediaStream.getTracks().forEach((track) => track.stop());
      mediaStream = null;
    }
    audioChunks = [];
    tailOverlap16k = new Float32Array(0);
    isProcessingChunk = false;
    consecutiveSlowSentences = 0;
    chunkPeakLevel = 0;
  }

  function loadViaWorker(currentSession) {
    return new Promise((resolve, reject) => {
      const useWebGPU =
        typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).get('webgpu') === '1' &&
        typeof navigator !== 'undefined' &&
        Boolean(navigator.gpu);

      const w = deps.createWorker
        ? deps.createWorker()
        : new Worker(new URL('./whisperWorker.js', import.meta.url), { type: 'module' });
      worker = w;

      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        const err = new Error('Timed out after 60s loading Whisper worker');
        err.stage = '(c) creating the session';
        reject(err);
      }, MODEL_LOAD_TIMEOUT_MS);

      w.onerror = (ev) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        const err = new Error(ev?.message || 'Worker failed to start');
        err.stage = '(b) starting speech worker';
        reject(err);
      };

      w.onmessage = (event) => {
        const msg = event.data || {};
        // Ignore any message from an older session id
        if (msg.sessionId !== currentSession || !active || sessionId !== currentSession) {
          return;
        }

        if (msg.type === 'progress') {
          onLoadProgress?.(msg);
        } else if (msg.type === 'ready') {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          const inferFn = (audio16k) =>
            new Promise((resInfer, rejInfer) => {
              if (!worker || !active || sessionId !== currentSession) {
                rejInfer(new Error('Worker stopped'));
                return;
              }
              workerRequestCounter += 1;
              const reqId = workerRequestCounter;
              pendingInferResolvers.set(reqId, (err, res) => {
                if (err) rejInfer(err);
                else resInfer(res);
              });
              const copy = new Float32Array(audio16k);
              worker.postMessage(
                { type: 'transcribe', sessionId: currentSession, requestId: reqId, audio: copy },
                [copy.buffer]
              );
            });
          resolve({ pipe: inferFn, backend: msg.backend || 'wasm', loadTimeMs: msg.loadTimeMs || 0 });
        } else if (msg.type === 'error') {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          const err = new Error(msg.message || 'Worker model load error');
          err.stage = msg.stage || 'loading model';
          err.stack = msg.detail || err.stack;
          reject(err);
        } else if (msg.type === 'result') {
          const cb = pendingInferResolvers.get(msg.requestId);
          if (cb) {
            pendingInferResolvers.delete(msg.requestId);
            cb(null, { text: msg.text, elapsedMs: msg.elapsedMs });
          }
        } else if (msg.type === 'infer-error') {
          const cb = pendingInferResolvers.get(msg.requestId);
          if (cb) {
            pendingInferResolvers.delete(msg.requestId);
            cb(new Error(msg.message || 'Inference failed'));
          }
        }
      };

      w.postMessage({ type: 'init', sessionId: currentSession, useWebGPU });
    });
  }

  function startAudioMonitoring(stream, currentSession) {
    const AudioCtx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AudioCtx || !stream) return;

    audioCtx = new AudioCtx();
    const source = audioCtx.createMediaStreamSource(stream);
    analyserNode = audioCtx.createAnalyser();
    analyserNode.fftSize = 256;
    source.connect(analyserNode);

    if (mode === 'offline' && audioCtx.createScriptProcessor) {
      processorNode = audioCtx.createScriptProcessor(4096, 1, 1);
      silentGainNode = audioCtx.createGain();
      silentGainNode.gain.value = 0;
      processorNode.onaudioprocess = (e) => {
        if (!active || sessionId !== currentSession || mode !== 'offline') return;
        const input = e.inputBuffer.getChannelData(0);
        audioChunks.push(new Float32Array(input));
        if (audioChunks.length > MAX_QUEUED_CHUNKS) {
          audioChunks.shift();
          overflowDropped += 1;
          if (!audioSkippedActive) {
            audioSkippedActive = true;
            onAudioSkipped?.(true, overflowDropped);
          }
        }
      };
      source.connect(processorNode);
      processorNode.connect(silentGainNode);
      silentGainNode.connect(audioCtx.destination);
    }

    const floatBuf = new Float32Array(analyserNode.fftSize);
    lastSpeechAt = Date.now();
    lowOrNoisySince = null;
    silenceNotified = false;
    noiseNotified = false;

    levelTimer = setInterval(() => {
      if (!active || sessionId !== currentSession || !analyserNode) return;

      let rms = 0;
      let peak = 0;
      if (analyserNode.getFloatTimeDomainData) {
        analyserNode.getFloatTimeDomainData(floatBuf);
        const m = measureSignal(floatBuf);
        rms = m.rms;
        peak = m.peak;
      } else {
        const byteArr = new Uint8Array(analyserNode.frequencyBinCount);
        analyserNode.getByteTimeDomainData(byteArr);
        let sum = 0;
        for (let i = 0; i < byteArr.length; i++) {
          const v = (byteArr[i] - 128) / 128;
          if (Math.abs(v) > peak) peak = Math.abs(v);
          sum += v * v;
        }
        rms = Math.sqrt(sum / byteArr.length);
      }

      if (peak > chunkPeakLevel) chunkPeakLevel = peak;

      if (rms < noiseFloorRms * 1.8) {
        noiseFloorRms = noiseFloorRms * 0.9 + rms * 0.1;
      }

      const threshold = computeAdaptiveThreshold(noiseFloorRms);
      const barLevel = Math.min(1, rms * 18);
      onLevel?.(barLevel);
      emitDebug({ micPeak: Number(peak.toFixed(4)) });

      const now = Date.now();
      if (rms >= threshold) {
        lastSpeechAt = now;
        if (silenceNotified) {
          silenceNotified = false;
          onSilence?.(false);
        }
      }

      if (rms < 0.002 || peak > 0.95) {
        if (!lowOrNoisySince) lowOrNoisySince = now;
        if (!noiseNotified && now - lowOrNoisySince >= NOISE_DURATION_MS) {
          noiseNotified = true;
          onNoiseWarning?.(true);
        }
      } else {
        lowOrNoisySince = null;
        if (noiseNotified) {
          noiseNotified = false;
          onNoiseWarning?.(false);
        }
      }

      if (!silenceNotified && now - lastSpeechAt >= SILENCE_DURATION_MS) {
        silenceNotified = true;
        onSilence?.(true);
      }
    }, 150);
  }

  function startFallbackRecognition(currentSession) {
    if (!active || sessionId !== currentSession) return;
    if (recognition) return;

    const SR = getSRCtor();
    if (!SR) {
      active = false;
      cleanupResources();
      onError?.({
        code: 'unsupported',
        message: 'Browser SpeechRecognition is not supported in this browser.'
      });
      return;
    }

    mode = 'fallback';
    onModeChange?.('fallback');
    onStatusChange?.('listening');
    emitDebug();

    if (chunkTimer) {
      clearInterval(chunkTimer);
      chunkTimer = null;
    }
    audioChunks = [];

    recognition = new SR();
    recognition.lang = 'hi-IN';
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event) => {
      if (!active || sessionId !== currentSession) return;
      lastSpeechAt = Date.now();
      if (silenceNotified) {
        silenceNotified = false;
        onSilence?.(false);
      }

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = res[0]?.transcript?.trim();
        if (!transcript) continue;
        lastRawOutput = transcript;
        emitDebug();

        const conf =
          typeof res[0]?.confidence === 'number' && res[0].confidence > 0
            ? res[0].confidence
            : null;

        const alternatives = [];
        for (let a = 1; a < Math.min(res.length, 3); a++) {
          if (res[a]?.transcript) alternatives.push(res[a].transcript.trim());
        }

        const words =
          conf !== null
            ? transcript.split(/\s+/).map((w, idx) => ({
                id: idx,
                text: w,
                confidence: conf,
                alternatives
              }))
            : null;

        onResult?.({
          text: transcript,
          words,
          isFinal: res.isFinal,
          mode: 'fallback',
          belowSpeechThreshold: false
        });
      }
    };

    recognition.onerror = (event) => {
      if (!active || sessionId !== currentSession) return;
      if (event.error === 'no-speech') {
        onSilence?.(true);
        return;
      }
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        active = false;
        cleanupResources();
        onError?.({ code: 'mic-denied', message: 'Microphone permission denied' });
        return;
      }
      onError?.({
        code: 'speech-error',
        message: `SpeechRecognition error: ${event.error || 'unknown'}`
      });
    };

    recognition.onend = () => {
      if (active && sessionId === currentSession && mode === 'fallback') {
        try {
          recognition.start();
        } catch {
          // Ignore restart race
        }
      }
    };

    try {
      recognition.start();
    } catch (err) {
      onError?.({
        code: 'speech-error',
        message: err?.message || 'Could not start SpeechRecognition'
      });
    }
  }

  async function processAudioBuffer(mergedNative, sampleRate, whisperPipe, currentSession) {
    chunksCaptured += 1;
    const new16k = resampleTo16k(mergedNative, sampleRate);
    const { rms, peak } = measureSignal(new16k);
    const threshold = computeAdaptiveThreshold(noiseFloorRms);

    if (rms < threshold && peak < threshold * 2) {
      chunksDropped += 1;
      tailOverlap16k = new16k.slice(Math.max(0, new16k.length - OVERLAP_SAMPLES_16K));
      emitDebug();
      return;
    }

    const combined16k = new Float32Array(tailOverlap16k.length + new16k.length);
    combined16k.set(tailOverlap16k, 0);
    combined16k.set(new16k, tailOverlap16k.length);
    tailOverlap16k = new16k.slice(Math.max(0, new16k.length - OVERLAP_SAMPLES_16K));

    chunksSent += 1;
    emitDebug();

    isProcessingChunk = true;
    const t0 = performance.now();

    try {
      const output = await whisperPipe(combined16k, {
        language: 'hi',
        task: 'transcribe'
      });
      const elapsed = typeof output?.elapsedMs === 'number' ? output.elapsedMs : performance.now() - t0;
      lastInferenceMs = elapsed;

      if (!active || sessionId !== currentSession) return;

      const rawText = (output?.text || '').trim();
      lastRawOutput = rawText;
      emitDebug();

      if (elapsed > LATENCY_LIMIT_MS) {
        consecutiveSlowSentences += 1;
      } else {
        consecutiveSlowSentences = 0;
        if (audioSkippedActive) {
          audioSkippedActive = false;
          onAudioSkipped?.(false, overflowDropped);
        }
      }

      if (rawText) {
        lastSpeechAt = Date.now();
        if (silenceNotified) {
          silenceNotified = false;
          onSilence?.(false);
        }
        onResult?.({
          text: rawText,
          words: null,
          isFinal: true,
          mode: 'offline',
          belowSpeechThreshold: false
        });
      }

      if (consecutiveSlowSentences >= CONSECUTIVE_SLOW_LIMIT) {
        isProcessingChunk = false;
        startFallbackRecognition(currentSession);
        return;
      }
    } catch (err) {
      if (active && sessionId === currentSession) {
        isProcessingChunk = false;
        onError?.({
          code: 'speech-error',
          message: err?.message || 'Whisper inference failed'
        });
        return;
      }
    } finally {
      isProcessingChunk = false;
    }
  }

  async function startWhisperLoop(whisperPipe, currentSession) {
    if (!active || sessionId !== currentSession) return;
    mode = 'offline';
    consecutiveSlowSentences = 0;
    onModeChange?.('offline');
    onStatusChange?.('listening');
    emitDebug();

    chunkTimer = setInterval(async () => {
      if (!active || sessionId !== currentSession || mode !== 'offline') return;
      if (isProcessingChunk || audioChunks.length === 0) return;

      const chunksToProcess = audioChunks;
      audioChunks = [];
      chunkPeakLevel = 0;

      const totalLength = chunksToProcess.reduce((acc, c) => acc + c.length, 0);
      if (totalLength < 4000) return;

      const merged = new Float32Array(totalLength);
      let offset = 0;
      for (const c of chunksToProcess) {
        merged.set(c, offset);
        offset += c.length;
      }

      const sampleRate = audioCtx?.sampleRate || 48000;
      await processAudioBuffer(merged, sampleRate, whisperPipe, currentSession);
    }, CHUNK_INTERVAL_MS);
  }

  async function start() {
    if (active || isStarting) return;
    isStarting = true;

    cleanupResources();
    sessionId += 1;
    const currentSession = sessionId;
    active = true;
    chunksCaptured = 0;
    chunksSent = 0;
    chunksDropped = 0;
    overflowDropped = 0;
    audioSkippedActive = false;
    lastRawOutput = '';
    lastInferenceMs = 0;
    onStatusChange?.('starting');

    const getUserMedia =
      deps.getUserMedia ||
      (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices));

    if (!getUserMedia) {
      active = false;
      isStarting = false;
      onError?.({ code: 'mic-denied', message: 'Microphone API not supported in this browser' });
      return;
    }

    try {
      mediaStream = await getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
    } catch (err) {
      if (sessionId !== currentSession) {
        isStarting = false;
        return;
      }
      active = false;
      isStarting = false;
      const isDenied = err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError';
      onError?.({
        code: isDenied ? 'mic-denied' : 'speech-error',
        message: isDenied
          ? 'Microphone permission denied'
          : err?.message || 'Could not access microphone'
      });
      return;
    }

    if (!active || sessionId !== currentSession) {
      cleanupResources();
      isStarting = false;
      return;
    }

    onStatusChange?.('loading-model');
    try {
      const { pipe, backend, loadTimeMs = 0 } = shouldUseWorker(deps)
        ? await loadViaWorker(currentSession)
        : await loadPipelineMainThread((prog) => {
            if (active && sessionId === currentSession) {
              onLoadProgress?.(prog);
            }
          });

      if (!active || sessionId !== currentSession) {
        isStarting = false;
        return;
      }
      activeBackend = backend;
      modelLoadMs = loadTimeMs;
      mode = 'offline';
      isStarting = false;
      startAudioMonitoring(mediaStream, currentSession);
      startWhisperLoop(pipe, currentSession);
    } catch (err) {
      if (!active || sessionId !== currentSession) {
        isStarting = false;
        return;
      }
      isStarting = false;
      const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
      onStatusChange?.('model-error');
      onError?.({
        code: isOnline ? 'model-load-failed' : 'offline-not-ready',
        stage: err?.stage || 'loading model',
        message: err?.message || 'Unknown model load error',
        detail: err?.stack || err?.message || ''
      });
    }
  }

  function useFallback() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      onError?.({
        code: 'offline-not-ready',
        stage: 'fallback',
        message: 'Internet is required for browser SpeechRecognition fallback.'
      });
      return;
    }
    if (!active) {
      active = true;
      sessionId += 1;
    }
    const currentSession = sessionId;
    mode = 'fallback';
    if (mediaStream && !audioCtx) {
      startAudioMonitoring(mediaStream, currentSession);
    }
    startFallbackRecognition(currentSession);
  }

  function stop() {
    active = false;
    isStarting = false;
    sessionId += 1;
    cleanupResources();
    onStatusChange?.('stopped');
  }

  function retry() {
    cachedWhisperPipe = null;
    active = false;
    isStarting = false;
    return start();
  }

  return {
    start,
    useFallback,
    stop,
    retry,
    getMode: () => mode,
    _processAudioBufferForTest: processAudioBuffer
  };
}
