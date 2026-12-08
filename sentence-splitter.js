(function (root, factory) {
  const api = factory();
  if (root) root.FolioSentenceSplitter = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function split(text, locale = "fr") {
    const source = String(text || "").replace(/\u00a0/g, " ").replace(/[ \t]+/g, " ").trim();
    if (!source) return [];

    let segments;
    if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
      const segmenter = new Intl.Segmenter(locale, { granularity: "sentence" });
      segments = Array.from(segmenter.segment(source), item => item.segment.trim()).filter(Boolean);
    } else {
      segments = source.match(/[^.!?…]+(?:[.!?…]+[»”’"'’')\]]*)?/gu) || [source];
    }

    const refined = [];
    for (const segment of segments) {
      const parts = segment.split(/(?<=…)\s+(?=[«“"'(\[]|\p{Lu})/u);
      for (const part of parts) {
        const value = part.trim();
        if (!value) continue;
        const closing = value.match(/^([»”’"')\]]+)\s*(.*)$/u);
        if (closing && refined.length) {
          refined[refined.length - 1] += closing[1].startsWith("»") ? " " + closing[1] : closing[1];
          if (closing[2]) refined.push(closing[2].trim());
        } else {
          refined.push(value);
        }
      }
    }

    return refined.filter(Boolean);
  }

  return { split };
});
