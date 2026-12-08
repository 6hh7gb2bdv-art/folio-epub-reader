(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.FolioHeightIndex = api.HeightIndex;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  class HeightIndex {
    constructor(count, estimate) {
      if (!Number.isInteger(count) || count < 0) {
        throw new TypeError("count must be a non-negative integer");
      }
      if (typeof estimate !== "function") {
        throw new TypeError("estimate must be a function");
      }
      this.length = count;
      this.values = new Float64Array(count);
      this.tree = new Float64Array(count + 1);

      for (let index = 0; index < count; index += 1) {
        const value = Number(estimate(index));
        this.values[index] = Number.isFinite(value) && value > 0 ? value : 1;
        this.tree[index + 1] = this.values[index];
      }
      for (let index = 1; index <= count; index += 1) {
        const parent = index + (index & -index);
        if (parent <= count) this.tree[parent] += this.tree[index];
      }
    }

    get(index) {
      if (!Number.isInteger(index) || index < 0 || index >= this.length) return 0;
      return this.values[index];
    }

    set(index, nextValue) {
      if (!Number.isInteger(index) || index < 0 || index >= this.length) return 0;
      const value = Number(nextValue);
      if (!Number.isFinite(value) || value <= 0) return 0;
      const delta = value - this.values[index];
      if (Math.abs(delta) < 0.01) return 0;
      this.values[index] = value;
      for (let cursor = index + 1; cursor <= this.length; cursor += cursor & -cursor) {
        this.tree[cursor] += delta;
      }
      return delta;
    }

    prefix(endExclusive) {
      let cursor = Math.max(0, Math.min(this.length, Math.trunc(endExclusive)));
      let total = 0;
      while (cursor > 0) {
        total += this.tree[cursor];
        cursor -= cursor & -cursor;
      }
      return total;
    }

    total() {
      return this.prefix(this.length);
    }

    lowerBound(offset) {
      if (this.length === 0) return 0;
      const target = Math.max(0, Number(offset) || 0);
      if (target >= this.total()) return this.length - 1;

      let index = 0;
      let accumulated = 0;
      let bit = 1;
      while ((bit << 1) <= this.length) bit <<= 1;

      for (; bit !== 0; bit >>= 1) {
        const next = index + bit;
        if (next <= this.length && accumulated + this.tree[next] <= target) {
          index = next;
          accumulated += this.tree[next];
        }
      }
      return Math.min(index, this.length - 1);
    }
  }

  return { HeightIndex };
});
