import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

// Fastest log secret redactor: mask API keys, emails and card numbers
// in the brief's exact order, leaving every other byte untouched.
// The patterns name only ASCII characters and the input is valid
// UTF-8, so the log is handled as bytes (latin1: one byte is one
// character, multi-byte sequences pass through unchanged) and no
// UTF-8 decode/encode work is paid for.
//
// Where the time goes, measured on the practice log: a regular
// expression pass rescans every character, so keys and emails are
// found by jumping between their rare marker bytes instead —
// '_' for keys (only sk_/pk_/mfk_ can start one), '@' for emails —
// expanding only around each candidate and collecting match
// intervals. The masked text is then built with one exact-size
// buffer copy per pass. Cards keep a regular expression (digit
// runs are too common to jump between), with the digit groups
// unrolled, which the engine runs faster than the {4} form, and
// its matches are spliced into the output buffer directly.

const CARD = /\b[0-9][0-9][0-9][0-9][- ]?[0-9][0-9][0-9][0-9][- ]?[0-9][0-9][0-9][0-9][- ]?[0-9][0-9][0-9][0-9]\b/g;
const KEY_RUN = /[\w-]*/y;
const KEY_LABEL = Buffer.from('[KEY]');
const EMAIL_LABEL = Buffer.from('[EMAIL]');
const CARD_LABEL = Buffer.from('[CARD]');

// Character classes for the email scanner, reproducing
// /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g exactly: the
// local part is the maximal run of its characters before the '@'
// (never reaching back into an earlier match), the domain is the
// maximal run of its characters after it, and the match ends at
// the rightmost dot in that run followed by at least two letters,
// taking every letter — the same match the greedy pattern with
// backtracking finds, leftmost first.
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

// Intervals of /(?:sk|pk|mfk)_[\w-]{12,}/g matches, found by
// jumping from '_' to '_': a match can only start two or three
// characters before an underscore, and after a match the search
// resumes right after it, exactly as the g-flag pattern does.
function keyIntervals(s: string): number[] {
  const iv: number[] = [];
  let i = s.indexOf('_');
  let resume = 0;
  while (i >= 0) {
    if (i >= resume && i >= 2) {
      let start = -1;
      const a = s.charCodeAt(i - 2);
      const b = s.charCodeAt(i - 1);
      if (b === 107 && (a === 115 || a === 112)) start = i - 2;
      else if (i >= 3 && s.charCodeAt(i - 3) === 109 && a === 102 && b === 107) start = i - 3;
      if (start >= 0) {
        KEY_RUN.lastIndex = i + 1;
        const run = KEY_RUN.exec(s);
        const len = run === null ? 0 : run[0].length;
        if (len >= 12) {
          iv.push(start, i + 1 + len);
          resume = i + 1 + len;
        }
      }
    }
    i = s.indexOf('_', i + 1);
  }
  return iv;
}

function emailIntervals(buf: Buffer): number[] {
  const iv: number[] = [];
  const n = buf.length;
  let at = buf.indexOf(64);
  let resume = 0;
  while (at >= 0) {
    let left = at;
    while (left > resume && LOCAL[buf[left - 1]]) left--;
    let end = -1;
    if (left < at) {
      let right = at + 1;
      while (right < n && DOMAIN[buf[right]]) right++;
      for (let dot = right - 1; dot >= at + 2; dot--) {
        if (buf[dot] !== 46) continue;
        let e = dot + 1;
        while (e < right && ALPHA[buf[e]]) e++;
        if (e - dot >= 3) {
          end = e;
          break;
        }
      }
    }
    if (end > 0) {
      iv.push(left, end);
      resume = end;
      at = buf.indexOf(64, end);
    } else {
      at = buf.indexOf(64, at + 1);
    }
  }
  return iv;
}

// Splice label over every interval in one exact-size copy.
function splice(buf: Buffer, iv: number[], label: Buffer): Buffer {
  if (iv.length === 0) return buf;
  let removed = 0;
  for (let i = 0; i < iv.length; i += 2) removed += iv[i + 1] - iv[i];
  const out = Buffer.allocUnsafe(buf.length - removed + (iv.length >> 1) * label.length);
  let last = 0;
  let o = 0;
  for (let i = 0; i < iv.length; i += 2) {
    o += buf.copy(out, o, last, iv[i]);
    o += label.copy(out, o);
    last = iv[i + 1];
  }
  buf.copy(out, o, last);
  return out;
}

function redact(buf: Buffer): Buffer {
  let masked = splice(buf, keyIntervals(buf.toString('latin1')), KEY_LABEL);
  masked = splice(masked, emailIntervals(masked), EMAIL_LABEL);
  const text = masked.toString('latin1');
  const parts: Buffer[] = [];
  let last = 0;
  for (const m of text.matchAll(CARD)) {
    parts.push(masked.subarray(last, m.index), CARD_LABEL);
    last = m.index + m[0].length;
  }
  if (parts.length === 0) return masked;
  parts.push(masked.subarray(last));
  return Buffer.concat(parts);
}

let name: string | undefined;
try {
  name = readdirSync('/input').find((f) => f.endsWith('.in'));
} catch {
  name = undefined;
}

if (name !== undefined) {
  writeFileSync('/output/' + name.slice(0, -3) + '.out', redact(readFileSync('/input/' + name)));
} else {
  process.stdout.write(redact(readFileSync(0)));
}
