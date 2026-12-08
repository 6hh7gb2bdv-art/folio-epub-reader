(function (root, factory) {
  const api = factory();
  if (root) root.FolioFootnotes = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const NOTE_ID = /(?:^|[_-])(?:fn|ftn|footnote|endnote|note)(?:[_-]?\d+|[_-])/i;
  const NOTE_CLASS = /(?:^|\s)(?:noteref|note-ref|footnote-ref|footnote_reference|endnote-ref|doc-noteref)(?:$|\s)/i;

  function attr(node, name) {
    if (!node || typeof node.getAttribute !== "function") return "";
    return node.getAttribute(name) || "";
  }

  function tokens(value) {
    return String(value || "").toLowerCase().split(/\s+/).filter(Boolean);
  }

  function isNoteTarget(target) {
    if (!target) return false;
    const type = attr(target, "epub:type") || (target.getAttributeNS && target.getAttributeNS("http://www.idpf.org/2007/ops", "type")) || "";
    const role = attr(target, "role");
    const id = attr(target, "id");
    const classes = attr(target, "class");
    return tokens(type).some(value => ["note", "footnote", "endnote", "doc-footnote"].includes(value))
      || tokens(role).some(value => ["doc-footnote", "doc-endnote"].includes(value))
      || NOTE_CLASS.test(classes)
      || NOTE_ID.test(id);
  }

  function isReference(node, target) {
    if (!node) return false;
    const type = attr(node, "epub:type") || (node.getAttributeNS && node.getAttributeNS("http://www.idpf.org/2007/ops", "type")) || "";
    const role = attr(node, "role");
    const classes = attr(node, "class");
    const id = attr(node, "id");
    const href = attr(node, "href");
    const explicit = tokens(type).some(value => ["noteref", "doc-noteref"].includes(value))
      || tokens(role).includes("doc-noteref")
      || NOTE_CLASS.test(classes)
      || /(?:^|[_-])(?:fn|ftn|footnote|endnote)ref(?:[_-]?\d+|[_-])/i.test(id);
    if (explicit) return true;
    return Boolean(href && href.startsWith("#") && (isNoteTarget(target) || NOTE_ID.test(href.slice(1))));
  }

  function extract(block, chapterDoc, cleanText) {
    const clone = block.cloneNode(true);
    const notes = [];
    const candidates = [...clone.querySelectorAll("*")];
    for (const node of candidates) {
      if (!node.parentNode) continue;
      const href = attr(node, "href");
      const targetId = href.startsWith("#") ? decodeURIComponent(href.slice(1)) : "";
      const target = targetId ? chapterDoc.getElementById(targetId) : null;
      if (!isReference(node, target)) continue;

      const targetText = target ? cleanText(target.textContent || "") : "";
      if (targetText && !notes.some(note => note.id === targetId || note.text === targetText)) {
        notes.push({ id: targetId || `note-${notes.length + 1}`, text: targetText });
      }
      const marker = window.FolioParagraphs.markerText(node);
      node.replaceWith(clone.ownerDocument.createTextNode(marker));
    }
    return { text: cleanText(clone.textContent || ""), notes };
  }

  return { isNoteTarget, isReference, extract };
});
