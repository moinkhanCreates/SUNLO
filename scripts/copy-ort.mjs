/**
 * Copies onnxruntime-web .wasm and .mjs runtime files from
 * node_modules/@huggingface/transformers/dist/ into public/ort/
 * so Transformers.js loads them locally with zero CDN requests.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT, 'node_modules', '@huggingface', 'transformers', 'dist');
const DEST_DIR = path.join(ROOT, 'public', 'ort');

const RUNTIME_FILES = [
  'ort-wasm-simd-threaded.jsep.mjs',
  'ort-wasm-simd-threaded.jsep.wasm'
];

fs.mkdirSync(DEST_DIR, { recursive: true });

for (const file of RUNTIME_FILES) {
  const src = path.join(SRC_DIR, file);
  const dest = path.join(DEST_DIR, file);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing ONNX runtime file: ${src}`);
  }
  fs.copyFileSync(src, dest);
  const mb = (fs.statSync(dest).size / 1024 / 1024).toFixed(2);
  console.log(`[ort] copied ${file} (${mb} MB) -> public/ort/`);
}
