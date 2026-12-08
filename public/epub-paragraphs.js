(function (root, factory) {
  const api = factory();
  if (root) root.FolioParagraphs = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const TERMINAL = /[.!?…][»”’"')\]]*$/u;
  const LOWER_OR_CONTINUATION = /^[\p{Ll}«“‘(\[{]/u;

  function markerText(node) {
    const raw = String(node && node.textContent || "").replace(/\s+/gu, " ").trim();
    const number = raw.match(/\d+(?:\s*[,;–-]\s*\d+)*/u);
    return number ? `(${number[0].replace(/\s+/gu, "")})` : (raw ? `(${raw})` : "(1)");
  }

  function shouldJoin(previous, next) {
    if (!previous || !next || previous.chapter !== next.chapter) return false;
    if (previous.kind !== "p" || next.kind !== "p") return false;
    const left = String(previous.text || "").trim();
    const right = String(next.text || "").trim();
    if (!left || !right || TERMINAL.test(left)) return false;
    return LOWER_OR_CONTINUATION.test(right);
  }

  function mergeFragments(items) {
    const result = [];
    for (const item of items || []) {
      const current = {
        ...item,
        notes: Array.isArray(item.notes) ? [...item.notes] : []
      };
      const previous = result[result.length - 1];
      if (shouldJoin(previous, current)) {
        previous.text = `${String(previous.text).trim()} ${String(current.text).trim()}`;
        for (const note of current.notes) {
          if (!previous.notes.some(existing => existing.id === note.id || existing.text === note.text)) {
            previous.notes.push(note);
          }
        }
      } else {
        result.push(current);
      }
    }
    return result;
  }

  return { markerText, shouldJoin, mergeFragments };
});
