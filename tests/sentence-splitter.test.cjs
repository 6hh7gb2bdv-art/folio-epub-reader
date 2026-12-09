"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { split } = require("./load-sentence-splitter.cjs");

test("all sentences in one EPUB paragraph remain in one passage", () => {
  const paragraph = "« Les gens sont incapables de sortir du filet des concepts admis. Et ne savent qu'y frétiller de façon bouffonne. Toi, par contre, tu contemples la chose de l'extérieur et de l'intérieur à volonté. »";
  assert.deepEqual(split(paragraph), [paragraph]);
});

test("paragraphs with dialogue, questions and exclamations are not split", () => {
  const paragraph = "Qu'est-ce que le bonheur ? « Une expérience vécue ! » Voilà la question.";
  assert.deepEqual(split(paragraph), [paragraph]);
});

test("a heading or short paragraph without terminal punctuation remains intact", () => {
  assert.deepEqual(split("INTRODUCTION"), ["INTRODUCTION"]);
  assert.deepEqual(split("Sainte, octobre 2003"), ["Sainte, octobre 2003"]);
});

test("whitespace and line breaks inside a paragraph are normalized without splitting it", () => {
  assert.deepEqual(split("Première phrase.\nDeuxième phrase.\n\nTroisième phrase."), ["Première phrase. Deuxième phrase. Troisième phrase."]);
});

test("separate EPUB paragraphs remain separate when processed independently", () => {
  assert.deepEqual(split("Premier paragraphe. Deuxième phrase."), ["Premier paragraphe. Deuxième phrase."]);
  assert.deepEqual(split("Deuxième paragraphe."), ["Deuxième paragraphe."]);
});

test("empty and whitespace-only input produces no passages", () => {
  assert.deepEqual(split("   "), []);
});

test("long paragraphs split only at sentence boundaries near the target size", () => {
  const paragraph = "Cette phrase reste entière. ".repeat(80).trim();
  const chunks = split(paragraph);
  assert.ok(chunks.length > 1);
  assert.equal(chunks.join(" "), paragraph);
  assert.ok(chunks.every(chunk => chunk.length <= 450));
});

test("an exceptionally long sentence is not cut in the middle", () => {
  const sentence = "Un texte très long sans point ".repeat(30).trim();
  assert.deepEqual(split(sentence), [sentence]);
});
