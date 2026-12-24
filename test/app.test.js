const test = require("node:test"), assert = require("node:assert");
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const P = require("../data.js"), dates = require("../dates.js");
const by = (id) => P.find((p) => p.id === id);
const f = (x) => (x ? dates.fmt(x) : x);

// app.js is a browser IIFE; load it with a tiny DOM so timing() / active() can be called from Node.
function load(state) {
  const store = { "zl-state": state == null ? "{}" : JSON.stringify(state) };
  const el = () => ({ textContent: "", value: "", checked: false, dataset: {}, classList: { toggle() {} }, setAttribute() {}, innerHTML: "", addEventListener() {} });
  const els = {};
  const $ = (s) => (els[s] ||= el());
  const lists = {
    "[data-sc]": ["grad", "job", "move", "trip"].map((sc) => Object.assign(el(), { dataset: { sc } })),
    "[data-d]": ["grad", "quit", "move", "out", "back"].map((d) => Object.assign(el(), { dataset: { d } })),
  };
  const window = { print() {} };
  const ctx = {
    window, document: { documentElement: {}, title: "", querySelector: $, querySelectorAll: (s) => lists[s] || [], addEventListener() {} },
    localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } },
    navigator: { language: "ja" }, PROCEDURES: P, ZLdates: dates, console, alert() {}, setTimeout,
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8"), ctx);
  return window.ZL;
}

const ZL = load();
const ids = () => ZL.active().map((p) => p.id);

test("timing: renewal opens 3 months before expiry (month-end clamps)", () => {
  const exp = dates.parse("2027-05-31"), r = ZL.timing(by("renewal"), exp, {});
  assert.strictEqual(f(r.from), "2027-02-28");
  assert.strictEqual(f(r.due), "2027-05-31");
  const noExp = ZL.timing(by("renewal"), null, {}), noDue = ZL.timing(by("parttime"), exp, {});
  assert.strictEqual(noExp.from, undefined); assert.strictEqual(noExp.due, undefined);
  assert.strictEqual(noDue.from, undefined); assert.strictEqual(noDue.due, undefined);
});
test("timing: 14-day notifications from the scenario date", () => {
  const exp = dates.parse("2027-05-31");
  assert.strictEqual(f(ZL.timing(by("school-notice"), exp, { grad: "2027-03-20" }).due), "2027-04-03");
  assert.strictEqual(f(ZL.timing(by("contract-notice"), exp, { quit: "2027-03-20" }).due), "2027-04-03");
  assert.strictEqual(f(ZL.timing(by("address"), exp, { move: "2026-12-25" }).due), "2027-01-08");
  assert.strictEqual(f(ZL.timing(by("change-job"), exp, {}).due), "2027-05-31");
});
test("timing: special-reentry is 12 months after departure, clamped to expiry", () => {
  const trip = by("special-reentry");
  assert.strictEqual(f(ZL.timing(trip, dates.parse("2028-12-01"), { out: "2026-12-01" }).due), "2027-12-01");
  assert.strictEqual(f(ZL.timing(trip, dates.parse("2027-06-01"), { out: "2026-12-01" }).due), "2027-06-01");
});
test("timing: missing or impossible scenario dates yield no due date", () => {
  const exp = dates.parse("2027-05-31"), school = by("school-notice"), trip = by("special-reentry");
  [{}, { grad: "" }, { grad: "nope" }, { grad: "2027-02-30" }, { grad: "2027-04-31" }, { grad: "2027-02-29" }].forEach((d) =>
    assert.strictEqual(ZL.timing(school, exp, d).due, undefined, JSON.stringify(d)));
  assert.strictEqual(ZL.timing(trip, exp, {}).due, undefined);
  assert.strictEqual(ZL.timing(trip, exp, { out: "2027-02-30" }).due, undefined);
  assert.strictEqual(ZL.timing(by("change-job"), null, {}).due, null);
});
test("active: base items always; scenarios and graduation plans filter the rest", () => {
  ZL.state.sc = {}; ZL.state.plan = undefined;
  assert.deepStrictEqual(ids(), ["renewal", "parttime"]);
  ZL.state.sc = { grad: true };
  assert.deepStrictEqual(ids(), ["renewal", "parttime", "school-notice", "change-job"]); // default plan is job
  ZL.state.plan = "hunt";
  assert.deepStrictEqual(ids(), ["renewal", "parttime", "school-notice", "jobhunt"]);
  ZL.state.plan = "home";
  assert.deepStrictEqual(ids(), ["renewal", "parttime", "school-notice", "go-home"]);
  ZL.state.sc = { job: true, move: true, trip: true }; ZL.state.plan = "job";
  assert.deepStrictEqual(ids(), ["renewal", "parttime", "contract-notice", "address", "special-reentry"]);
  ZL.state.sc = { grad: true, job: true, move: true, trip: true }; ZL.state.plan = "hunt";
  assert.deepStrictEqual(ids(), ["renewal", "parttime", "school-notice", "jobhunt", "contract-notice", "address", "special-reentry"]);
});
test("invalid persisted plan or impossible dates do not throw", () => {
  const badPlan = load({ exp: "2027-05-31", plan: "foo", sc: { grad: true }, d: { grad: "2027-03-20" } });
  assert.ok(badPlan.active().some((p) => p.id === "school-notice"));
  const badExp = load({ exp: "2027-02-30" });
  assert.strictEqual(badExp.D(badExp.state.exp), null);
  const badGrad = load({ exp: "2027-05-31", sc: { grad: true }, d: { grad: "2027-02-30" }, plan: "job" });
  assert.strictEqual(badGrad.timing(by("school-notice"), badGrad.D(badGrad.state.exp), badGrad.state.d).due, undefined);
});
test("array values in localStorage sc / d / ck recover as objects without throwing", () => {
  const cases = [
    { sc: [], d: {}, ck: {} },
    { sc: {}, d: [], ck: {} },
    { sc: {}, d: {}, ck: [] },
    { sc: ["grad"], d: ["2027-03-20"], ck: ["renewal:0"] },
    { exp: "2027-05-31", sc: [], d: [], ck: [] },
  ];
  cases.forEach((state) => {
    let Z;
    assert.doesNotThrow(() => { Z = load(state); }, JSON.stringify(state));
    ["sc", "d", "ck"].forEach((k) => {
      assert.strictEqual(Array.isArray(Z.state[k]), false, k + " still an array for " + JSON.stringify(state));
      assert.strictEqual(typeof Z.state[k], "object");
      assert.ok(Z.state[k] && !Array.isArray(Z.state[k]));
    });
    assert.deepStrictEqual(Z.active().map((p) => p.id), ["renewal", "parttime"]);
  });
});
test("ics download uses text/calendar;charset=utf-8 and source hrefs are escaped", () => {
  const app = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
  assert.match(app, /text\/calendar;charset=utf-8/);
  assert.match(app, /href="'\+esc\(u\)\+'/);
  assert.match(app, /Array\.isArray\(S\[k\]\)/);
});
