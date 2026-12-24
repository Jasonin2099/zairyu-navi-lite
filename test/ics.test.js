const test = require("node:test"), assert = require("node:assert");
const ics = require("../ics.js");

const STAMP = "20261026T000000Z";
const unfold = (s) => s.replace(/\r\n /g, "");
const lines = (s) => s.split("\r\n").filter((l, i, a) => !(i === a.length - 1 && l === ""));
const octets = (s) => Buffer.byteLength(s, "utf8");
const item = (over) => Object.assign({ id: "a", date: new Date("2027-01-31"), title: "t", url: "u" }, over);

function assertFolded(out) {
  const raw = out.split("\r\n");
  raw.forEach((l, i) => {
    if (l === "" && i === raw.length - 1) return;
    assert.ok(octets(l) <= 75, "line exceeds 75 UTF-8 bytes: " + JSON.stringify(l));
    assert.ok(!l.includes("\uFFFD"), "replacement character in " + JSON.stringify(l));
    // unpaired surrogates would mean a 4-byte character was split; paired ones are normal emoji
    for (let i = 0; i < l.length; i++) {
      const c = l.charCodeAt(i);
      if (c >= 0xd800 && c <= 0xdbff) {
        const n = l.charCodeAt(i + 1);
        assert.ok(n >= 0xdc00 && n <= 0xdfff, "lone high surrogate in " + JSON.stringify(l));
        i++;
      } else assert.ok(c < 0xdc00 || c > 0xdfff, "lone low surrogate in " + JSON.stringify(l));
    }
    if (l.startsWith(" ")) {
      assert.ok(i > 0, "continuation cannot be the first line");
      assert.ok(octets(l) <= 75);
    }
  });
}

test("escapes CR, LF and CRLF in titles and URLs; no raw CR inside content lines", () => {
  const out = ics.build([item({ title: "a\r\nb\rc\nd", url: "https://example.test/\r\nx" })], STAMP);
  assert.ok(!/(^|[^\r])\n/.test(out.replace(/\r\n/g, "")), "bare LF");
  lines(out).forEach((l) => assert.ok(!l.includes("\r"), "raw CR in " + JSON.stringify(l)));
  const flat = unfold(out);
  assert.match(flat, /SUMMARY:a\\nb\\nc\\nd\r\n/);
  assert.match(flat, /DESCRIPTION:https:\/\/example.test\/\\nx\r\n/);
  assert.ok(!flat.includes("\r\nb"), "unescaped CR leftover");
});

test("null / undefined title and url become empty TEXT, not the words null/undefined", () => {
  [null, undefined].forEach((v) => {
    const out = ics.build([item({ title: v, url: v })], STAMP);
    const flat = unfold(out);
    assert.match(flat, /SUMMARY:\r\n/);
    assert.match(flat, /DESCRIPTION:\r\n/);
    assert.doesNotMatch(flat, /SUMMARY:(null|undefined)/);
    assert.doesNotMatch(flat, /DESCRIPTION:(null|undefined)/);
    // VALARM DESCRIPTION uses the title too
    const alarm = flat.split("BEGIN:VALARM")[1];
    assert.match(alarm, /DESCRIPTION:\r\n/);
  });
});

