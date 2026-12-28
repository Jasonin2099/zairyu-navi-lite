#!/usr/bin/env node
// Validates data.js: required fields, all three languages, official ISA source URLs, sane timing fields.
var P = require("../data.js");
var dates = require("../dates.js");
var LANGS = ["ja", "zh", "en"], SC = ["base", "grad", "job", "move", "trip"];
var DUE_FROM = ["expiry", "grad", "quit", "move", "out"], PLANS = ["job", "hunt", "home"];
var USER_DATES = ["grad", "quit", "move", "out"];
function isPosInt(n) { return typeof n === "number" && n === Math.floor(n) && n > 0; }
function isNonEmptyString(s) { return typeof s === "string" && s.trim() !== ""; }
function officialSrc(u) {
  if (typeof u !== "string" || /\s/.test(u)) return false;
  try {
    var parsed = new URL(u);
    return parsed.protocol === "https:" && parsed.hostname === "www.moj.go.jp" && parsed.pathname.indexOf("/isa/") === 0;
  } catch (e) { return false; }
}
function checkLangField(e, at, p, f, kind) {
  LANGS.forEach(function (l) {
    if (!p[f] || p[f][l] == null) { e.push(at + ": " + f + "." + l + " missing"); return; }
    var v = p[f][l];
    if (kind === "string") {
      if (!isNonEmptyString(v)) e.push(at + ": " + f + "." + l + " must be a non-empty string");
    } else if (!Array.isArray(v)) {
      e.push(at + ": " + f + "." + l + " must be an array");
    } else {
      v.forEach(function (item, i) {
        if (!isNonEmptyString(item)) e.push(at + ": " + f + "." + l + "[" + i + "] must be a non-empty string");
      });
    }
  });
  if (kind === "array" && p[f] && Array.isArray(p[f].ja)) {
    LANGS.forEach(function (l) {
      if (Array.isArray(p[f][l]) && p[f][l].length !== p[f].ja.length) e.push(at + ": " + f + "." + l + " length differs from ja");
    });
  }
}
function validate(list) {
  var e = [], ids = Object.create(null);
  if (!Array.isArray(list)) return ["procedures list is not an array"];
  if (list.checked != null && !dates.parse(list.checked)) e.push("checked: not a real calendar date");
  list.forEach(function (p, i) {
    if (!p || typeof p !== "object" || Array.isArray(p)) { e.push("#" + i + ": not an object"); return; }
    var at = (typeof p.id === "string" && p.id) ? p.id : "#" + i;
    if (typeof p.id !== "string" || !p.id) e.push(at + ": missing id");
    else if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.id)) e.push(at + ": bad id");
    else if (ids[p.id]) e.push(at + ": duplicate id");
    if (typeof p.id === "string" && p.id) ids[p.id] = 1;
    if (SC.indexOf(p.scenario) < 0) e.push(at + ": bad scenario");
    checkLangField(e, at, p, "name", "string");
    checkLangField(e, at, p, "summary", "string");
    checkLangField(e, at, p, "notes", "array");
    checkLangField(e, at, p, "docs", "array");
    if (!Array.isArray(p.src) || !p.src.length) e.push(at + ": no source");
    else p.src.forEach(function (u) { if (!officialSrc(u)) e.push(at + ": non-official source " + u); });
    if (p.opensMonthsBefore != null && !isPosInt(p.opensMonthsBefore)) e.push(at + ": bad opensMonthsBefore");
    if (p.dueDays != null && !isPosInt(p.dueDays)) e.push(at + ": bad dueDays");
    if (p.dueMonths != null && !isPosInt(p.dueMonths)) e.push(at + ": bad dueMonths");
    if (p.dueDays != null && p.dueMonths != null) e.push(at + ": dueDays and dueMonths both set");
    if (p.dueFrom != null && DUE_FROM.indexOf(p.dueFrom) < 0) e.push(at + ": bad dueFrom");
    if (p.plan != null && PLANS.indexOf(p.plan) < 0) e.push(at + ": bad plan");
    if (p.scenario !== "base" && !p.dueFrom) e.push(at + ": scenario item without dueFrom");
    if (USER_DATES.indexOf(p.dueFrom) >= 0 && p.dueDays == null && p.dueMonths == null)
      e.push(at + ": dueFrom needs dueDays or dueMonths");
  });
  return e;
}
if (require.main === module) {
  var errs = validate(P);
  if (P.checked == null) errs.push("checked: missing");
  if (errs.length) { console.error(errs.join("\n")); process.exit(1); }
  console.log("data.js OK: " + P.length + " procedures");
}
module.exports = validate;
