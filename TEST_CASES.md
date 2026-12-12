# Test cases: Readiness Timeline prototype v1

Technical verification only, with **fictional inputs**. These are software checks, not customer
research, and passing them does **not** prove the riskiest assumption (that students can estimate
fund-availability dates). That needs real users.

**How these ran.** The readiness engine (`compute()` in `app.js`) was exercised headless in Node.js
(36 assertions). The full UI (`index.html` + `app.js`) was driven in a headless Chromium browser via
Playwright and in jsdom under a GitHub-Pages-style subpath URL (25 assertions), checking navigation,
rendering, the revise-estimate loop, validation, reset and the absence of console errors. All
assertions passed on the version delivered. Money is stored in **integer cents**; dates are compared
as whole days, so there are no rounding or time-zone errors.

Reference scenario (fictional, from the Founder Circle 6 sketch): reference date **2 Oct 2026**;
deposit €1,100 + first rent €550 due **6 Oct**, health insurance €120 due **16 Oct**; usable **€820**,
protected buffer **€200** (so **€620** available for bills); expected transfer **€1,400**, estimated
usable **9 Oct**.

| # | Scenario | Input | Expected result | Actual | Status |
|---|----------|-------|-----------------|--------|--------|
| 1 | Sufficient usable funds | Usable €2,000, one payment €500 | On track, shortfall €0 | On track, €0 | **Pass** |
| 2 | Insufficient usable funds | Usable €300, payment €500 | At risk, short €200 | At risk, €200 | **Pass** |
| 3 | Incoming funds **before** deadline, **confirmed** | Usable €0, payment €500 due 20 Oct, transfer €500 confirmed usable 10 Oct | On track (reliable) | On track | **Pass** |
| 3b | Same, but **estimated** | as above, status estimated | Conditional, not on track | Conditional | **Pass** |
| 4 | Incoming funds **after** deadline | Payment due 10 Oct, transfer usable 20 Oct | At risk, short €500 | At risk, €500 | **Pass** |
| 5 | Incoming funds **same day**, within-day timing uncertain | Payment due 10 Oct, transfer usable 10 Oct (estimated) | Conditional (may not clear in time) | Conditional | **Pass** |
| 5b | Same day but **confirmed** date | transfer confirmed usable 10 Oct | Conditional (within-day still uncertain) | Conditional | **Pass** |
| 6 | **Unknown** availability | Payment €500, transfer amount set, availability "unknown" | At risk; expected money not counted | At risk, no dependency | **Pass** |
| 7 | Change estimate **before → after** the deadline | Transfer estimate 10 Oct → 20 Oct (due 15 Oct) | Conditional → At risk | Conditional → At risk | **Pass** |
| 8 | Change estimate **after → before** the deadline | Reverse of #7 | At risk → Conditional | At risk → Conditional | **Pass** |
| 9 | Multiple obligations compete for the same funds | Two €1,000 payments (5 Oct, 20 Oct), transfer €1,200 confirmed 10 Oct | First at risk (short €1,000); transfer settles that debt first, second short €800 | First €1,000, second €800 | **Pass** |
| 10 | Protected living buffer preserved | Usable €600, buffer €200, payment €500 | Available for bills €400; at risk short €100 (buffer untouched) | €400; short €100 | **Pass** |
| 11 | Unresolved earlier obligation carried forward | Reference scenario | Insurance (16 Oct) stays **conditional**, not a false "on track", because it leans on the estimated transfer after housing is still unpaid | Conditional | **Pass** |
| 12 | Planned ≠ forecast-covered ≠ paid | Reference scenario | App never marks a payment "paid"; "conditional" is shown distinctly from "on track" | Three distinct states rendered | **Pass** |
| 13 | Invalid / missing inputs | Blank or non-numeric amount, missing date | Row ignored in forecast; navigation blocked with a clear message; bad input flagged | Validation messages shown, nav blocked | **Pass** |
| 14 | Reset demonstration state | Click *Start blank* / *Load sample* | Blank → one empty row, no forecast; Sample → reference scenario restored | Both correct | **Pass** |
| 15 | Application navigation | Steps 1→2→3→4, back, step chips, browser hash | Correct screen shown/hidden; focus moves; `#s1…#s4` hash set | Works, no errors | **Pass** |
| 16 | GitHub-Pages-style repository subpath | Load from `…github.io/readiness-timeline/` | All assets load via relative paths; no backend needed | Loads and runs | **Pass** |

**Corrections made during verification.** An earlier engine version treated a **same-day** expected
date as either safely available or hard-failed. It was changed so that same-day availability is
reported as **conditional** (within-day timing uncertain), which prevents a falsely reassuring "on
track". No other defects were found; all affected cases were re-run after the fix and pass.

**Not executed here (needs people, not tools):** whether a real student can produce a realistic
availability date (the riskiest assumption); task success, time and hesitations in a think-aloud test;
any claim of real-user validation. See `supporting-materials/assumption-test-card.md`.
