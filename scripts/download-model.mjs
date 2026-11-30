/**
 * Downloads quantized Xenova/whisper-tiny model files into public/models/Xenova/whisper-tiny/
 * so Transformers.js can run completely locally with env.allowRemoteModels = false.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MODEL_ID = 'Xenova/whisper-tiny';
const TARGET_DIR = path.join(ROOT, 'public', 'models', MODEL_ID);
const BASE_URL = `https://huggingface.co/${MODEL_ID}/resolve/main`;

const FILES = [
  'config.json',
  'generation_config.json',
  'preprocessor_config.json',
  'tokenizer.json',
  'tokenizer_config.json',
  'vocab.json',
  'merges.txt',
  'normalizer.json',
  'special_tokens_map.json',
  'added_tokens.json',
  'quantize_config.json',
  'onnx/encoder_model_quantized.onnx',
  'onnx/decoder_model_merged_quantized.onnx'
];

async function downloadFile(relPath) {
  const dest = path.join(TARGET_DIR, relPath);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) {
    console.log(`[skip] ${relPath} (already exists)`);
    return;
  }

  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const url = `${BASE_URL}/${relPath}`;
  console.log(`[fetch] ${url}`);

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to download ${relPath}: HTTP ${res.status}`);
  }

  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(dest, buf);
  console.log(`[done] ${relPath} (${(buf.length / 1024 / 1024).toFixed(2)} MB)`);
}

async function main() {
  console.log(`Downloading ${MODEL_ID} into ${TARGET_DIR}...`);
  for (const file of FILES) {
    await downloadFile(file);
  }
  console.log('All Whisper-tiny local model files are ready.');
}

main().catch((err) => {
  console.error('Model download error:', err.message);
  process.exit(1);
});
