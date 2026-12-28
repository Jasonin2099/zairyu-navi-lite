const test = require("node:test"), assert = require("node:assert");
const d = require("../dates.js");
const f = (x) => d.fmt(x);

test("parse / fmt round-trip, bad input is null", () => {
  assert.strictEqual(f(d.parse("2027-05-31")), "2027-05-31");
  assert.strictEqual(f(d.parse("2028-02-29")), "2028-02-29"); // leap day
  ["", null, "2027-5-31", "2027-02-30x", "nope"].forEach((s) => assert.strictEqual(d.parse(s), null, s));
});
test("impossible calendar dates are null, not rolled over", () => {
  // Date would turn these into 2027-03-02, 2027-05-01, 2027-03-01, …
  ["2027-02-30", "2027-04-31", "2027-02-29", "2027-13-01", "2027-00-10", "2027-01-00", "2027-01-32"].forEach((s) =>
    assert.strictEqual(d.parse(s), null, s));
});
test("months: month-end clamps instead of spilling into the next month", () => {
  assert.strictEqual(f(d.addMonths(d.parse("2027-05-31"), -3)), "2027-02-28");
  assert.strictEqual(f(d.addMonths(d.parse("2028-05-31"), -3)), "2028-02-29");
  assert.strictEqual(f(d.addMonths(d.parse("2028-02-29"), 12)), "2029-02-28");
  assert.strictEqual(f(d.addMonths(d.parse("2027-01-15"), -3)), "2026-10-15");
  assert.strictEqual(f(d.addMonths(d.parse("2026-11-30"), 3)), "2027-02-28");
});
test("days cross month, year and DST boundaries cleanly", () => {
  assert.strictEqual(f(d.addDays(d.parse("2027-03-20"), 14)), "2027-04-03");
  assert.strictEqual(f(d.addDays(d.parse("2026-12-25"), 14)), "2027-01-08");
  assert.strictEqual(f(d.addDays(d.parse("2027-03-14"), 1)), "2027-03-15"); // US DST starts
  assert.strictEqual(f(d.addDays(d.parse("2026-11-01"), 1)), "2026-11-02"); // US DST ends
});
test("today is the local calendar date", () => {
  const morning = new Date(2026, 9, 27, 7, 30); // 07:30 local
  assert.strictEqual(f(d.today(morning)), "2026-10-27");
  const late = new Date(2026, 9, 27, 23, 59);
  assert.strictEqual(f(d.today(late)), "2026-10-27");
  assert.strictEqual(d.daysBetween(d.today(morning), d.parse("2026-11-10")), 14);
});
test("today follows local getters even when the UTC date differs", () => {
  // 16:30Z is already the next calendar day in Tokyo; 02:00Z is still the previous day in US Pacific.
  ["2026-10-27T16:30:00Z", "2026-10-27T02:00:00Z", "2026-01-01T00:30:00Z", "2026-12-31T23:30:00Z"].forEach((iso) => {
    const instant = new Date(iso);
    const local = instant.getFullYear() + "-" + String(instant.getMonth() + 1).padStart(2, "0") + "-" + String(instant.getDate()).padStart(2, "0");
    assert.strictEqual(f(d.today(instant)), local, iso + " TZ=" + (process.env.TZ || ""));
    assert.strictEqual(d.today(instant).toISOString(), local + "T00:00:00.000Z");
  });
});
test("month-end clamp on 31-day to shorter-month steps, including century leap years", () => {
  assert.strictEqual(f(d.addMonths(d.parse("2027-01-31"), 1)), "2027-02-28");
  assert.strictEqual(f(d.addMonths(d.parse("2028-01-31"), 1)), "2028-02-29");
  assert.strictEqual(f(d.addMonths(d.parse("2000-01-31"), 1)), "2000-02-29"); // 2000 is a leap year
  assert.strictEqual(f(d.addMonths(d.parse("2100-01-31"), 1)), "2100-02-28"); // 2100 is not
  assert.strictEqual(f(d.addMonths(d.parse("2027-03-31"), -1)), "2027-02-28");
  assert.strictEqual(f(d.addMonths(d.parse("2028-03-31"), -1)), "2028-02-29");
  assert.strictEqual(f(d.addMonths(d.parse("2027-03-31"), 1)), "2027-04-30");
  assert.strictEqual(d.parse("2000-02-29") && f(d.parse("2000-02-29")), "2000-02-29");
  assert.strictEqual(d.parse("2100-02-29"), null);
  assert.strictEqual(d.parse("2024-02-29") && f(d.parse("2024-02-29")), "2024-02-29");
});
test("3 months before expiry uses the civil-code corresponding day", () => {
  assert.strictEqual(f(d.addMonths(d.parse("2027-01-31"), -3)), "2026-10-31");
  assert.strictEqual(f(d.addMonths(d.parse("2027-03-31"), -3)), "2026-12-31");
  assert.strictEqual(f(d.addMonths(d.parse("2027-04-30"), -3)), "2027-01-30");
  assert.strictEqual(f(d.addMonths(d.parse("2027-05-30"), -3)), "2027-02-28");
  assert.strictEqual(f(d.addMonths(d.parse("2028-05-30"), -3)), "2028-02-29");
  assert.strictEqual(f(d.addMonths(d.parse("2028-02-29"), -3)), "2027-11-29");
});
test("addDays crosses leap day, year end, and 14-day notice windows", () => {
  assert.strictEqual(f(d.addDays(d.parse("2028-02-28"), 1)), "2028-02-29");
  assert.strictEqual(f(d.addDays(d.parse("2028-02-29"), 1)), "2028-03-01");
  assert.strictEqual(f(d.addDays(d.parse("2027-02-28"), 1)), "2027-03-01");
  assert.strictEqual(f(d.addDays(d.parse("2028-02-20"), 14)), "2028-03-05");
  assert.strictEqual(f(d.addDays(d.parse("2027-12-25"), 14)), "2028-01-08");
  assert.strictEqual(d.daysBetween(d.parse("2028-02-28"), d.parse("2028-03-01")), 2);
  assert.strictEqual(d.daysBetween(d.parse("2027-02-28"), d.parse("2027-03-01")), 1);
  assert.strictEqual(d.daysBetween(d.parse("2027-05-31"), d.parse("2027-05-31")), 0);
});
test("addMonths does not remap years 0-99 onto 1900-1999", () => {
  // Date.UTC(99, …) is 1999; parse() still accepts 0099-01-31 as a real ISO date.
  assert.strictEqual(f(d.parse("0099-01-31")), "0099-01-31");
  assert.strictEqual(f(d.addMonths(d.parse("0099-01-31"), 1)), "0099-02-28");
  assert.strictEqual(f(d.addMonths(d.parse("0096-01-31"), 1)), "0096-02-29"); // 0096 is a leap year
  assert.strictEqual(f(d.addMonths(d.parse("0096-02-29"), 12)), "0097-02-28");
  assert.strictEqual(f(d.addDays(d.parse("0099-01-31"), 1)), "0099-02-01");
  const y99 = new Date(1999, 0, 15, 12, 0, 0);
  y99.setFullYear(99);
  assert.strictEqual(y99.getFullYear(), 99);
  assert.strictEqual(f(d.today(y99)), "0099-01-15");
});
test("addMonths / addDays results stay at UTC midnight", () => {
  [d.addMonths(d.parse("2027-05-31"), -3), d.addDays(d.parse("2028-02-28"), 1), d.today(new Date(2026, 9, 27, 23, 59))].forEach((x) => {
    assert.strictEqual(x.toISOString().slice(10), "T00:00:00.000Z");
  });
});
