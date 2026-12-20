#!/usr/bin/env node
/* ==========================================================================
   MUWAZIB 0.25.1 — Offline Bangla Text Scanner (Report-Only)
   Never modifies data/*.json. Scans strings after NFC normalisation for:
     - U+25CC dotted circle
     - orphan dependent vowel sign (no preceding Bangla consonant)
     - doubled dependent vowel signs (two in a row)
     - stray hasanta (not between two consonants; keeps valid "অ্যা" and
       explicit Bangla ZWNJ/ZWJ halant followed by a consonant, e.g. যিক্‌র)
   ========================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(new URL('../', import.meta.url).pathname);
const DEP_SIGNS = '\u09BE\u09BF\u09C0\u09C1\u09C2\u09C3\u09C7\u09C8\u09CB\u09CC';
const CONS_RX = /[\u0995-\u09B9\u09DC-\u09DF\u09CE]/;
const HASANTA = '\u09CD';
const NUKTA = '\u09BC';
const ZWNJ = '\u200C';
const ZWJ = '\u200D';

const DEP_TO_IND = {
  '\u09BE': 'আ',
  '\u09BF': 'ই',
  '\u09C0': 'ঈ',
  '\u09C1': 'উ',
  '\u09C2': 'ঊ',
  '\u09C3': 'ঋ',
  '\u09C7': 'এ',
  '\u09CB': 'ও',
  '\u09CC': 'ঔ',
};

function isConsBefore(str, idx) {
  if (idx <= 0) return false;
  const prev = str[idx - 1];
  if (CONS_RX.test(prev)) return true;
  if (prev === NUKTA && idx >= 2 && CONS_RX.test(str[idx - 2])) return true;
  // Standard Unicode Bangla ra-ya-phala: র + ZWJ + ্ + য (e.g. র‍্যান্ডম)
  if (prev === ZWJ && idx >= 2 && str[idx - 2] === '\u09B0') return true;
  return false;
}

function isConsAfter(str, idx) {
  let j = idx + 1;
  if (j < str.length && (str[j] === ZWNJ || str[j] === ZWJ)) j++;
  return j < str.length && CONS_RX.test(str[j]);
}

function makeSuggestedFix(text, issues) {
  // Minimal heuristic suggestion ONLY — owner reviews all religious text by hand
  const s = String(text).normalize('NFC').replaceAll('\u25CC', '');
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === HASANTA) {
      const prev = out[out.length - 1] || '';
      const next = s[i + 1] || '';
      const isOya = prev === 'অ' && next === 'য';
      const isZwConj = (next === ZWNJ || next === ZWJ) && isConsBefore(out + ch, out.length + 1) && isConsAfter(s, i);
      const isBetween = isConsBefore(out, out.length) && isConsAfter(s, i);
      if (isOya || isZwConj || isBetween) out += ch;
      continue;
    }
    if (DEP_SIGNS.includes(ch)) {
      const last = out[out.length - 1] || '';
      if (DEP_SIGNS.includes(last)) {
        // Common typo: e.g. অধিাবস -> অধিবাস / রসূালু -> রাসূলু (drop extra sign as minimal fix)
        continue;
      }
      if (isConsBefore(out, out.length)) {
        out += ch;
      } else {
        out += DEP_TO_IND[ch] || '';
      }
      continue;
    }
    out += ch;
  }
  return out === s ? '(review manually)' : out;
}

export function scanBanglaString(raw) {
  const s = String(raw ?? '').normalize('NFC');
  const issues = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '\u25CC') {
      issues.push({ kind: 'dotted_circle', index: i, fragment: s.slice(Math.max(0, i - 3), i + 4) });
      continue;
    }
    if (DEP_SIGNS.includes(ch)) {
      const prevDep = i > 0 && DEP_SIGNS.includes(s[i - 1]);
      if (prevDep) {
        issues.push({ kind: 'doubled_vowel', index: i - 1, fragment: s.slice(Math.max(0, i - 3), i + 4) });
      } else if (!isConsBefore(s, i)) {
        issues.push({ kind: 'orphan_vowel', index: i, fragment: s.slice(Math.max(0, i - 3), i + 4) });
      }
      continue;
    }
    if (ch === HASANTA) {
      const prev = s[i - 1] || '';
      const next = s[i + 1] || '';
      const isOya = prev === 'অ' && next === 'য';
      const isBetween = isConsBefore(s, i) && isConsAfter(s, i);
      if (!isOya && !isBetween) {
        issues.push({ kind: 'stray_hasanta', index: i, fragment: s.slice(Math.max(0, i - 3), i + 4) });
      }
    }
  }
  return issues;
}

export function scanJsonValue(val, jsonPath = '', file = '', out = []) {
  if (typeof val === 'string') {
    const issues = scanBanglaString(val);
    if (issues.length) {
      out.push({
        file,
        path: jsonPath,
        issues,
        text: val,
        suggestion: makeSuggestedFix(val, issues),
      });
    }
    return out;
  }
  if (Array.isArray(val)) {
    val.forEach((item, idx) => scanJsonValue(item, `${jsonPath}[${idx}]`, file, out));
    return out;
  }
  if (val && typeof val === 'object') {
    for (const [k, v] of Object.entries(val)) {
      scanJsonValue(v, jsonPath ? `${jsonPath}.${k}` : k, file, out);
    }
  }
  return out;
}

export function scanBanglaData(rootDir = ROOT) {
  const dataDir = path.join(rootDir, 'data');
  const findings = [];
  const summary = {};
  if (!fs.existsSync(dataDir)) return { findings, summary };

  const files = fs.readdirSync(dataDir).filter((f) => f.endsWith('.json')).sort();
  for (const name of files) {
    const full = path.join(dataDir, name);
    const data = JSON.parse(fs.readFileSync(full, 'utf8'));
    const rel = `data/${name}`;
    const fileFindings = scanJsonValue(data, '', rel, []);
    summary[rel] = {
      strings: fileFindings.length,
      hits: fileFindings.reduce((acc, f) => acc + f.issues.length, 0),
    };
    findings.push(...fileFindings);
  }
  return { findings, summary };
}

export function scanBanglaUiJs(rootDir = ROOT) {
  const findings = [];
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.name.endsWith('.js')) {
        const rel = path.relative(rootDir, full).replace(/\\/g, '/');
        const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
        lines.forEach((line, idx) => {
          if (!/[\u0980-\u09FF\u25CC]/.test(line)) return;
          // Skip comment/regex-character-class lines in code
          const trimmed = line.trim();
          if (trimmed.startsWith('//') || trimmed.startsWith('*')) return;
          const issues = scanBanglaString(line);
          if (issues.length) {
            findings.push({ file: rel, path: `line:${idx + 1}`, issues, text: trimmed });
          }
        });
      }
    }
  };
  walk(path.join(rootDir, 'js', 'i18n'));
  walk(path.join(rootDir, 'js', 'modules'));
  return findings;
}

function isMain() {
  if (!process.argv[1]) return false;
  return import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
}

if (isMain()) {
  const { findings, summary } = scanBanglaData();
  const uiFindings = scanBanglaUiJs();
  console.log('=== MUWAZIB Bangla Text Scan Summary ===');
  for (const [f, st] of Object.entries(summary)) {
    console.log(`${f}: ${st.strings} strings, ${st.hits} issue hits`);
  }
  console.log(`UI JS (js/i18n, js/modules): ${uiFindings.length} hits`);
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify({ summary, findings, uiFindings }, null, 2));
  } else {
    for (const item of findings.slice(0, 60)) {
      console.log(`- ${item.file} ${item.path} [${item.issues.map((i) => `${i.kind}:${i.fragment}`).join(', ')}]`);
    }
    if (findings.length > 60) console.log(`... and ${findings.length - 60} more (use --json for full output)`);
    for (const u of uiFindings) {
      console.log(`- UI ${u.file} ${u.path} [${u.issues.map((i) => `${i.kind}:${i.fragment}`).join(', ')}]`);
    }
  }
}