test("UTF-8 folding never splits Japanese, Chinese or 4-byte emoji; continuations start with space", () => {
  const samples = [
    "あ".repeat(40),
    "中".repeat(40),
    "😀".repeat(30),
    "申請開始: 在留期間更新許可申請 / 在留手续 / Residence " + "😀あ中".repeat(12),
    "x".repeat(73) + "😀tail",
    "x".repeat(74) + "😀tail",
    "x".repeat(72) + "あ" + "😀",
    "x".repeat(71) + "中文😀end",
  ];
  samples.forEach((s) => {
    const folded = ics.fold(s);
    const parts = folded.split("\r\n");
    parts.forEach((l, i) => {
      assert.ok(octets(l) <= 75, s.slice(0, 12) + " part " + i + " is " + octets(l) + " bytes");
      if (i > 0) assert.ok(l.startsWith(" "), "continuation must start with space");
      assert.ok(!l.includes("\uFFFD"));
    });
    assert.strictEqual(unfold(folded), s);
    // every original code point is intact after unfolding
    assert.deepStrictEqual([...unfold(folded)], [...s]);
  });

  const items = [
    item({ title: "期限: 在留期間更新許可申請（特定技能・留学）", url: "https://www.moj.go.jp/isa/applications/procedures/16-3.html" }),
    item({ id: "zh", title: "截止: 在留期间更新许可申请与资格外活动许可", url: "https://www.moj.go.jp/isa/11_00107.html" }),
    item({ id: "emo", title: "Due: renewal 😀🎉" + "あ".repeat(20), url: "https://www.moj.go.jp/isa/tokutei.html" }),
  ];
  const out = ics.build(items, STAMP);
  assertFolded(out);
  assert.ok(/\r\n /.test(out), "long CJK / emoji lines were folded");
  const flat = unfold(out);
  items.forEach((it) => {
    assert.ok(flat.includes("SUMMARY:" + it.title + "\r\n"));
    assert.ok(flat.includes("DESCRIPTION:" + it.url + "\r\n"));
  });
});

test("DTEND rolls over month-end, leap day and year-end", () => {
  const cases = [
    ["2027-01-31", "20270131", "20270201"],
    ["2027-02-28", "20270228", "20270301"],
    ["2028-02-29", "20280229", "20280301"],
    ["2027-12-31", "20271231", "20280101"],
    ["2028-12-31", "20281231", "20290101"],
    ["2027-04-30", "20270430", "20270501"],
  ];
  cases.forEach(([iso, start, end]) => {
    const out = ics.build([item({ date: new Date(iso) })], STAMP);
    assert.match(out, new RegExp("DTSTART;VALUE=DATE:" + start + "\\r\\nDTEND;VALUE=DATE:" + end), iso);
  });
});

test("missing or invalid dates are skipped; build does not throw", () => {
  const bad = [undefined, null, "", "nope", "2027-13-40", new Date("invalid"), NaN, {}];
  bad.forEach((date) => {
    assert.doesNotThrow(() => ics.build([item({ date })], STAMP), String(date));
    const out = ics.build([item({ date })], STAMP);
    assert.doesNotMatch(out, /BEGIN:VEVENT/);
    assert.match(out, /^BEGIN:VCALENDAR\r\n/);
    assert.match(out, /END:VCALENDAR\r\n$/);
  });
  const mixed = ics.build([
    item({ id: "skip", date: "nope", title: "bad" }),
    item({ id: "keep", date: new Date("2027-12-31"), title: "good" }),
    null,
    item({ id: "also", date: undefined, title: "missing" }),
  ], STAMP);
  assert.strictEqual((mixed.match(/BEGIN:VEVENT/g) || []).length, 1);
  assert.match(mixed, /UID:keep-20271231@zairyu-navi-lite/);
  assert.doesNotMatch(mixed, /UID:skip-/);
  assert.match(mixed, /SUMMARY:good/);
});

test("UID sanitizes control characters, CR and LF so they cannot break the UID line", () => {
  const out = ics.build([item({ id: "ok\r\nUID:evil\nBEGIN:VEVENT\x00\x1f\x7fid" })], STAMP);
  lines(out).forEach((l) => assert.ok(!l.includes("\r") && !l.includes("\n")));
  const flat = unfold(out);
  const uid = (flat.match(/^UID:(.*)$/m) || [])[1];
  assert.ok(uid, "UID line missing");
  assert.ok(!/[\u0000-\u001F\u007F]/.test(uid), uid);
  assert.match(uid, /^okUID:evilBEGIN:VEVENTid-20270131@zairyu-navi-lite$/);
  assert.strictEqual((flat.match(/^UID:/gm) || []).length, 1);
  assert.strictEqual((flat.match(/^BEGIN:VEVENT$/gm) || []).length, 1);
  // null / undefined id still produce a single UID line
  [null, undefined].forEach((id) => {
    const one = unfold(ics.build([item({ id })], STAMP));
    assert.match(one, /^UID:-20270131@zairyu-navi-lite$/m);
  });
});
