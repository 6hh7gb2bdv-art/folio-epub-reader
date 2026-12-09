"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { markerText, shouldJoin, mergeFragments, contentKind } = require("./load-epub-paragraphs.cjs");

test("keeps footnote markers visibly separated from the preceding word", () => {
  assert.equal(markerText({textContent:"1"}), "\u202f(1)");
  assert.equal(markerText({textContent:" 2 "}), "\u202f(2)");
  assert.equal(markerText({textContent:"1, 2"}), "\u202f(1,2)");
});

test("joins broken paragraph fragments with a single space", () => {
  const merged = mergeFragments([
    {text:"Il faut mettre à",chapter:"A",kind:"p",notes:[]},
    {text:"part l'efficacité que la mécanique permet",chapter:"A",kind:"p",notes:[]},
    {text:"de conférer à une action.",chapter:"A",kind:"p",notes:[]}
  ]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].text, "Il faut mettre à part l'efficacité que la mécanique permet de conférer à une action.");
});

test("does not join complete paragraphs", () => {
  const merged = mergeFragments([
    {text:"Première phrase complète.",chapter:"A",kind:"p",notes:[]},
    {text:"Deuxième phrase complète.",chapter:"A",kind:"p",notes:[]}
  ]);
  assert.equal(merged.length, 2);
});

test("does not cross heading, blockquote, or chapter boundaries", () => {
  const merged = mergeFragments([
    {text:"Une phrase incomplète",chapter:"A",kind:"p",notes:[]},
    {text:"TITRE",chapter:"A",kind:"h2",notes:[]},
    {text:"suite du texte",chapter:"A",kind:"p",notes:[]},
    {text:"autre chapitre",chapter:"B",kind:"p",notes:[]}
  ]);
  assert.equal(merged.length, 4);
});

test("retains and de-duplicates footnotes while merging fragments", () => {
  const merged = mergeFragments([
    {text:"Le texte commence",chapter:"A",kind:"p",notes:[{id:"n1",text:"Note 1"}]},
    {text:"et continue.",chapter:"A",kind:"p",notes:[{id:"n1",text:"Note 1"},{id:"n2",text:"Note 2"}]}
  ]);
  assert.equal(merged[0].notes.length, 2);
});

function epubNode(localName, attributes = {}) {
  return {
    localName,
    getAttribute(name) { return attributes[name] || ""; },
    getAttributeNS(_namespace, name) { return attributes["epub:" + name] || ""; }
  };
}

test("classifies heading levels into title, subtitle and section heading", () => {
  assert.equal(contentKind(epubNode("h1")), "title");
  assert.equal(contentKind(epubNode("h2")), "subtitle");
  assert.equal(contentKind(epubNode("h3")), "section-title");
  assert.equal(contentKind(epubNode("p")), "p");
});

test("recognizes EPUB subtitle and title semantics on paragraph elements", () => {
  assert.equal(contentKind(epubNode("p", {"epub:type":"subtitle"})), "subtitle");
  assert.equal(contentKind(epubNode("p", {class:"main-title"})), "title");
  assert.equal(contentKind(epubNode("p", {role:"doc-subtitle"})), "subtitle");
});
