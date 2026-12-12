/* ============================================================================
   Readiness Timeline: prototype v1  (Design Thinking, INB-M)
   Vanilla JS. No backend, no storage, no dependencies. In-memory state only.

   What it tests (the riskiest assumption, H1): whether a newly arrived student
   can give a realistic date for when their own expected money becomes USABLE.
   The forecast therefore stays CONDITIONAL whenever that date is only estimated
   or unknown, and never shows an obligation as safely covered by money that may
   not be available on the day.

   Money is handled in integer cents to avoid floating-point rounding.
   Dates are handled as plain YYYY-MM-DD strings compared lexically / by day
   count, so there are no time-zone surprises.
============================================================================ */
(function () {
  "use strict";

  /* ----------------------------- State ----------------------------------- */
  var state = null;        // { referenceDate, payments[], usableCents, bufferCents, expected[] }
  var selectedDueDate = null; // which obligation (a due date) is open on screen 4
  var uid = 1;
  function nextId() { return "x" + (uid++); }

  var SCREENS = ["s1", "s2", "s3", "s4"];
  var current = "s1";

  /* ------------------------- Money / date helpers ------------------------ */
  // Parse a user-typed euro amount to integer cents. Returns null if invalid.
  function toCents(value) {
    if (value === null || value === undefined) return null;
    var s = String(value).trim().replace(",", ".");
    if (s === "") return null;
    if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
    var parts = s.split(".");
    var euros = parseInt(parts[0], 10);
    var cents = parts[1] ? parseInt((parts[1] + "00").slice(0, 2), 10) : 0;
    return euros * 100 + cents;
  }
  function euro(cents) {
    var sign = cents < 0 ? "-" : "";
    var abs = Math.abs(cents);
    var e = Math.floor(abs / 100);
    var c = abs % 100;
    var withSep = e.toLocaleString("en-GB");
    return sign + "€" + withSep + "." + (c < 10 ? "0" + c : c);
  }
  function euroNoCents(cents) {
    // integer-euro display when cents are zero, else full
    return (cents % 100 === 0) ? "€" + Math.round(cents / 100).toLocaleString("en-GB") : euro(cents);
  }

  function isValidDate(s) { return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + "T00:00:00")); }
  function dayNumber(s) { return Math.round(Date.parse(s + "T00:00:00") / 86400000); }
  function daysBetween(a, b) { return dayNumber(b) - dayNumber(a); } // b - a in days
  function fmtDate(s) {
    if (!isValidDate(s)) return "not set";
    var d = new Date(s + "T00:00:00");
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  }
  function fmtDateLong(s) {
    if (!isValidDate(s)) return "not set";
    var d = new Date(s + "T00:00:00");
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  }

  /* ------------------------------ Seeds ---------------------------------- */
  // Fictional sample, consistent with the Founder Circle 6 sketch and figures.
  function sampleState() {
    return {
      referenceDate: "2026-10-02",
      usableCents: 82000,   // €820
      bufferCents: 20000,   // €200
      payments: [
        { id: nextId(), name: "Rental deposit", amountCents: 110000, dueDate: "2026-10-06" },
        { id: nextId(), name: "First rent",     amountCents: 55000,  dueDate: "2026-10-06" },
        { id: nextId(), name: "Health insurance", amountCents: 12000, dueDate: "2026-10-16" }
      ],
      expected: [
        { id: nextId(), label: "Transfer from home", amountCents: 140000, availDate: "2026-10-09", availStatus: "estimated" }
      ]
    };
  }
  function blankState() {
    return {
      referenceDate: todayISO(),
      usableCents: null,
      bufferCents: null,
      payments: [ { id: nextId(), name: "", amountCents: null, dueDate: "" } ],
      expected: [ { id: nextId(), label: "Transfer / blocked-account payout", amountCents: null, availDate: "", availStatus: "estimated" } ]
    };
  }
  function todayISO() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }

  /* =======================================================================
     CORE ENGINE: compute readiness per obligation.
     Obligations = payments grouped by due date (same-day payments are one
     obligation, matching how they must actually be met together).
     ======================================================================= */
  function compute() {
    var ref = state.referenceDate;
    var usable = state.usableCents || 0;
    var buffer = state.bufferCents || 0;
    // Money available for bills today (buffer is protected and never spent on bills).
    var availableForBills = usable - buffer;

    // Group payments by due date.
    var groups = {};
    state.payments.forEach(function (p) {
      if (p.amountCents === null || !isValidDate(p.dueDate)) return; // skip incomplete rows
      if (!groups[p.dueDate]) groups[p.dueDate] = { dueDate: p.dueDate, amountCents: 0, items: [] };
      groups[p.dueDate].amountCents += p.amountCents;
      groups[p.dueDate].items.push(p);
    });
    var obligations = Object.keys(groups).map(function (k) { return groups[k]; });
    obligations.sort(function (a, b) { return dayNumber(a.dueDate) - dayNumber(b.dueDate); });

    // Valid expected funds, in order of the date they become usable.
    var funds = state.expected.filter(function (f) {
      return f.amountCents !== null && (f.availStatus === "unknown" || isValidDate(f.availDate));
    }).map(function (f) {
      return { id: f.id, label: f.label, amountCents: f.amountCents,
               availDate: f.availStatus === "unknown" ? null : f.availDate,
               availStatus: f.availStatus };
    });

    // Two parallel running pools:
    //  - confirmedPool: money we can RELY on being usable by a given date
    //    (current usable-for-bills + funds whose usable date is CONFIRMED and
    //     strictly before the due date).
    //  - optimisticPool: also assumes estimated funds, and same-day/unknown
    //    funds, arrive as hoped. Used to tell "conditional" from "at risk".
    // Earlier unpaid obligations are carried forward as debt against both pools,
    // so a fund is never double-counted across two obligations.
    var confirmedPool = availableForBills;
    var optimisticPool = availableForBills;
    var confirmedDebt = 0;   // unmet amount still owed from earlier obligations
    var optimisticDebt = 0;

    var results = [];

    obligations.forEach(function (ob) {
      var due = ob.dueDate;

      // confirmedPool: only CONFIRMED funds usable STRICTLY BEFORE the due date
      // count as reliable (a same-day confirmed date is still within-day uncertain).
      funds.forEach(function (f) {
        if (f._usedConfirmed) return;
        if (f.availStatus === "confirmed" && f.availDate !== null && daysBetween(f.availDate, due) > 0) {
          confirmedPool += f.amountCents; f._usedConfirmed = true;
        }
      });
      // optimisticPool: any dated fund usable ON OR BEFORE the due date, assuming
      // it arrives as hoped. Unknown dates never reach, even optimistically.
      funds.forEach(function (f) {
        if (f._usedOpt) return;
        if (f.availDate !== null && daysBetween(f.availDate, due) >= 0) {
          optimisticPool += f.amountCents; f._usedOpt = true;
        }
      });

      // Pay off any carried debt first (earlier obligations must settle first).
      var cP = confirmedPool - confirmedDebt;
      var oP = optimisticPool - optimisticDebt;

      var amt = ob.amountCents;

      // Confirmed coverage of THIS obligation.
      var confirmedApplied = Math.max(0, Math.min(cP, amt));
      var confirmedShort = amt - confirmedApplied;

      // Optimistic coverage of THIS obligation.
      var optimisticApplied = Math.max(0, Math.min(oP, amt));
      var optimisticShort = amt - optimisticApplied;

      // Conditional-help funds for THIS obligation: usable on/before the due date
      // optimistically, but NOT reliable (estimated, unknown-is-excluded, or a
      // same-day confirmed date whose within-day timing is uncertain).
      var dependsOn = funds.filter(function (f) {
        if (f.availDate === null) return false; // unknown: no date to lean on
        var optimistic = daysBetween(f.availDate, due) >= 0;
        var reliable = (f.availStatus === "confirmed") && daysBetween(f.availDate, due) > 0;
        return optimistic && !reliable;
      });

      var status;
      if (confirmedShort <= 0) {
        status = "ok";            // covered by money reliably usable in time
      } else if (optimisticShort <= 0 && dependsOn.length > 0) {
        status = "cond";          // covered only if an estimated/unknown date holds
      } else {
        status = "risk";          // a shortfall remains on the day
      }

      // Lead time: days from the reference date to the due date.
      var leadDays = daysBetween(ref, due);

      results.push({
        dueDate: due,
        amountCents: amt,
        items: ob.items,
        status: status,
        availableForBills: availableForBills,
        confirmedAppliedCents: confirmedApplied,
        confirmedShortCents: Math.max(0, confirmedShort),
        optimisticShortCents: Math.max(0, optimisticShort),
        dependsOn: dependsOn,
        leadDays: leadDays
      });

      // Carry forward debt for later obligations (full amount must still be paid).
      confirmedDebt += amt;
      optimisticDebt += amt;
    });

    return { referenceDate: ref, availableForBills: availableForBills, obligations: results };
  }

  /* ============================ RENDERING ================================= */
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function el(tag, attrs, children) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === "class") e.className = attrs[k];
      else if (k === "html") e.innerHTML = attrs[k];
      else if (k === "text") e.textContent = attrs[k];
      else if (k.slice(0, 2) === "on" && typeof attrs[k] === "function") e.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] === true) e.setAttribute(k, "");
      else if (attrs[k] !== false && attrs[k] != null) e.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c != null) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }

  /* ---- Screen 1: payments ---- */
  function renderPayments() {
    var body = $("#payments-body");
    body.innerHTML = "";
    state.payments.forEach(function (p) {
      var nameInput = el("input", { type: "text", value: p.name, "aria-label": "Payment name",
        placeholder: "e.g. Rental deposit", maxlength: 40,
        oninput: function (e) { p.name = e.target.value; } });
      var amtInput = el("input", { type: "number", inputmode: "decimal", min: "0", step: "0.01",
        "aria-label": "Amount in euros", value: p.amountCents === null ? "" : (p.amountCents / 100),
        oninput: function (e) {
          var c = toCents(e.target.value);
          p.amountCents = e.target.value.trim() === "" ? null : c;
          e.target.setAttribute("aria-invalid", (e.target.value.trim() !== "" && c === null) ? "true" : "false");
        } });
      var dateInput = el("input", { type: "date", value: p.dueDate, "aria-label": "Due date",
        oninput: function (e) { p.dueDate = e.target.value; } });
      var removeBtn = el("button", { type: "button", class: "btn--icon", "aria-label": "Remove " + (p.name || "payment"),
        text: "✕", onclick: function () {
          state.payments = state.payments.filter(function (x) { return x.id !== p.id; });
          if (state.payments.length === 0) state.payments.push({ id: nextId(), name: "", amountCents: null, dueDate: "" });
          renderPayments();
        } });

      var tr = el("tr", null, [
        el("td", { "data-label": "Payment" }, [nameInput]),
        el("td", { "data-label": "Amount", class: "num" }, [amtInput]),
        el("td", { "data-label": "Due date" }, [dateInput]),
        el("td", { class: "cell-remove" }, [removeBtn])
      ]);
      body.appendChild(tr);
    });
  }

  /* ---- Screen 2: money ---- */
  function renderMoney() {
    var ub = $("#usable-balance"), bf = $("#buffer");
    ub.value = state.usableCents === null ? "" : (state.usableCents / 100);
    bf.value = state.bufferCents === null ? "" : (state.bufferCents / 100);
    updateAvailableNote();

    var wrap = $("#expected-list");
    wrap.innerHTML = "";
    state.expected.forEach(function (f) { wrap.appendChild(expectedCard(f)); });
  }

  function expectedCard(f) {
    var head = el("div", { class: "efund__head" }, [
      el("h3", { text: f.label || "Expected funds" }),
      el("button", { type: "button", class: "btn--icon", "aria-label": "Remove expected funds",
        text: "✕", onclick: function () {
          state.expected = state.expected.filter(function (x) { return x.id !== f.id; });
          renderMoney();
        } })
    ]);

    var labelField = field("Label", el("input", { type: "text", value: f.label, maxlength: 40,
      placeholder: "e.g. Transfer from home",
      oninput: function (e) { f.label = e.target.value; head.querySelector("h3").textContent = e.target.value || "Expected funds"; } }));

    var amtField = field("Amount (€)", el("input", { type: "number", inputmode: "decimal", min: "0", step: "0.01",
      value: f.amountCents === null ? "" : (f.amountCents / 100),
      oninput: function (e) { var c = toCents(e.target.value); f.amountCents = e.target.value.trim() === "" ? null : c;
        e.target.setAttribute("aria-invalid", (e.target.value.trim() !== "" && c === null) ? "true" : "false"); } }));

    var dateInput = el("input", { type: "date", value: f.availDate, class: "avail-date",
      "aria-label": "Estimated date money becomes usable",
      oninput: function (e) { f.availDate = e.target.value; } });
    if (f.availStatus === "unknown") dateInput.hidden = true;
    var dateField = field("Date it becomes usable", dateInput);
    dateField.id = "datefield-" + f.id;

    var sel = el("select", { "aria-label": "How sure are you about this date?",
      onchange: function (e) {
        f.availStatus = e.target.value;
        dateInput.hidden = (e.target.value === "unknown");
        statusHint.textContent = statusHintText(e.target.value);
      } });
    [["confirmed", "Confirmed: I know this date"],
     ["estimated", "Estimated: my best guess"],
     ["unknown", "Unknown: I cannot say yet"]].forEach(function (o) {
      sel.appendChild(el("option", { value: o[0], selected: f.availStatus === o[0] }, [o[1]]));
    });
    var statusHint = el("p", { class: "field-hint", text: statusHintText(f.availStatus) });
    var statusField = el("div", { class: "field" }, [ el("span", { class: "label", text: "How sure are you?" }), sel, statusHint ]);

    var row = el("div", { class: "efund__row" }, [labelField, amtField, dateField, statusField]);
    return el("div", { class: "efund" }, [head, row]);
  }

  function statusHintText(s) {
    if (s === "confirmed") return "Counts as usable in time only if this date is before the payment is due.";
    if (s === "estimated") return "The forecast will stay conditional. It depends on this guess being right.";
    return "The forecast will not treat this money as available until you can give a date.";
  }

  function field(labelText, inputEl) {
    var id = "f" + (uid++);
    inputEl.id = id;
    return el("div", { class: "field" }, [ el("label", { for: id, text: labelText }), inputEl ]);
  }

  function updateAvailableNote() {
    var note = $("#available-note");
    var usable = state.usableCents, buffer = state.bufferCents;
    if (usable === null) { note.textContent = ""; return; }
    var avail = usable - (buffer || 0);
    if (avail < 0) {
      note.textContent = "Your protected buffer is larger than your usable balance, so there is nothing available for bills right now.";
    } else {
      note.textContent = "Available for bills now: " + euroNoCents(avail) +
        (buffer ? "  (" + euroNoCents(usable) + " usable less " + euroNoCents(buffer) + " protected buffer)" : "");
    }
  }

  /* ---- Screen 3: timeline ---- */
  function renderTimeline() {
    var r = compute();
    $("#timeline-asof").textContent = "As of the reference date " + fmtDateLong(r.referenceDate) +
      " · fictional planning scenario.";

    var risk = r.obligations.filter(function (o) { return o.status === "risk"; }).length;
    var cond = r.obligations.filter(function (o) { return o.status === "cond"; }).length;

    var summary = $("#timeline-summary");
    summary.className = "summary " + (risk ? "summary--risk" : cond ? "summary--cond" : "summary--ok");
    summary.innerHTML = "";
    if (r.obligations.length === 0) {
      summary.className = "summary";
      summary.appendChild(el("span", { text: "Add at least one payment (with an amount and due date) and your usable balance to see a forecast." }));
    } else if (risk) {
      summary.appendChild(el("span", { text: risk + (risk === 1 ? " payment is at risk." : " payments are at risk.") }));
      summary.appendChild(el("small", { text: "A shortfall remains on the day it is due, even if your expected money arrives as hoped." }));
    } else if (cond) {
      summary.appendChild(el("span", { text: "No hard shortfall, but " + cond + (cond === 1 ? " payment depends" : " payments depend") + " on an estimated or unknown date." }));
      summary.appendChild(el("small", { text: "Treat these as conditional until you can confirm when the money is usable." }));
    } else {
      summary.appendChild(el("span", { text: "All payments are covered by money usable in time." }));
    }

    var list = $("#timeline-list");
    list.innerHTML = "";
    r.obligations.forEach(function (o) {
      list.appendChild(timelineItem(o));
    });
  }

  function obligationName(o) {
    var names = o.items.map(function (i) { return i.name || "Payment"; });
    if (names.length === 1) return names[0];
    if (names.length === 2) return names[0] + " + " + names[1];
    return names.slice(0, -1).join(", ") + " + " + names[names.length - 1];
  }

  function timelineItem(o) {
    var badge, note;
    if (o.status === "ok") {
      badge = el("span", { class: "badge badge--ok", text: "On track" });
      note = el("span", { class: "tl-item__note", text: "Covered by money usable by " + fmtDate(o.dueDate) + "." });
    } else if (o.status === "cond") {
      badge = el("span", { class: "badge badge--cond", text: "Conditional" });
      note = el("span", { class: "tl-item__note",
        text: "Only covered if " + dependText(o.dependsOn) + ". Mark as checked, not safe." });
    } else {
      badge = el("span", { class: "badge badge--risk", text: "At risk" });
      var lead = o.leadDays >= 0 ? (o.leadDays + (o.leadDays === 1 ? " day left" : " days left")) : (Math.abs(o.leadDays) + " days overdue");
      note = el("span", { class: "tl-item__note",
        text: "Short " + euroNoCents(o.confirmedShortCents) + " · " + lead + "." });
    }

    var cls = "tl-item tl-item--" + o.status;
    var btn = el("button", { type: "button", class: cls,
      "aria-label": obligationName(o) + ", due " + fmtDateLong(o.dueDate) + ", " +
        (o.status === "ok" ? "on track" : o.status === "cond" ? "conditional" : "at risk") + ". Open detail.",
      onclick: function () { selectedDueDate = o.dueDate; go("s4"); } }, [
      el("div", { class: "tl-item__top" }, [
        el("span", { class: "tl-item__date", text: fmtDate(o.dueDate) }),
        el("span", { class: "tl-item__amount", text: euroNoCents(o.amountCents) })
      ]),
      el("span", { class: "tl-item__name", text: obligationName(o) }),
      el("div", { class: "tl-item__status" }, [badge, note]),
      el("span", { class: "tl-item__cta", text: "View detail →" })
    ]);
    return btn;
  }

  function dependText(funds) {
    return funds.map(function (f) {
      return "your " + euroNoCents(f.amountCents) + " " + (f.label || "transfer") +
        " is usable by " + fmtDate(f.availDate) + " (" + f.availStatus + ")";
    }).join(" and ");
  }

  /* ---- Screen 4: detail ---- */
  function renderDetail() {
    var r = compute();
    var o = r.obligations.filter(function (x) { return x.dueDate === selectedDueDate; })[0];
    var wrap = $("#detail-breakdown");
    var revise = $("#detail-revise");
    wrap.innerHTML = ""; revise.innerHTML = "";

    if (!o) {
      $("#detail-subtitle").textContent = "";
      wrap.appendChild(el("p", { text: "This payment is no longer in your list. Go back to the timeline." }));
      return;
    }

    $("#detail-subtitle").textContent = obligationName(o) + " · due " + fmtDateLong(o.dueDate);

    var kv = el("dl", { class: "kv" });
    function row(dt, dd, strong) {
      kv.appendChild(el("dt", { text: dt, class: strong ? "" : "" }));
      var ddEl = el("dd", { text: dd });
      if (strong) { kv.lastChild.style.fontWeight = "700"; ddEl.style.fontWeight = "700"; }
      kv.appendChild(ddEl);
    }
    row("Needed by " + fmtDate(o.dueDate), euroNoCents(o.amountCents), true);
    row("Usable for bills by then", euroNoCents(Math.max(0, o.confirmedAppliedCents)));
    if (state.bufferCents) row("Protected buffer kept aside", euroNoCents(state.bufferCents));

    // Expected funds relevant to this obligation.
    o.dependsOn.forEach(function (f) {
      var late = daysBetween(f.availDate, o.dueDate);
      row(f.label + " (usable " + fmtDate(f.availDate) + ", " + f.availStatus + ")", euroNoCents(f.amountCents));
    });

    kv.appendChild(el("hr", { class: "kv-sep" }));
    if (o.status === "risk") {
      row("Shortfall on " + fmtDate(o.dueDate), euroNoCents(o.confirmedShortCents), true);
    } else if (o.status === "cond") {
      row("Shortfall if the estimate fails", euroNoCents(o.confirmedShortCents), true);
    } else {
      row("Shortfall", euroNoCents(0), true);
    }
    wrap.appendChild(kv);

    // Explanation box
    if (o.status === "ok") {
      wrap.appendChild(el("div", { class: "ok-box",
        html: "<strong>On track.</strong> Money you can already use covers this payment by its due date. This does not depend on any expected transfer." }));
    } else if (o.status === "cond") {
      wrap.appendChild(el("div", { class: "conditional-box",
        html: "<strong>Conditional, not yet safe.</strong> This is only covered if " + dependText(o.dependsOn) +
          ". Because that date is " + o.dependsOn.map(function (f) { return f.availStatus; }).join("/") +
          ", the money may not actually be usable on the day. Confirm the date before you rely on it." }));
    } else {
      var lead = o.leadDays >= 0 ? (o.leadDays + (o.leadDays === 1 ? " day" : " days") + " of lead time before it is due")
                                 : (Math.abs(o.leadDays) + " days past its due date");
      wrap.appendChild(el("div", { class: "atrisk-box",
        html: "<strong>At risk.</strong> You are short " + euroNoCents(o.confirmedShortCents) + " of money usable by " +
          fmtDate(o.dueDate) + ". You have " + lead + " to act, for example ask to split the deposit, or bring an expected transfer forward. " +
          "A payment settled late is still late." }));
    }

    // Revise controls: every expected fund can be re-estimated here (US09).
    if (state.expected.length === 0) {
      revise.appendChild(el("p", { class: "field-hint", text: "You have not added any expected money. Go to ‘My money’ to add a transfer or payout." }));
    }
    state.expected.forEach(function (f) {
      revise.appendChild(reviseControl(f));
    });
  }

  function reviseControl(f) {
    var dateInput = el("input", { type: "date", value: f.availDate, "aria-label": "Revised usable date for " + (f.label || "expected funds"),
      oninput: function (e) { f.availDate = e.target.value; renderDetail(); } });
    if (f.availStatus === "unknown") dateInput.hidden = true;
    var dateWrap = field("Usable date", dateInput);

    var sel = el("select", { "aria-label": "Certainty for " + (f.label || "expected funds"),
      onchange: function (e) { f.availStatus = e.target.value; dateInput.hidden = (e.target.value === "unknown"); renderDetail(); } });
    [["confirmed", "Confirmed"], ["estimated", "Estimated"], ["unknown", "Unknown"]].forEach(function (o) {
      sel.appendChild(el("option", { value: o[0], selected: f.availStatus === o[0] }, [o[1]]));
    });
    var selWrap = el("div", { class: "field" }, [ el("span", { class: "label", text: "Certainty" }), sel ]);

    var head = el("div", { class: "efund__head" }, [ el("h3", { text: f.label || "Expected funds" }) ]);
    return el("div", { class: "efund" }, [ head, el("div", { class: "efund__row" }, [dateWrap, selWrap]) ]);
  }

  /* ============================ NAVIGATION =============================== */
  function go(screen) {
    if (SCREENS.indexOf(screen) === -1) screen = "s1";

    // Validate when leaving certain screens.
    if (current === "s1" && (screen === "s2" || screen === "s3" || screen === "s4")) {
      if (!validatePayments()) return;
    }
    if (current === "s2" && (screen === "s3" || screen === "s4")) {
      if (!validateMoney()) return;
    }

    current = screen;
    SCREENS.forEach(function (s) {
      var secEl = document.getElementById(s);
      secEl.hidden = (s !== screen);
    });
    if (screen === "s1") renderPayments();
    if (screen === "s2") renderMoney();
    if (screen === "s3") renderTimeline();
    if (screen === "s4") renderDetail();
    updateSteps();

    if (location.hash !== "#" + screen) history.replaceState(null, "", "#" + screen);
    var sec = document.getElementById(screen);
    sec.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function updateSteps() {
    var idx = SCREENS.indexOf(current);
    $$("#steps-list .steps__item").forEach(function (li, i) {
      li.classList.toggle("steps__item--active", i === idx);
      li.classList.toggle("steps__item--done", i < idx);
    });
  }

  function validatePayments() {
    var err = $("#payments-error");
    var filled = state.payments.filter(function (p) { return (p.name && p.name.trim()) || p.amountCents !== null || p.dueDate; });
    if (filled.length === 0) { err.textContent = "Add at least one payment with an amount and a due date."; return false; }
    for (var i = 0; i < filled.length; i++) {
      var p = filled[i];
      if (p.amountCents === null || p.amountCents <= 0) { err.textContent = "Every payment needs an amount greater than 0."; return false; }
      if (!isValidDate(p.dueDate)) { err.textContent = "Every payment needs a valid due date."; return false; }
    }
    err.textContent = "";
    return true;
  }

  function validateMoney() {
    var err = $("#money-error");
    if (state.usableCents === null) { err.textContent = "Enter the money you can use now (it can be 0)."; return false; }
    for (var i = 0; i < state.expected.length; i++) {
      var f = state.expected[i];
      var hasAny = f.amountCents !== null || (f.availDate && f.availDate !== "");
      if (!hasAny) continue;
      if (f.amountCents === null || f.amountCents <= 0) { err.textContent = "Expected money needs an amount greater than 0 (or remove the row)."; return false; }
      if (f.availStatus !== "unknown" && !isValidDate(f.availDate)) { err.textContent = "Give a usable date for your expected money, or mark it ‘Unknown’."; return false; }
    }
    err.textContent = "";
    return true;
  }

  /* ============================== WIRING ================================= */
  function bindStatic() {
    // Screen nav buttons
    $$("[data-goto]").forEach(function (b) {
      b.addEventListener("click", function () { go(b.getAttribute("data-goto")); });
    });
    // Step chips (clickable navigation)
    $$("#steps-list .steps__item").forEach(function (li) {
      li.addEventListener("click", function () { go(li.getAttribute("data-step")); });
      li.setAttribute("role", "button"); li.setAttribute("tabindex", "0");
      li.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(li.getAttribute("data-step")); } });
    });

    $("#btn-add-payment").addEventListener("click", function () {
      state.payments.push({ id: nextId(), name: "", amountCents: null, dueDate: "" });
      renderPayments();
    });
    $("#btn-add-expected").addEventListener("click", function () {
      state.expected.push({ id: nextId(), label: "", amountCents: null, availDate: "", availStatus: "estimated" });
      renderMoney();
    });

    $("#usable-balance").addEventListener("input", function (e) {
      var c = toCents(e.target.value);
      state.usableCents = e.target.value.trim() === "" ? null : c;
      e.target.setAttribute("aria-invalid", (e.target.value.trim() !== "" && c === null) ? "true" : "false");
      updateAvailableNote();
    });
    $("#buffer").addEventListener("input", function (e) {
      var c = toCents(e.target.value);
      state.bufferCents = e.target.value.trim() === "" ? null : c;
      e.target.setAttribute("aria-invalid", (e.target.value.trim() !== "" && c === null) ? "true" : "false");
      updateAvailableNote();
    });

    $("#btn-sample").addEventListener("click", function () { state = sampleState(); go("s1"); });
    $("#btn-blank").addEventListener("click", function () {
      state = blankState();
      $("#payments-error").textContent = ""; $("#money-error").textContent = "";
      go("s1");
    });

    window.addEventListener("hashchange", function () {
      var s = location.hash.replace("#", "");
      if (SCREENS.indexOf(s) !== -1 && s !== current) go(s);
    });
  }

  function start() {
    state = sampleState();
    bindStatic();
    var initial = location.hash.replace("#", "");
    current = "s1";
    go(SCREENS.indexOf(initial) !== -1 ? initial : "s1");
  }

  // -------- Browser auto-start (guarded so the engine can be unit-tested in Node) --------
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
    else start();
  }

  // -------- Test hooks: pure engine, no DOM required --------
  var api = {
    compute: compute,
    toCents: toCents,
    euro: euro,
    euroNoCents: euroNoCents,
    daysBetween: daysBetween,
    sampleState: sampleState,
    setState: function (s) { state = s; },
    getState: function () { return state; }
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
