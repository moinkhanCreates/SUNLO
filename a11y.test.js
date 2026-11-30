import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg, bg) {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('Phase H & J: Offline External-URL Audit + Static Accessibility Checks', () => {
  it('contains zero external http/https URLs in runtime source, index.html, and CSS', () => {
    const filesToAudit = [
      'index.html',
      'index.css',
      'main.jsx',
      'App.jsx',
      'speech.js',
      'numbers.js',
      'words.js',
      'demo.js',
      'voiceCommands.js'
    ];
    for (const file of filesToAudit) {
      const content = fs.readFileSync(path.join(ROOT, file), 'utf8');
      const matches = content.match(/https?:\/\/[^\s"'`>]+/g) || [];
      expect(matches, `External URL found in ${file}: ${matches.join(', ')}`).toEqual([]);
    }
  });

  it('meets WCAG AA (>= 4.5:1) contrast for every palette text/background pair', () => {
    const pairs = [
      ['Primary text on bg', '#202522', '#F7F7F4'],
      ['Primary text on surface', '#202522', '#FFFFFF'],
      ['Secondary text on bg', '#626B65', '#F7F7F4'],
      ['White on primary button', '#FFFFFF', '#315C4B'],
      ['Primary text on unconfirmed chip (#FFB300)', '#202522', '#FFB300'],
      ['White on confirmed chip (#2E7D32)', '#FFFFFF', '#2E7D32'],
      ['White on error/alert (#C62828)', '#FFFFFF', '#C62828'],
      ['Error text on surface', '#C62828', '#FFFFFF'],
      ['Canvas unconfirmed label on surface', '#8A5000', '#FFFFFF']
    ];

    for (const [label, fg, bg] of pairs) {
      const ratio = contrastRatio(fg, bg);
      expect(ratio, `${label} contrast ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('enforces README typography minimums (20px body, 28px captions, 48px repeat) and 56px+ targets', () => {
    const css = fs.readFileSync(path.join(ROOT, 'index.css'), 'utf8');
    const app = fs.readFileSync(path.join(ROOT, 'App.jsx'), 'utf8');

    expect(css).toContain('font-size: 20px');
    expect(css).toContain(':focus-visible');
    expect(app).toContain('text-[28px]');
    expect(app).toContain('text-[48px]');
    expect(app).toContain('min-h-[56px]');
    expect(app).toContain("aria-label={key === '⌫' ? 'Backspace'");
  });
});
