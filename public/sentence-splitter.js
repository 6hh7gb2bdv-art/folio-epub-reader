(function (root, factory) {
  const api = factory();
  if (root) root.FolioSentenceSplitter = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function split(text, locale = "fr") {
    const source = String(text || "").replace(/\u00a0/g, " ").replace(/[ \t]+/g, " ").trim();
    if (!source) return [];

    if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
      const segmenter = new Intl.Segmenter(locale, { granularity: "sentence" });
      return Array.from(segmenter.segment(source), item => item.segment.trim()).filter(Boolean);
    }

    const matches = source.match(/[^.!?…]+(?:[.!?…]+[»”’"'’')\]]*)?/gu) || [source];
    return matches.map(sentence => sentence.trim()).filter(Boolean);
  }

  return { split };
});
