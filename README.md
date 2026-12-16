# Fastest Log Secret Redactor

[![make.fun competition](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f.svg)](https://make.fun/c/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)
[![rank](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/Tienne0809/log-secret-redactor-entry/rank.svg)](https://make.fun/c/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)
[![reward](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/Tienne0809/log-secret-redactor-entry/reward.svg)](https://make.fun/c/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)

Masks API keys, email addresses and 16-digit card numbers in a log,
in that exact order, leaving every other byte untouched — built for
the [make.fun Fastest Log Secret Redactor](https://make.fun/c/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)
bounty, where the lowest total CPU time wins. Node.js standard
library only, nothing to install:

```sh
node main.ts < sample.txt
```

Grading reads the one file in `/input` and writes the sanitized
text to the matching file in `/output`; the sample form above pipes
standard input to standard output instead.

## How it is fast

- **Bytes, not decoded text.** The patterns name only ASCII
  characters and the input is valid UTF-8, so the log is handled
  as latin1: each byte is one character, multi-byte sequences pass
  through byte for byte, and no UTF-8 decode/encode is paid for.
- **Emails without a full rescan.** The email pattern as a regular
  expression rescans every word character in the log. Instead the
  scanner jumps from `@` to `@` with `indexOf` and expands only
  around each one, reproducing the pattern's greedy leftmost match
  exactly: maximal local run, maximal domain run, rightmost dot
  followed by at least two letters.
- **Keys and cards stay regular expressions**, which the engine
  runs faster than a hand-written byte loop, and the key pass is
  skipped entirely when the log holds no underscore.

The result is the input with each match replaced and every other
byte as it was — line ends, spacing and non-ASCII text included.

## Layout

- `main.ts` — the whole redactor.
- `.makefun/owner.json` — entry ownership marker.

## License

MIT — see [LICENSE](LICENSE).
