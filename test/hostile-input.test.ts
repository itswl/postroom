import { describe, expect, it } from 'vitest';
import './setup.js';
import {
  credentialEvidence, extractVerificationCode, extractVerificationCodeCandidates, htmlToText, privateKeyRanges, structureOf,
} from '../src/imap/message.js';
import { countIdentifiers, redactForLlm } from '../src/services/redact.js';

/** How long a piece of work took. The bounds below are generous for a slow CI runner and far under what a quadratic reader took. */
const took = (work: () => unknown): number => {
  const started = Date.now();
  work();
  return Date.now() - started;
};

describe('markup and text a sender controls, read in linear time', () => {
  it('reads markup that opens thousands of tags and closes none without stalling', () => {
    // Measured before: 16,000 `<div` took structureOf 5.6 s; 40,000 `<script>` took htmlToText 11 s; anchors, block
    // tags and leaves alike. A mail may carry five megabytes of them, and they ran on the one thread everything shares.
    const hostile = [
      '<div'.repeat(16000), '<script>'.repeat(40000), '<a href=x>'.repeat(16000), '<p class=a '.repeat(16000),
      '<a href="https://x.example/">' + '<b>482913</b>'.repeat(4000),
    ];
    for (const html of hostile) {
      expect(took(() => htmlToText(html))).toBeLessThan(2000);
      expect(took(() => structureOf(html))).toBeLessThan(2000);
    }
  });

  it('still reads what markup says: tags, blocks, scripts, buttons and a code set apart', () => {
    expect(htmlToText('<p>Hello</p><script>evil()</script><style>p{color:red}</style><div>World</div>')).toBe('Hello\n\nWorld');
    expect(htmlToText('1 <> 2 and 3 < 4')).toBe('1 <> 2 and 3 < 4');
    expect(structureOf('<div style="font-size:32px">482913</div>')).toEqual({ emphasizedCode: '482913' });
    expect(structureOf('<a href="https://login.example/m/abc" class="button">Sign in</a>').primaryButton)
      .toBe('https://login.example/m/abc');
    // A code inside a link is copied, not followed: not set apart as a code.
    expect(structureOf('<a href="https://x.example"><b>482913</b></a>')).toEqual({});
    // An anchor left open is no anchor: without its closing tag, the bold code inside counts as it stands.
    expect(structureOf('<a href="https://x.example"><div><b>482913</b></div>')).toEqual({ emphasizedCode: '482913' });
  });

  it('scores a body of many numbers, and one of many open brackets, without stalling', () => {
    // Before: 20 KB of '1234 ' took over two seconds to score (one line, cut out once per candidate in it); 640 KB
    // of '[https://' took over two minutes on the gate every mail passes.
    expect(took(() => extractVerificationCode('Your verification code', '1234 '.repeat(5000)))).toBeLessThan(2000);
    expect(took(() => extractVerificationCodeCandidates('code', '[https://'.repeat(80000)))).toBeLessThan(2000);
    // And what it says is unchanged: a code announced in a sentence, found in a body full of other numbers.
    expect(extractVerificationCode('Your verification code', `Your verification code is 482913.\n${'1 '.repeat(5000)}`))
      .toBe('482913');
  });

  it('reads private keys left open, or many of them, without stalling, and redacts every whole block', () => {
    const begin = '-----BEGIN PRIVATE KEY-----';
    const end = '-----END PRIVATE KEY-----';
    // Before: 124 KB of BEGIN markers with no END took 0.33 s, and five megabytes some fourteen minutes, three times a mail.
    expect(took(() => credentialEvidence('', begin.repeat(4000)))).toBeLessThan(2000);
    expect(credentialEvidence('', `${begin}\nMIIE...\n${end}`)).toEqual([{ rule: 'privateKey' }]);
    expect(credentialEvidence('', `${begin}no end`)).toEqual([]);
    expect(privateKeyRanges(begin.repeat(50))).toEqual([]);
    const two = `${begin}a${end} and ${begin}b${end}`;
    expect(privateKeyRanges(two)).toEqual([[0, begin.length + 1 + end.length], [begin.length + 1 + end.length + 5, two.length]]);
    expect(redactForLlm(two)).toBe('[KEY] and [KEY]');
    expect(countIdentifiers(two)['KEY']).toBe(2);
  });
});
