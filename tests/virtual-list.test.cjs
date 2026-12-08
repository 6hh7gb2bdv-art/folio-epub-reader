"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { HeightIndex } = require("./load-height-index.cjs");

test("empty index is safe", () => {
  const index = new HeightIndex(0, () => 180);
  assert.equal(index.total(), 0);
  assert.equal(index.prefix(10), 0);
  assert.equal(index.lowerBound(0), 0);
});

test("prefix sums and offsets map to the correct passage", () => {
  const heights = [100, 140, 80, 220];
  const index = new HeightIndex(heights.length, i => heights[i]);
  assert.equal(index.total(), 540);
  assert.equal(index.prefix(2), 240);
  assert.equal(index.lowerBound(0), 0);
  assert.equal(index.lowerBound(99), 0);
  assert.equal(index.lowerBound(100), 1);
  assert.equal(index.lowerBound(239), 1);
  assert.equal(index.lowerBound(240), 2);
  assert.equal(index.lowerBound(539), 3);
  assert.equal(index.lowerBound(900), 3);
});

test("height updates preserve prefix totals and index lookup", () => {
  const index = new HeightIndex(4, () => 100);
  assert.equal(index.set(0, 130), 30);
  assert.equal(index.set(2, 70), -30);
  assert.equal(index.total(), 400);
  assert.equal(index.prefix(2), 230);
  assert.equal(index.lowerBound(229), 1);
  assert.equal(index.lowerBound(230), 2);
  assert.equal(index.set(2, 70), 0);
});

test("anchor position remains at the same passage after heights above it change", () => {
  const index = new HeightIndex(8, () => 120);
  const scrollTop = 120 * 4 + 37;
  const anchor = index.lowerBound(scrollTop);
  const offsetWithinPassage = scrollTop - index.prefix(anchor);
  index.set(0, 150);
  index.set(1, 90);
  index.set(3, 170);
  const restoredTop = index.prefix(anchor) + offsetWithinPassage;
  assert.equal(index.lowerBound(restoredTop), anchor);
  assert.equal(restoredTop - index.prefix(anchor), offsetWithinPassage);
});

test("large books remain consistent after thousands of variable height updates", () => {
  const count = 2278;
  const estimate = i => 150 + ((i * 37) % 310);
  const expected = Array.from({ length: count }, (_, i) => estimate(i));
  const index = new HeightIndex(count, estimate);
  for (let i = 0; i < count; i += 17) {
    const next = 175 + ((i * 53) % 420);
    expected[i] = next;
    index.set(i, next);
  }
  const expectedPrefix = end => expected.slice(0, end).reduce((sum, height) => sum + height, 0);
  for (const end of [0, 1, 2, 17, 100, 512, 1024, 2000, count]) {
    assert.equal(index.prefix(end), expectedPrefix(end));
  }
  assert.equal(index.total(), expectedPrefix(count));
  for (let i = 0; i < count; i += 29) {
    const start = expectedPrefix(i);
    const inside = start + Math.min(20, expected[i] - 1);
    assert.equal(index.lowerBound(inside), i);
  }
});

test("invalid measurements do not corrupt the height index", () => {
  const index = new HeightIndex(2, () => 100);
  assert.equal(index.set(0, 0), 0);
  assert.equal(index.set(0, Number.NaN), 0);
  assert.equal(index.set(-1, 200), 0);
  assert.equal(index.total(), 200);
});
