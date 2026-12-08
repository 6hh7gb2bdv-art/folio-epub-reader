"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { split } = require("./load-sentence-splitter.cjs");

test("each French sentence becomes its own passage", () => {
  assert.deepEqual(
    split("Le bonheur est recherché. Il ne se trouve pas toujours où on l'attend. La vie continue."),
    [
      "Le bonheur est recherché.",
      "Il ne se trouve pas toujours où on l'attend.",
      "La vie continue."
    ]
  );
});

test("question marks, exclamations and French closing quotes stay with the sentence", () => {
  assert.deepEqual(
    split("Qu'est-ce que le bonheur ? « Une expérience vécue ! » Voilà la question."),
    ["Qu'est-ce que le bonheur ?", "« Une expérience vécue ! »", "Voilà la question."]
  );
});

test("a heading or sentence fragment without terminal punctuation remains one passage", () => {
  assert.deepEqual(split("AVANT-PROPOS"), ["AVANT-PROPOS"]);
  assert.deepEqual(split("Sainte, octobre 2003"), ["Sainte, octobre 2003"]);
});

test("ellipses and closing quotation marks are preserved", () => {
  assert.deepEqual(
    split("Je ne sais pas… « Peut-être demain… »"),
    ["Je ne sais pas…", "« Peut-être demain… »"]
  );
});

test("empty and whitespace-only input produces no passages", () => {
  assert.deepEqual(split("   "), []);
});

test("long sentences are not recombined or cut at an arbitrary character target", () => {
  const sentence = "Cette phrase reste entière même lorsqu'elle dépasse largement les anciennes limites arbitraires de longueur imposées au découpage automatique du texte.";
  assert.deepEqual(split(sentence), [sentence]);
});
