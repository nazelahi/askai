const test = require("node:test");
const assert = require("node:assert/strict");
const { frameHash, unchangedNote } = require("../app/frames");

test("frameHash identifies equal inline screenshots only", () => {
  const a = "data:image/jpeg;base64,YWJj";
  const b = "data:image/png;base64,YWJjZA==";
  assert.equal(frameHash(a), frameHash(a));
  assert.notEqual(frameHash(a), frameHash(b));
  assert.equal(frameHash("https://example.test/screen.jpg"), undefined);
  assert.equal(frameHash("data:image/jpeg;base64,@@"), undefined);
  assert.equal(frameHash("data:image/jpeg;base64,YWJ"), undefined);
  assert.equal(frameHash(null), undefined);
  assert.match(unchangedNote, /unchanged/);
});

test("sameFrame compares equal inline screenshots", () => {
  const { sameFrame } = require("../app/frames");
  const a = "data:image/jpeg;base64,YWJj";
  const b = "data:image/jpeg;base64,YWJj";
  const c = "data:image/png;base64,YWJjZA==";
  assert.equal(sameFrame(a, b), true);
  assert.equal(sameFrame(a, c), false);
  assert.equal(sameFrame(a, "https://example.test/screen.jpg"), false);
});
