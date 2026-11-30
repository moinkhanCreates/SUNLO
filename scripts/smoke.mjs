/**
 * SunLo Smoke Test (`npm run smoke`).
 * Verifies built artifacts, Docker/nginx config, local model/ORT files,
 * zero required env keys, and README run steps.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

let allPassed = true;

function check(label, condition, detail = '') {
  if (condition) {
    console.log(`PASS: ${label}${detail ? ` (${detail})` : ''}`);
  } else {
    allPassed = false;
    console.error(`FAIL: ${label}${detail ? ` (${detail})` : ''}`);
  }
}

// 1. dist/index.html
const distIndex = path.join(ROOT, 'dist', 'index.html');
check('dist/index.html exists', fs.existsSync(distIndex));

// 2. dist/ort/ and bundled worker
const ortWasm = path.join(ROOT, 'dist', 'ort', 'ort-wasm-simd-threaded.jsep.wasm');
const ortMjs = path.join(ROOT, 'dist', 'ort', 'ort-wasm-simd-threaded.jsep.mjs');
const assetsDir = path.join(ROOT, 'dist', 'assets');
const assetFiles = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir) : [];
const hasWorkerJs = assetFiles.some((f) => f.includes('whisperWorker') && f.endsWith('.js'));
check(
  'dist/ort/ contains .wasm/.mjs and dist/assets/ contains bundled whisperWorker .js',
  fs.existsSync(ortWasm) && fs.statSync(ortWasm).size > 1_000_000 && fs.existsSync(ortMjs) && hasWorkerJs
);

// 3. dist/models/Xenova/whisper-tiny/
const modelDir = path.join(ROOT, 'dist', 'models', 'Xenova', 'whisper-tiny');
const cfgPath = path.join(modelDir, 'config.json');
const encPath = path.join(modelDir, 'onnx', 'encoder_model_quantized.onnx');
const decPath = path.join(modelDir, 'onnx', 'decoder_model_merged_quantized.onnx');
const cfgOk = fs.existsSync(cfgPath) && fs.readFileSync(cfgPath, 'utf8').trim().startsWith('{');
const encOk = fs.existsSync(encPath) && fs.statSync(encPath).size > 1_000_000;
const decOk = fs.existsSync(decPath) && fs.statSync(decPath).size > 1_000_000;
check(
  'dist/models/Xenova/whisper-tiny/ contains valid config.json and both quantized onnx files',
  cfgOk && encOk && decOk
);

// 4. docker-compose.yml
const composePath = path.join(ROOT, 'docker-compose.yml');
const compose = fs.existsSync(composePath) ? fs.readFileSync(composePath, 'utf8') : '';
check('docker-compose.yml maps 3000:3000', compose.includes('3000:3000'));

// 5. nginx.conf
const nginxPath = path.join(ROOT, 'nginx.conf');
const nginx = fs.existsSync(nginxPath) ? fs.readFileSync(nginxPath, 'utf8') : '';
check(
  'nginx.conf listens on 3000, serves wasm/mjs, and falls back to /index.html',
  nginx.includes('listen 3000;') &&
    nginx.includes('application/wasm wasm;') &&
    nginx.includes('application/javascript mjs;') &&
    nginx.includes('/index.html')
);

// 6. Dockerfile
const dockerPath = path.join(ROOT, 'Dockerfile');
const dockerfile = fs.existsSync(dockerPath) ? fs.readFileSync(dockerPath, 'utf8') : '';
check(
  'Dockerfile builds React app and bundles/fetches model + ort',
  dockerfile.includes('npm run build') && dockerfile.includes('download-model.mjs')
);

// 7. .env.example & no required env vars in runtime source
const envExPath = path.join(ROOT, '.env.example');
const runtimeFiles = ['App.jsx', 'speech.js', 'numbers.js', 'words.js', 'demo.js', 'voiceCommands.js', 'main.jsx'];
const requiresEnv = runtimeFiles.some((f) => {
  const txt = fs.readFileSync(path.join(ROOT, f), 'utf8');
  return txt.includes('import.meta.env.VITE_') || txt.includes('process.env.');
});
check('.env.example exists and no source file requires env vars', fs.existsSync(envExPath) && !requiresEnv);

// 8. README run steps
const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
check(
  'README.md includes local and Docker run steps',
  readme.includes('npm run build') && readme.includes('docker compose up --build')
);

if (!allPassed) {
  process.exit(1);
}
