# Changelog

## Unreleased
- Hardened `.ics` export: `escTxt` treats `null` / `undefined` as empty and turns CR / CRLF into escaped newlines; invalid dates are skipped instead of throwing; event UIDs drop control characters. Restored localStorage `sc` / `d` / `ck` arrays are reset to objects. `.ics` downloads use `text/calendar;charset=utf-8`; source links escape `href`. Added unit tests.
- Fixed: `parse()` accepted impossible calendar dates such as `2027-02-30` and rolled them over to a real date; it now returns `null` unless the UTC year/month/day round-trip to the same string. Added unit tests for `timing()` and `active()`.
- The browser tab / bookmark / print header title stayed Japanese after switching to 中文 or English; it now follows the chosen language
- Printing: the expiry-date field was hidden in print, leaving an empty "Period of stay ends on" card; the printout now shows the date itself (and drops the card when no date is entered)
- Re-checked every fact and source URL against the ISA pages (2026-12-05). Changes from that check:
  - Online fees now cite the page that actually lists them (ISA 11_00107: online fee amounts and convenience-store / bank payment) and all say "+ ¥330 payment fee"; a test keeps any quoted online fee tied to that page
  - Specified residence card: renewal and change-of-status notes give the fee — free in principle when switching from a card issued by 13 June 2026, ¥1,900 (ISA) + ¥600 / ¥800 (J-LIS) from a regular card issued on or after 14 June 2026 (ISA tokutei page fee table)
  - Job hunting after graduation: "up to 1 year" is now "normally 1 year", with a note on the second year that is possible only through a local government's job-hunting support program (ISA nyukan_nyukan84)
  - Part-time work: no longer says the permission is on the back of the card; new-style cards from 14 June 2026 still show it, but the layout changed (ISA tokutei Q3-1 / Q4-2)
- Specified residence card (特定在留カード, residence card and My Number card in one, since 2026-06-14): renewal, change of status and address items now say it is optional, can be asked for with a counter application or the address notification (not online), takes about 2 weeks, ends the old My Number card's e-certificate about a week before, and that its My Number function ends on the original expiry during the special period; source: ISA tokutei page
- Re-checked every fact and source URL against the ISA pages (2026-11-22). The footer used to say "checked 2026-10-24" even after the fee update; it now reads the date from `data.js` (`PROCEDURES.checked`), and a test keeps data.js, README and the footer in sync
- Accessibility: the date fields under each plan and the after-graduation select now have accessible names (screen readers announced them as unlabeled); language buttons expose `aria-pressed`
- Fixed: the page stayed blank when the browser blocks site data (localStorage throws) or the saved state was broken JSON; it now works and simply doesn't remember entries in that case
- `.ics` export: lines longer than 75 octets (official URLs, Japanese titles at 3 bytes a character) are now folded as RFC 5545 asks, without splitting a character

## 0.2.2 — 2026-11-20
- Fees: renewal and change-of-status items now show the fees in force since 2026-10-01 (counter and online), the old-fee rule for applications received by 30 Sep 2026, and the new online payment method; each links the ISA fee revision page
- Test: any item that quotes a fee must cite the fee revision page

## 0.2.1 — 2026-10-27
- Fixed: a renewal window for an expiry on the 31st opened on the 3rd of the month instead of the last day of the month 3 months earlier (05-31 → 02-28)
- Fixed: "days left" was one too high between midnight and 09:00 in Japan
- Fixed: `.ics` events on a US DST change day ended on the same day
- Date maths moved to `dates.js` (UTC calendar dates, month-end clamping) with tests
- `npm test` works on Node 22+; GitHub Actions runs it on Node 18–24 in two time zones

## 0.2.0 — 2026-10-26
- Added scenarios: graduation (employment / job hunting / going home), job change, moving, special re-entry
- Document lists per procedure with checklist saved in localStorage
- Timeline sorted by deadline; .ics calendar export; print stylesheet
- Data validation script and tests (`npm test`)

## 0.1.0 — 2026-10-26
- Initial release: period-of-stay renewal and part-time work permission, ja/zh/en
