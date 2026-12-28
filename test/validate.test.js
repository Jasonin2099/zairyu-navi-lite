const test = require("node:test"), assert = require("node:assert");
const validate = require("../scripts/validate.js"), P = require("../data.js");
const clone = (x) => JSON.parse(JSON.stringify(x));
const one = () => clone(P.slice(0, 1));
const has = (errs, part) => errs.some((e) => e.includes(part));

test("data.js still passes the strengthened validator", () => {
  assert.deepStrictEqual(validate(P), []);
  assert.ok(P.checked);
});
test("duplicate ids are caught; inherited Object keys are not false positives", () => {
  const dup = clone(P.slice(0, 2));
  dup[1].id = dup[0].id;
  assert.ok(has(validate(dup), "duplicate id"));
  ["constructor", "toString", "hasOwnProperty", "valueOf"].forEach((id) => {
    const oneId = one();
    oneId[0].id = id;
    const errs = validate(oneId);
    assert.ok(!has(errs, "duplicate id"), id + " flagged as duplicate: " + errs.join("; "));
  });
  const two = clone(P.slice(0, 2));
  two[0].id = "constructor";
  two[1].id = "constructor";
  assert.ok(has(validate(two), "duplicate id"));
});
test("missing, blank, or non-string ids fail", () => {
  [{}, { id: "" }, { id: "   " }, { id: 1 }, { id: "Renewal" }].forEach((over) => {
    const bad = one();
    Object.assign(bad[0], over);
    if (!("id" in over)) delete bad[0].id;
    assert.ok(validate(bad).length, JSON.stringify(over));
  });
});
test("name and summary must be non-empty strings in ja/zh/en", () => {
  const empty = one(); empty[0].name.en = "";
  assert.ok(has(validate(empty), "name.en"));
  const blank = one(); blank[0].summary.zh = "   ";
  assert.ok(has(validate(blank), "summary.zh"));
  const obj = one(); obj[0].summary.en = { text: "x" };
  assert.ok(has(validate(obj), "summary.en"));
  const missing = one(); delete missing[0].name.ja;
  assert.ok(has(validate(missing), "name.ja missing"));
});
test("notes and docs must be arrays of non-empty strings with equal length", () => {
  const str = one();
  str[0].notes = { ja: "not-array", zh: "not-array", en: "not-array" };
  assert.ok(has(validate(str), "notes.ja must be an array"));
  const mismatch = one();
  mismatch[0].docs.en = mismatch[0].docs.en.slice(0, 1);
  assert.ok(has(validate(mismatch), "docs.en length differs from ja"));
  const blankItem = one();
  blankItem[0].notes.en = blankItem[0].notes.en.slice();
  blankItem[0].notes.en[0] = "";
  assert.ok(has(validate(blankItem), "notes.en[0]"));
});
test("source URLs must be https ISA pages; non-strings do not throw", () => {
  const http = one(); http[0].src = ["http://www.moj.go.jp/isa/applications/procedures/16-3.html"];
  assert.ok(has(validate(http), "non-official"));
  const other = one(); other[0].src = ["https://example.com/"];
  assert.ok(has(validate(other), "non-official"));
  const space = one(); space[0].src = ["https://www.moj.go.jp/isa/foo bar.html"];
  assert.ok(has(validate(space), "non-official"));
  const escaped = one(); escaped[0].src = ["https://www.moj.go.jp/isa/../../evil"];
  assert.ok(has(validate(escaped), "non-official"));
  const num = one(); num[0].src = [123];
  assert.doesNotThrow(() => validate(num));
  assert.ok(has(validate(num), "non-official"));
  const nil = one(); nil[0].src = [null];
  assert.doesNotThrow(() => validate(nil));
  assert.ok(has(validate(nil), "non-official"));
  const none = one(); none[0].src = [];
  assert.ok(has(validate(none), "no source"));
});
test("timing fields must be positive integers and internally consistent", () => {
  const months = one(); months[0].opensMonthsBefore = -3;
  assert.ok(has(validate(months), "opensMonthsBefore"));
  const strM = one(); strM[0].opensMonthsBefore = "3";
  assert.ok(has(validate(strM), "opensMonthsBefore"));
  const frac = one(); frac[0].dueDays = 14.5;
  assert.ok(has(validate(frac), "dueDays"));
  const zero = one(); zero[0].dueDays = 0;
  assert.ok(has(validate(zero), "dueDays"));
  const trip = clone(P.filter((p) => p.id === "special-reentry"));
  trip[0].dueMonths = -12;
  assert.ok(has(validate(trip), "dueMonths"));
  trip[0].dueMonths = 12;
  trip[0].dueFrom = "nope";
  assert.ok(has(validate(trip), "dueFrom"));
  const school = clone(P.filter((p) => p.id === "school-notice"));
  delete school[0].dueDays;
  assert.ok(has(validate(school), "dueDays or dueMonths"));
  school[0].dueDays = 14;
  school[0].dueMonths = 1;
  assert.ok(has(validate(school), "dueDays and dueMonths"));
  const plan = clone(P.filter((p) => p.id === "change-job"));
  plan[0].plan = "maybe";
  assert.ok(has(validate(plan), "bad plan"));
});
test("scenario items still need dueFrom; base items do not", () => {
  const school = clone(P.filter((p) => p.id === "school-notice"));
  delete school[0].dueFrom;
  assert.ok(has(validate(school), "without dueFrom"));
  const part = clone(P.filter((p) => p.id === "parttime"));
  assert.deepStrictEqual(validate(part), []);
});
test("checked, when present, must be a real calendar date", () => {
  const list = clone(P);
  list.checked = "2026-02-30";
  assert.ok(has(validate(list), "checked"));
  list.checked = "2026-12-05";
  assert.deepStrictEqual(validate(list), []);
});
test("validate does not throw on a non-array or a null entry", () => {
  assert.ok(validate(null).length);
  assert.ok(validate({}).length);
  assert.doesNotThrow(() => validate([null]));
  assert.ok(has(validate([null]), "not an object"));
});
test("ja/zh/en fee amounts match on every procedure that quotes a fee", () => {
  const fees = (s) => {
    const t = String(s), found = new Set();
    for (const m of t.matchAll(/\d{1,3}(?:,\d{3})+/g)) found.add(m[0].replace(/,/g, ""));
    for (const m of t.matchAll(/¥\s*(\d[\d,]*)|(\d[\d,]*)\s*(?:円|日元)/g)) found.add((m[1] || m[2]).replace(/,/g, ""));
    return [...found].sort().join(",");
  };
  P.forEach((p) => {
    ["summary", "notes"].forEach((field) => {
      const text = {};
      ["ja", "zh", "en"].forEach((l) => { text[l] = Array.isArray(p[field][l]) ? p[field][l].join("\n") : p[field][l]; });
      if (!/円|日元|¥/.test(text.ja + text.zh + text.en)) return;
      assert.ok(fees(text.ja), p.id + " " + field + " has currency but no parsed amounts");
      assert.strictEqual(fees(text.zh), fees(text.ja), p.id + " " + field + " zh fees");
      assert.strictEqual(fees(text.en), fees(text.ja), p.id + " " + field + " en fees");
    });
  });
});
