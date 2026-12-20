/* ==========================================================================
   ON — speech text segmentation
   --------------------------------------------------------------------------
   Speech engines drop very long utterances, so the reader and the studio read
   a story in sentence-sized pieces. Both used to split on every period, which
   turned dotted tokens like "T.V.K", "U.S.", "Dr." or "p.m." into their own
   utterances and made the voice pause in the middle of a sentence.

   This splitter:
     - keeps dotted initials, abbreviations and decimals inside one sentence;
     - recognises Indic sentence marks (।, ॥) as well as . ! ? …;
     - never ends a sentence before a lowercase continuation, which catches
       forms such as "T.V.K can ...";
     - still caps a very long sentence at a clause/word boundary for engine
       reliability.

   Exposed as window.ONSpeechText for app.js (classic script) and studio.js
   (ES module).
   ========================================================================== */

(function (global) {
  'use strict';

  const SENTENCE_ENDS = new Set(['.', '!', '?', '…', '।', '॥', '。', '！', '？']);
  const CLOSERS = new Set(['"', "'", '”', '’', ')', ']', '}', '»']);

  // Honorifics and written abbreviations whose full stop is not a sentence
  // end. Dotted forms (U.S, p.m, Ph.D, B.Tech) are also recognised by the
  // pattern in isAbbreviationWord(), so this list only needs the plain ones.
  const ABBREVIATIONS = new Set([
    'mr', 'mrs', 'ms', 'miss', 'dr', 'prof', 'sr', 'jr', 'st', 'smt', 'shri',
    'sri', 'kum', 'adv', 'er', 'capt', 'col', 'gen', 'lt', 'maj', 'sgt', 'hon',
    'rev', 'vs', 'etc', 'cf', 'approx', 'appt', 'dept', 'est', 'fig', 'govt',
    'inc', 'ltd', 'co', 'corp', 'pvt', 'univ', 'assn', 'bros', 'mt', 'ft', 'no',
    'nos', 'vol', 'pp', 'rs', 'inr', 'usd',
    // Tamil, Hindi, Telugu, Kannada, Malayalam and Bengali honorifics.
    'திரு', 'திருமதி', 'செல்வி', 'டாக்டர்',
    'श्री', 'श्रीमती', 'सुश्री', 'डॉ', 'प्रो',
    'శ్రీ', 'శ్రీమతి', 'డా',
    'ಶ್ರೀ', 'ಶ್ರೀಮತಿ', 'ಡಾ',
    'ശ്രീ', 'ശ്രീമതി', 'ഡോ',
    'শ্রী', 'শ্রীমতি', 'ডা',
  ]);

  function isSentenceEnd(char) {
    return SENTENCE_ENDS.has(char);
  }

  function isCloser(char) {
    return CLOSERS.has(char);
  }

  function nextNonSpace(text, index) {
    for (let i = index; i < text.length; i += 1) {
      if (!/\s/u.test(text[i])) return text[i];
    }
    return '';
  }

  // "T.V.K", "U.S", "p.m", "Ph.D" and "B.Tech" all look like one or more
  // letter runs separated by periods. Domains and file names look similar
  // ("example.com"), so only all-caps dotted forms and short lowercase forms
  // count as abbreviations.
  function isAbbreviationWord(word) {
    const source = String(word || '');
    const bare = source.replace(/\.+$/u, '').toLowerCase();
    if (!bare) return false;
    if (ABBREVIATIONS.has(bare)) return true;
    // A single letter is an initial: "C. Sadanandan", "M. K. Stalin",
    // Tamil "க. ராமன்". Treat it as part of the sentence even when the next
    // word starts with a capital.
    if (/^\p{L}\p{M}*$/u.test(bare)) return true;
    if (!/^(?:[\p{L}\p{M}]+\.)+[\p{L}\p{M}]+$/u.test(bare)) return false;
    // Dotted tokens in Indic scripts are initials or party names
    // (தி.மு.க., भा.ज.पा.), not domains. Keep them inside the sentence.
    if (!/\p{Script=Latin}/u.test(source)) return true;
    return /\p{Lu}/u.test(source) || bare.length <= 5;
  }

  function isPeriodBoundary(text, index) {
    const prev = text[index - 1] || '';
    const next = text[index + 1] || '';

    // Decimals and version numbers: 3.5, 2.0.
    if (/\d/u.test(prev) && /\d/u.test(next)) return false;

    // A period glued to a letter is part of a dotted token, a domain or a
    // decimal; only a period followed by space/punctuation/end can end a
    // sentence.
    if (next && !/\s/u.test(next) && !isCloser(next) && !isSentenceEnd(next)) {
      return false;
    }

    const word = (text.slice(0, index).match(/[\p{L}\p{M}.]+$/u) || [''])[0];
    return !isAbbreviationWord(word);
  }

  function splitSentences(text) {
    const source = String(text || '').replace(/\s+/gu, ' ').trim();
    if (!source) return [];

    const sentences = [];
    let start = 0;
    let index = 0;

    while (index < source.length) {
      const char = source[index];
      if (!isSentenceEnd(char)) {
        index += 1;
        continue;
      }

      if (char === '.' && !isPeriodBoundary(source, index)) {
        index += 1;
        continue;
      }

      // Keep repeated punctuation and closing quotes with the sentence.
      let end = index + 1;
      while (
        end < source.length &&
        (isSentenceEnd(source[end]) || isCloser(source[end]))
      ) {
        end += 1;
      }

      // "T.V.K can ..." and dialogue tags ("Really?" she asked) continue in
      // lowercase. In scripts without case this test simply never matches.
      const next = nextNonSpace(source, end);
      if (next && /\p{Ll}/u.test(next)) {
        index = end;
        continue;
      }

      const piece = source.slice(start, end).trim();
      if (piece) sentences.push(piece);
      start = end;
      index = end;
    }

    const tail = source.slice(start).trim();
    if (tail) sentences.push(tail);
    return sentences.length ? sentences : [source];
  }

  function splitChunks(text, maxChars = 120) {
    const max = Number(maxChars) > 0 ? Number(maxChars) : 120;
    const sentences = splitSentences(text);
    if (!sentences.length) return [];

    const chunks = [];
    let buffer = '';

    const flush = () => {
      const value = buffer.trim();
      if (value) chunks.push(value);
      buffer = '';
    };

    // A sentence can still exceed the engine-safe limit. In that case split it
    // at a comma/semicolon when one sits in the second half of the window, so
    // the pause lands on a natural clause; otherwise use the last full word.
    // Leave a little headroom before splitting so a sentence that only just
    // crosses the target is not cut into a full chunk plus a tiny word tail,
    // and balance the split when the remainder would otherwise be tiny.
    const softMax = max + Math.min(20, Math.round(max * 0.12));
    const splitLongBuffer = () => {
      while (buffer.length > softMax) {
        const length = buffer.length;
        const head = buffer.slice(0, max);
        const clause = Math.max(
          head.lastIndexOf(', '),
          head.lastIndexOf('; '),
        );
        let cut = clause >= Math.floor(max / 2) ? clause + 1 : head.lastIndexOf(' ');
        if (cut < 40) {
          const nextSpace = buffer.indexOf(' ', max);
          cut = nextSpace === -1 ? -1 : nextSpace;
        }
        if (cut <= 0) break;
        const tail = length - cut;
        const minTail = Math.max(24, Math.round(max * 0.3));
        if (length <= max * 2 && tail < minTail) {
          const mid = Math.floor(length / 2);
          let balanced = buffer.lastIndexOf(' ', mid);
          if (balanced < Math.max(40, Math.floor(max * 0.3))) {
            balanced = buffer.indexOf(' ', mid);
          }
          if (balanced > 0 && balanced < length - 1) cut = balanced;
        }
        chunks.push(buffer.slice(0, cut).trim());
        buffer = buffer.slice(cut).trim();
      }
    };

    for (const sentence of sentences) {
      const piece = sentence.trim();
      if (!piece) continue;
      // Merge short sentences so the voice pauses less between them, but keep
      // every sentence intact when it moves to a new chunk.
      if (buffer && `${buffer} ${piece}`.length > max) flush();
      buffer = buffer ? `${buffer} ${piece}` : piece;
      splitLongBuffer();
    }

    flush();
    return chunks;
  }

  global.ONSpeechText = {
    splitSentences,
    splitChunks,
  };
})(typeof window !== 'undefined' ? window : globalThis);
