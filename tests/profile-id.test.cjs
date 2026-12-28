"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { isValid, normalize } = require("../profile-id.js");
const id = "u_" + "a1".repeat(16);

test("numeric IDs and opaque public IDs remain exact strings", () => {
  for (const value of ["676071032", "99999999999999999999", id]) {
    assert.equal(isValid(value), true);
    assert.equal(normalize(value), value);
    assert.equal(normalize("  " + value + "  "), value);
  }
});
test("Telegram profile links and startapp tokens are accepted", () => {
  for (const value of ["676071032", id]) {
    assert.equal(normalize("info_" + value), value);
    assert.equal(normalize("https://t.me/SlayLandsBot/play?startapp=info_" + value), value);
    assert.equal(normalize("https://t.me/slaylandsbot/play/?startapp=info_" + value + "&foo=bar"), value);
  }
});
test("invalid inputs cannot be used as API paths", () => {
  for (const value of ["", "0", "0123", "123456789012345678901", "u_123", id + "/view",
    "https://evil.example/SlayLandsBot/play?startapp=info_" + id,
    "https://t.me/OtherBot/play?startapp=info_" + id,
    "https://t.me/SlayLandsBot/play?startapp=info_" + id + "&startapp=info_123",
    "https://t.me/SlayLandsBot/play?startapp=foo_" + id, 123, null]) {
    assert.equal(normalize(value), "");
    assert.equal(isValid(value), false);
  }
});
