/**
 * Web Worker for off-main-thread Whisper-tiny loading & inference.
 * Loads model files strictly from /models/ and ORT runtime from /ort/.
 * Never logs transcript text or audio data.
 */

import { pipeline, env } from '@huggingface/transformers';

const WHISPER_MODEL = 'Xenova/whisper-tiny';
const EXPECTED_MODEL_MB = 43;
const WARMUP_TIMEOUT_MS = 15000;

let whisperPipe = null;
let activeBackend = 'wasm';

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

async function initModel(sessionId, useWebGPU) {
  if (whisperPipe) {
    self.postMessage({ type: 'ready', sessionId, backend: activeBackend, loadTimeMs: 0 });
    return;
  }

  configureLocalTransformers();
  const fileBytes = new Map();
  let currentStage = '(a) fetching model files';
  const tStart = performance.now();

  try {
    const ortCheck = await fetch('/ort/ort-wasm-simd-threaded.jsep.wasm', { method: 'HEAD' });
    if (!ortCheck.ok) {
      currentStage = '(b) loading ONNX runtime .wasm';
      throw new Error(`ORT wasm HTTP ${ortCheck.status} at /ort/ort-wasm-simd-threaded.jsep.wasm`);
    }

    currentStage = '(c) creating the session';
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
            self.postMessage({
              type: 'progress',
              sessionId,
              loadedMB,
              totalMB: EXPECTED_MODEL_MB,
              stage: currentStage
            });
          }
        }
      });

    if (useWebGPU) {
      try {
        whisperPipe = await createWithDevice('webgpu');
        activeBackend = 'webgpu';
      } catch {
        whisperPipe = await createWithDevice('wasm');
        activeBackend = 'wasm';
      }
    } else {
      whisperPipe = await createWithDevice('wasm');
      activeBackend = 'wasm';
    }

    const loadTimeMs = Math.round(performance.now() - tStart);
    self.postMessage({ type: 'ready', sessionId, backend: activeBackend, loadTimeMs });

    // Non-blocking 15s warm-up
    Promise.race([
      whisperPipe(new Float32Array(8000), { language: 'hi', task: 'transcribe' }),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Warm-up exceeded 15s')), WARMUP_TIMEOUT_MS)
      )
    ]).catch(() => {});
  } catch (err) {
    self.postMessage({
      type: 'error',
      sessionId,
      stage: currentStage,
      message: err?.message || 'Unknown worker load error',
      detail: err?.stack || err?.message || ''
    });
  }
}

async function runInference(sessionId, requestId, audio) {
  if (!whisperPipe) {
    self.postMessage({
      type: 'infer-error',
      sessionId,
      requestId,
      message: 'Whisper model not initialized'
    });
    return;
  }

  const t0 = performance.now();
  try {
    const output = await whisperPipe(audio, {
      language: 'hi',
      task: 'transcribe'
    });
    const elapsedMs = Math.round(performance.now() - t0);
    self.postMessage({
      type: 'result',
      sessionId,
      requestId,
      text: (output?.text || '').trim(),
      elapsedMs
    });
  } catch (err) {
    self.postMessage({
      type: 'infer-error',
      sessionId,
      requestId,
      message: err?.message || 'Whisper inference failed'
    });
  }
}

self.onmessage = (event) => {
  const msg = event.data || {};
  if (msg.type === 'init') {
    initModel(msg.sessionId, Boolean(msg.useWebGPU));
  } else if (msg.type === 'transcribe') {
    runInference(msg.sessionId, msg.requestId, msg.audio);
  }
};
