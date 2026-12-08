"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "sentence-splitter.js"), "utf8");
const sandbox = { module: { exports: {} }, globalThis: {} };
vm.runInNewContext(source, sandbox, { filename: "sentence-splitter.js" });
const browserApi = sandbox.module.exports;
module.exports = {
  split(...args) {
    return Array.from(browserApi.split(...args));
  }
};
