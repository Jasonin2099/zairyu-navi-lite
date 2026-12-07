const test = require("node:test"), assert = require("node:assert");
const validate = require("../scripts/validate.js"), P = require("../data.js"), ics = require("../ics.js");
test("data.js passes validation", () => assert.deepStrictEqual(validate(P), []));
test("validator catches a non-official source", () => {
  const bad = JSON.parse(JSON.stringify(P.slice(0, 1))); bad[0].src = ["https://example.com/"];
  assert.ok(validate(bad).some((e) => e.includes("non-official")));
});
test("renewal opens 3 months before expiry", () => assert.strictEqual(P.find((p) => p.id === "renewal").opensMonthsBefore, 3));
test("14-day notifications", () => ["school-notice", "contract-notice", "address"].forEach((id) => assert.strictEqual(P.find((p) => p.id === id).dueDays, 14)));
test("ics output is well-formed and escapes text", () => {
  const out = ics.build([{ id: "a", date: new Date("2027-01-31"), title: "x, y", url: "u" }], "20261026T000000Z");
  assert.match(out, /^BEGIN:VCALENDAR\r\n/); assert.match(out, /DTSTART;VALUE=DATE:20270131/);
  assert.match(out, /DTEND;VALUE=DATE:20270201/); assert.match(out, /SUMMARY:x\\, y/); assert.match(out, /END:VCALENDAR\r\n$/);
});
test("ics all-day event ends the next day even across a DST change", () => {
  // 2027-03-14 is the US DST switch; with local setDate() DTEND came out as the same day in America/*
  const out = ics.build([{ id: "a", date: new Date("2027-03-14"), title: "t", url: "u" }], "20261026T000000Z");
  assert.match(out, /DTSTART;VALUE=DATE:20270314\r\nDTEND;VALUE=DATE:20270315/);
});
test("every fee amount cites the 2026-10-01 fee revision page", () => {
  P.forEach((p) => {
    const text = JSON.stringify([p.summary, p.notes]);
    if (/円|日元|¥/.test(text)) assert.ok(p.src.some((u) => u.endsWith("/01_00644.html")), p.id + " mentions a fee without the fee source");
  });
});
test("every online fee amount cites the ISA online fee page", () => {
  let n = 0;
  P.forEach((p) => {
    const text = JSON.stringify([p.summary, p.notes]);
    if (/(オンライン|在线|online) [\d,]+(円|日元)|¥[\d,]+ online/.test(text)) {
      n++;
      assert.ok(p.src.some((u) => u.endsWith("/isa/11_00107.html")), p.id + " quotes an online fee without the online fee page");
    }
  });
  assert.ok(n >= 3);
});
test("every specified residence card note cites the ISA tokutei page", () => {
  let n = 0;
  P.forEach((p) => {
    const text = JSON.stringify([p.summary, p.notes]);
    if (/特定在留|specified residence card/.test(text)) {
      n++;
      assert.ok(p.src.some((u) => u.endsWith("/isa/tokutei.html")), p.id + " mentions the card without its source");
    }
  });
  assert.ok(n >= 1);
});
const fs = require("node:fs"), path = require("node:path");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
test("one 'last checked' date: data.js, README and the page footer agree", () => {
  assert.match(P.checked, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(read("data.js"), new RegExp("// Last checked: " + P.checked));
  assert.match(read("README.md"), new RegExp("Content last checked: " + P.checked));
  // the footer text takes the date from data.js instead of hard-coding it
  const app = read("app.js");
  assert.strictEqual((app.match(/disc:"[^"]*\{d\}"/g) || []).length, 3);
  assert.doesNotMatch(app, /\d{4}-\d{2}-\d{2}/);
});
test("every form control in index.html has an accessible name", () => {
  const html = read("index.html"), app = read("app.js");
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  const forIds = new Set([...html.matchAll(/<label[^>]*\bfor="([^"]+)"/g)].map((m) => m[1]));
  const controls = [...html.matchAll(/<(input|select)\b[^>]*>/g)].map((m) => ({ tag: m[0], at: m.index }));
  assert.ok(controls.length >= 7);
  controls.forEach(({ tag, at }) => {
    const id = (tag.match(/\bid="([^"]+)"/) || [])[1];
    const by = (tag.match(/aria-labelledby="([^"]+)"/) || [])[1];
    const a = (tag.match(/data-a="([^"]+)"/) || [])[1];
    const open = html.lastIndexOf("<label", at), close = html.lastIndexOf("</label>", at);
    const wrapped = open > close;
    const ok = (id && forIds.has(id)) || (by && ids.has(by)) || wrapped || (a && (app.match(new RegExp("[,{]" + a + ':"[^"]+"', "g")) || []).length === 3);
    assert.ok(ok, "no accessible name: " + tag);
  });
});
test("ics lines are folded at 75 octets (RFC 5545 3.1) without splitting characters", () => {
  const unfold = (s) => s.replace(/\r\n /g, "");
  const items = P.map((p) => ({ id: p.id, date: new Date("2027-01-31"), title: "申請開始: " + p.name.ja + " / " + p.name.en, url: p.src[0] }));
  const out = ics.build(items, "20261026T000000Z");
  out.split("\r\n").forEach((l) => assert.ok(Buffer.byteLength(l) <= 75, l));
  assert.ok(!out.includes("\uFFFD"));
  assert.ok(/\r\n /.test(out), "long lines were folded");
  const flat = unfold(out);
  items.forEach((it) => { assert.ok(flat.includes("SUMMARY:" + it.title.replace(/[\\;,]/g, (c) => "\\" + c) + "\r\n")); assert.ok(flat.includes("DESCRIPTION:" + it.url + "\r\n")); });
  assert.strictEqual(ics.fold("a".repeat(75)), "a".repeat(75));
  assert.strictEqual(ics.fold("a".repeat(76)), "a".repeat(75) + "\r\n a");
  assert.strictEqual(ics.fold("あ".repeat(26)), "あ".repeat(25) + "\r\n あ");
});
test("app.js only touches localStorage inside try (blocked storage must not stop the page)", () => {
  const app = read("app.js");
  const hits = [...app.matchAll(/localStorage\./g)];
  assert.ok(hits.length >= 2);
  hits.forEach((m) => { const line = app.slice(app.lastIndexOf("\n", m.index) + 1, m.index); assert.match(line, /try\{[^}]*$/, "unguarded localStorage at " + m.index); });
});
test("the page title follows the chosen language", () => {
  // the <title> is Japanese in the HTML; render() must replace it (tab, bookmarks, print header)
  assert.match(read("app.js"), /document\.title=t\.title/);
  ["ja", "zh", "en"].forEach((l) => assert.ok(/title:"[^"]+"/.test(read("app.js").split(l + ":{")[1]), l));
});
test("printing shows the expiry date instead of an empty field", () => {
  const html = read("index.html"), css = read("style.css"), app = read("app.js");
  const print = css.slice(css.indexOf("@media print"));
  assert.match(print, /input\[type=date\][^{]*\{display:none/); // date fields are hidden in print…
  assert.match(html, /id="expcard"[^]*?id="exp"[^]*?id="expv"/); // …so the card carries a print-only copy
  assert.match(css, /^\.pv\{display:none\}/m);
  assert.match(print, /\.pv\{display:block/);
  assert.match(print, /#expcard\.empty\{display:none\}/);
  assert.match(app, /\$\("#expv"\)\.textContent=exp\?fmt\(exp\):""/);
});
