import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

// Fastest log secret redactor: mask API keys, emails and card numbers
// in the brief's exact order, leaving every other byte untouched.
// The patterns name only ASCII characters and the input is valid
// UTF-8, so the text is handled as latin1: each byte maps to one
// character, multi-byte sequences pass through unchanged, and no
// UTF-8 decode/encode work is paid for. A pass is skipped when its
// required marker byte is absent from the text.

const KEY = /(?:sk|pk|mfk)_[\w-]{12,}/g;
const CARD = /\b\d{4}[- ]?\d{4}[- ]?\d{4}[- ]?\d{4}\b/g;

// The email pattern as a regular expression rescans every word
// character in the log; this scanner instead jumps from '@' to '@'
// with indexOf and expands only around each one, reproducing the
// pattern /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g exactly:
// the local part is the maximal run of its characters before the
// '@' (never reaching back into an earlier match), the domain is
// the maximal run of its characters after it, and the match ends
// at the rightmost dot in that run followed by at least two
// letters, taking every letter — the same match the greedy
// pattern with backtracking finds, leftmost first.
const LOCAL = new Uint8Array(256);
const DOMAIN = new Uint8Array(256);
const ALPHA = new Uint8Array(256);
for (let c = 0; c < 256; c++) {
  const alpha = (c >= 97 && c <= 122) || (c >= 65 && c <= 90);
  const alnum = alpha || (c >= 48 && c <= 57);
  ALPHA[c] = alpha ? 1 : 0;
  LOCAL[c] = alnum || c === 46 || c === 95 || c === 37 || c === 43 || c === 45 ? 1 : 0;
  DOMAIN[c] = alnum || c === 46 || c === 45 ? 1 : 0;
}

function maskEmails(s: string): string {
  let at = s.indexOf('@');
  if (at < 0) return s;
  const n = s.length;
  let parts: string[] | null = null;
  let last = 0;
  let resume = 0;
  while (at >= 0) {
    let left = at;
    while (left > resume && LOCAL[s.charCodeAt(left - 1)]) left--;
    let end = -1;
    if (left < at) {
      let right = at + 1;
      while (right < n && DOMAIN[s.charCodeAt(right)]) right++;
      for (let dot = right - 1; dot >= at + 2; dot--) {
        if (s.charCodeAt(dot) !== 46) continue;
        let e = dot + 1;
        while (e < right && ALPHA[s.charCodeAt(e)]) e++;
        if (e - dot >= 3) {
          end = e;
          break;
        }
      }
    }
    if (end > 0) {
      if (parts === null) parts = [];
      parts.push(s.slice(last, left), '[EMAIL]');
      last = end;
      resume = end;
      at = s.indexOf('@', end);
    } else {
      at = s.indexOf('@', at + 1);
    }
  }
  if (parts === null) return s;
  parts.push(s.slice(last));
  return parts.join('');
}

function redact(s: string): string {
  if (s.includes('_')) s = s.replace(KEY, '[KEY]');
  s = maskEmails(s);
  return s.replace(CARD, '[CARD]');
}

let name: string | undefined;
try {
  name = readdirSync('/input').find((f) => f.endsWith('.in'));
} catch {
  name = undefined;
}

if (name !== undefined) {
  const text = readFileSync('/input/' + name, 'latin1');
  writeFileSync('/output/' + name.slice(0, -3) + '.out', redact(text), 'latin1');
} else {
  const text = readFileSync(0, 'latin1');
  process.stdout.write(Buffer.from(redact(text), 'latin1'));
}
