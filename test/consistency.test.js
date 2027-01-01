const test = require("node:test"), assert = require("node:assert");
const fs = require("node:fs"), path = require("node:path");
const P = require("../data.js");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const SCENARIO_DATE = { grad: "grad", job: "quit", move: "move", trip: "out" };
const PLANS = ["job", "hunt", "home"];

test("procedure timing fields line up with the scenario date inputs", () => {
  const html = read("index.html");
  const scenarios = new Set([...html.matchAll(/data-sc="([^"]+)"/g)].map((m) => m[1]));
  const dates = new Set([...html.matchAll(/data-d="([^"]+)"/g)].map((m) => m[1]));
  const plans = [...html.matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]);
  assert.deepStrictEqual(plans, PLANS);
  P.forEach((p) => {
    if (p.scenario === "base") {
      assert.ok(!p.dueFrom && !p.plan, p.id + " base item should not use a scenario date or plan");
      return;
    }
    assert.ok(scenarios.has(p.scenario), p.id + " scenario " + p.scenario + " has no checkbox");
    if (p.dueFrom === "expiry") {
      assert.ok(!p.dueDays && !p.dueMonths, p.id + " expiry deadline should not also set dueDays/dueMonths");
    } else {
      assert.strictEqual(p.dueFrom, SCENARIO_DATE[p.scenario], p.id + " dueFrom should be the scenario date");
      assert.ok(dates.has(p.dueFrom), p.id + " dueFrom " + p.dueFrom + " has no date input");
      assert.ok(p.dueDays > 0 || p.dueMonths > 0, p.id + " needs dueDays or dueMonths");
    }
    if (p.plan) {
      assert.strictEqual(p.scenario, "grad", p.id + " plan is only used for graduation");
      assert.ok(PLANS.includes(p.plan), p.id + " unknown plan " + p.plan);
    }
  });
  PLANS.forEach((plan) => assert.ok(P.some((p) => p.scenario === "grad" && p.plan === plan), "no graduation item for plan " + plan));
  assert.ok(P.some((p) => p.id === "special-reentry" && p.dueMonths === 12), "special-reentry id is required by the return-date warning");
  assert.ok(dates.has("back"), "planned-return input missing");
});

test("language buttons declare the language of their labels", () => {
  const html = read("index.html");
  assert.match(html, /<html lang="ja">/);
  assert.match(html, /<button data-l="ja" lang="ja">/);
  assert.match(html, /<button data-l="zh" lang="zh-Hans">/);
  assert.match(html, /<button data-l="en" lang="en">/);
});

test("the procedure timeline is a polite live region", () => {
  assert.match(read("index.html"), /<div id="out" aria-live="polite"><\/div>/);
});

function relLuminance(hex) {
  const n = hex.replace("#", "");
  const rgb = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255);
  const f = (c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
}
function contrast(a, b) {
  const L1 = relLuminance(a), L2 = relLuminance(b);
  const [hi, lo] = L1 > L2 ? [L1, L2] : [L2, L1];
  return (hi + 0.05) / (lo + 0.05);
}

test("primary buttons and completed checklist items meet WCAG AA contrast", () => {
  const css = read("style.css");
  const lightAc = (css.match(/--ac:(#[0-9a-fA-F]{6})/) || [])[1];
  const dark = css.slice(css.indexOf("@media(prefers-color-scheme:dark)"));
  const darkAc = (dark.match(/--ac:(#[0-9a-fA-F]{6})/) || [])[1];
  const darkCard = (dark.match(/--card:(#[0-9a-fA-F]{6})/) || [])[1];
  const darkSub = (dark.match(/--sub:(#[0-9a-fA-F]{6})/) || [])[1];
  const lightSub = (css.match(/--sub:(#[0-9a-fA-F]{6})/) || [])[1];
  const darkBtn = (css.match(/@media\(prefers-color-scheme:dark\)\{\.btn:not\(\.ghost\)\{color:(#[0-9a-fA-F]{6})\}/) || [])[1];
  assert.ok(lightAc && darkAc && darkBtn, "expected accent and dark-mode button colours");
  assert.ok(contrast("#ffffff", lightAc) >= 4.5, "light primary button " + contrast("#ffffff", lightAc).toFixed(2));
  assert.ok(contrast(darkBtn, darkAc) >= 4.5, "dark primary button " + contrast(darkBtn, darkAc).toFixed(2));
  assert.doesNotMatch(css, /\.done\{[^}]*opacity:\s*\.?\d/);
  assert.ok(contrast(lightSub, "#ffffff") >= 4.5, "completed item light");
  assert.ok(contrast(darkSub, darkCard) >= 4.5, "completed item dark");
});

test("GitHub Actions uses Node 24 runtimes for checkout and setup-node", () => {
  const yml = read(".github/workflows/test.yml");
  assert.match(yml, /actions\/checkout@v[5-9]/);
  assert.match(yml, /actions\/setup-node@v[5-9]/);
  assert.doesNotMatch(yml, /actions\/checkout@v4/);
  assert.doesNotMatch(yml, /actions\/setup-node@v4/);
});
