(function (root, factory) {
  const api = factory();
  if (root) root.FolioSentenceSplitter = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function sentences(text) {
    const parts = [];
    let start = 0;
    const endings = /[.!?…][»”’"')\]]*(?:\s+|$)/gu;
    for (const match of text.matchAll(endings)) {
      const end = match.index + match[0].length;
      const next = text.slice(end).trimStart();
      if (next && !/^[«“‘(\[{A-ZÀÂÄÇÉÈÊËÎÏÔÖÙÛÜŸ]/u.test(next)) continue;
      const sentence = text.slice(start, end).trim();
      if (sentence) parts.push(sentence);
      start = end;
    }
    const tail = text.slice(start).trim();
    if (tail) parts.push(tail);
    return parts;
  }

  // Keep normal EPUB paragraphs intact, splitting only long ones at sentence boundaries.
  function split(text, options = {}) {
    const paragraph = String(text || "").replace(/\u00a0/g, " ").replace(/\s+/gu, " ").trim();
    if (!paragraph) return [];
    const max = Number(options.max) > 0 ? Number(options.max) : 450;
    if (paragraph.length <= max) return [paragraph];
    const chunks = [];
    let current = "";
    for (const sentence of sentences(paragraph)) {
      if (current && current.length + sentence.length + 1 > max) {
        chunks.push(current);
        current = sentence;
      } else {
        current = current ? `${current} ${sentence}` : sentence;
      }
    }
    if (current) chunks.push(current);
    return chunks.length ? chunks : [paragraph];
  }

  return { split };
});
