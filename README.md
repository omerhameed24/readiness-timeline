# Readiness Timeline: prototype v1

An educational Design Thinking prototype (module *Design Thinking: From Opportunity to App*, INB-M).
It helps a newly arrived international Master's student in Germany see, **before each settling-in
payment is due**, whether their money will be usable in time, and it makes the **uncertainty**
of that forecast visible instead of hiding it.

> ⚠️ **Educational prototype. Use fictional data only.** Do not enter real bank details, real
> amounts or any real person's data. There is no backend, no account and no data collection.

## What it does

Four screens lead from the starting point to the moment of value:

1. **My payments**: record each settling-in cost (amount + due date).
2. **My money**: money usable now, a protected living buffer, and money you are still *expecting*;
   you enter **your own estimate** of when that money becomes usable, or mark it **unknown**.
3. **Readiness timeline**: each payment is shown *on track*, *conditional* or *at risk*, with the
   shortfall and the days of lead time. **This is the moment of value.**
4. **Payment detail**: the breakdown, plus a **revise-estimate** control: change the usable date and
   watch the readiness update live.

## The point of the prototype

The riskiest assumption is **not** "can a student read a timeline?" It is **"can a student give a
realistic date for when their own transfer or payout becomes usable?"** (hypothesis **H1**). So the
prototype never supplies that date. The student enters it, flags it *confirmed / estimated / unknown*,
and the forecast **stays conditional** whenever the date is estimated or unknown. Money that is only
expected is never counted as usable, and a payment is never shown as safely covered by money that may
not have arrived.

## Run it locally

No build step and no server are required. Either:

- **Open `index.html` directly** in any modern browser, or
- Serve the folder (useful for testing exactly as GitHub Pages does):

  ```bash
  python3 -m http.server 8000
  # then open http://localhost:8000
  ```

## Demonstration vs. research starting conditions

- **Load sample** (top right) pre-fills a mathematically consistent fictional scenario. Use this for
  the live demo.
- **Start blank** clears everything so a participant can enter their **own** estimate without being
  led to an answer. Use this for a think-aloud or estimation test. The expected-money date is left
  empty on purpose.

## Files

| File | Purpose |
|------|---------|
| `index.html` | Markup for the four screens and the step indicator. |
| `styles.css` | All styling. Responsive; status shown by **text and colour**, not colour alone. |
| `app.js` | In-memory state + the readiness engine (integer-cent money, date-safe comparisons). No dependencies. |
| `.nojekyll` | Tells GitHub Pages to serve the files as-is. |
| `DEPLOYMENT.md` | Step-by-step GitHub Pages deployment (two methods) + troubleshooting. |
| `TEST_CASES.md` | The financial/functional test scenarios and their actual results. |

## Scope: what is real, faked or omitted

**Real (works from your inputs):** navigation; editable payments and funds; the confirmed/estimated/
unknown mechanism; all readiness, shortfall and lead-time calculations; conditional coverage; the
revise-and-recalculate loop; reset.

**Faked or omitted (deliberately, outside the core flow):** no accounts or authentication; no real
bank or open-banking connection; no payment execution; no backend, server or API (static files, state
lives in memory only and is lost on refresh); no notifications; no automated "what should I do" advice;
no money allocation/envelope system. Sample figures are fictional.

## Accessibility & compatibility

Keyboard navigable, labelled form fields, a skip link, visible focus, and status conveyed in text as
well as colour. Works on desktop and mobile widths with no horizontal overflow. Uses only relative
asset paths, so it runs correctly from a GitHub Pages repository subpath such as
`https://USERNAME.github.io/readiness-timeline/`.

*Planning aid only, not financial advice. All figures are fictional.*
