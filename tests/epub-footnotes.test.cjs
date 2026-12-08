"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { isNoteTarget, isReference } = require("./load-epub-footnotes.cjs");

function node(attributes = {}) {
  return {
    getAttribute(name) { return attributes[name] || ""; },
    getAttributeNS(_namespace, name) { return attributes["epub:" + name] || ""; }
  };
}

test("recognizes EPUB noteref and doc-noteref semantics", () => {
  assert.equal(isReference(node({"epub:type":"noteref"})), true);
  assert.equal(isReference(node({role:"doc-noteref"})), true);
});

test("recognizes explicit footnote reference classes and ids", () => {
  assert.equal(isReference(node({class:"footnote-ref"})), true);
  assert.equal(isReference(node({id:"_ftnref1"})), true);
});

test("recognizes links to a known footnote target", () => {
  const target = node({id:"_ftn1", class:"footnote"});
  assert.equal(isNoteTarget(target), true);
  assert.equal(isReference(node({href:"#_ftn1"}), target), true);
});

test("does not remove ordinary superscript numbers or mathematical exponents", () => {
  assert.equal(isReference(node({class:"exponent"})), false);
  assert.equal(isReference(node({href:"#chapter-1"}), node({id:"chapter-1"})), false);
  assert.equal(isNoteTarget(node({id:"equation-1", class:"formula"})), false);
});

test("does not treat an ordinary numeric link as a footnote", () => {
  assert.equal(isReference(node({href:"#section-2"}), node({id:"section-2", class:"section"})), false);
});
