import assert from "node:assert/strict";

// Minimal DOM & chrome stubs to exercise extension modules in Node.js
class FakeNode {
  constructor(tag) {
    this.tagName = tag;
    this.children = [];
    this.attrs = {};
    this.className = "";
    this.value = "";
    this.checked = false;
  }
  setAttribute(k, v) { this.attrs[k] = v; }
  addEventListener() {}
  append(...items) { this.children.push(...items); }
  replaceChildren(...items) { this.children = [...items]; }
}
globalThis.Node = FakeNode;
globalThis.document = {
  createElement: (tag) => new FakeNode(tag),
  createTextNode: (txt) => ({ nodeType: 3, textContent: String(txt) }),
};
globalThis.chrome = { storage: { local: { get: async () => ({}), set: async () => {}, remove: async () => {} } } };

const { normalizeApiBase, deriveWebUrl, validApiBase } = await import("../api.js");
const { safeText, setChildren, h } = await import("../ui.js");

assert.equal(normalizeApiBase("http://127.0.0.1:8000/api/"), "http://127.0.0.1:8000");
assert.equal(normalizeApiBase("https://smartapply.example.com/"), "https://smartapply.example.com");
assert.equal(deriveWebUrl("http://127.0.0.1:8000"), "http://127.0.0.1:5173");
assert.equal(validApiBase("http://127.0.0.1:8000"), true);
assert.equal(validApiBase("http://example.com"), false);
assert.equal(validApiBase("https://example.com"), true);

assert.equal(safeText(null), "");
assert.equal(safeText(undefined, "fallback"), "fallback");
assert.equal(safeText(0), "0");

const box = new FakeNode("div");
setChildren(box, null, undefined, false, [h("span", {}, "ok"), null], "done");
const serialized = JSON.stringify(box.children);
assert.equal(serialized.includes('"null"'), false);
assert.equal(box.children.length, 2);

console.log("Extension unit checks passed!");

