(function (root, factory) {
  const api = factory();
  if (root) root.FolioSentenceSplitter = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // Preserve the EPUB block as one reading passage. Never split by sentence.
  function split(text) {
    const paragraph = String(text || "").replace(/\u00a0/g, " ").replace(/\s+/gu, " ").trim();
    return paragraph ? [paragraph] : [];
  }

  return { split };
});
