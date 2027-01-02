let roleFilter = "ALL"; // "ALL" | "ADMIN" | "STAFF" | "GUEST"
let activeLogTab = "payments"; // "payments" | "activity" | "housekeeping"

function isAdminRecord(roleText = "", actorName = "", staffUsers = []) {
  const r = String(roleText || "").toLowerCase();
  if (r.includes("admin")) return true;
  const matched = staffUsers.find(
    (u) => String(u.name || "").toLowerCase() === String(actorName || "").toLowerCase()
  );
  return matched?.role === "admin";
}

function isGuestRecord(roleText = "", payment = null) {
  const r = String(roleText || "").toLowerCase();
  if (r.includes("guest")) return true;

  if (payment) {
    const src = String(payment.paymentSource || payment.source || payment.paymentType || "").toLowerCase();
    const receipt = String(payment.receiptNo || "").toUpperCase();
    if (src.includes("guest") || src.includes("online deposit") || receipt.startsWith("DEP-")) {
      return true;
    }
  }
  return false;
}

function getActorBadgeMeta(roleText = "", actorName = "", staffUsers = [], payment = null) {
  if (isAdminRecord(roleText, actorName, staffUsers)) {
    return {
      group: "ADMIN",
      label: "Admin",
      className: "bg-amber-500/15 text-amber-300 border-amber-500/30"
    };
  }
  if (isGuestRecord(roleText, payment)) {
    return {
      group: "GUEST",
      label: "Guest (Online)",
      className: "bg-violet-500/15 text-violet-300 border-violet-500/30"
    };
  }
  return {
    group: "STAFF",
    label: "Staff",
    className: "bg-sky-500/15 text-sky-300 border-sky-500/30"
  };
}

function matchesRoleFilter(roleText, actorName, staffUsers, payment = null) {
  if (roleFilter === "ALL") return true;
  const badge = getActorBadgeMeta(roleText, actorName, staffUsers, payment);
  return badge.group === roleFilter;
}

function getPaymentSourceInfo(p, bookings = []) {
  const rawType = String(p.paymentType || "").trim();
  const rawDesc = String(p.description || "").trim();
  const rawSource = String(p.paymentSource || p.source || "").trim();
  const receipt = String(p.receiptNo || "").toUpperCase();
  const lowerCombined = `${rawType} ${rawDesc} ${rawSource} ${receipt}`.toLowerCase();

  const linkedBooking = p.bookingId ? bookings.find((b) => b.id === p.bookingId) : null;
  const stayRange =
    linkedBooking?.checkIn && linkedBooking?.checkOut
      ? `${linkedBooking.checkIn} → ${linkedBooking.checkOut}`
      : "";

  if (lowerCombined.includes("deposit") || receipt.startsWith("DEP-")) {
    return {
      sourceLabel: "30% Online Deposit",
      description:
        rawDesc ||
        (stayRange
          ? `Online guest deposit (${stayRange})`
          : "Online guest reservation deposit"),
      badgeClass: "bg-violet-500/15 text-violet-300 border-violet-500/30"
    };
  }

  if (
    lowerCombined.includes("checkout") ||
    lowerCombined.includes("check-out") ||
    lowerCombined.includes("balance") ||
    lowerCombined.includes("settle")
  ) {
    return {
      sourceLabel: rawType || "Checkout Settlement",
      description:
        rawDesc ||
        (stayRange ? `Stay settlement (${stayRange})` : "Final stay balance at check-out"),
      badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
    };
  }

  if (
    lowerCombined.includes("pos") ||
    lowerCombined.includes("folio") ||
    lowerCombined.includes("add-on") ||
    lowerCombined.includes("addon") ||
    lowerCombined.includes("charge")
  ) {
    return {
      sourceLabel: rawType || "POS / Stay Charge",
      description: rawDesc || "Room service, minibar, or add-on charge",
      badgeClass: "bg-amber-500/15 text-amber-300 border-amber-500/30"
    };
  }

  if (lowerCombined.includes("check-in") || lowerCombined.includes("checkin")) {
    return {
      sourceLabel: rawType || "Check-In Payment",
      description: rawDesc || "Front desk payment at check-in",
      badgeClass: "bg-sky-500/15 text-sky-300 border-sky-500/30"
    };
  }

  return {
    sourceLabel: rawType || rawSource || "Front Desk Payment",
    description:
      rawDesc ||
      (stayRange ? `Room & stay payment (${stayRange})` : "Recorded stay payment"),
    badgeClass: "bg-slate-800 text-slate-300 border-slate-700"
  };
}

function getPaymentAmount(p, bookings = [], folioItems = [], taxRate = 12) {
  if (p.totalPaid !== undefined && p.totalPaid !== null && p.totalPaid !== "" && Number.isFinite(Number(p.totalPaid))) {
    return Number(p.totalPaid);
  }

  const directCandidates = [
    p.totalPaid,
    p.amountPaid,
    p.amount,
    p.grandTotal,
    p.total,
    p.paidAmount
  ];

  for (const raw of directCandidates) {
    if (raw !== undefined && raw !== null && raw !== "") {
      const cleaned = Number(String(raw).replace(/[^0-9.-]/g, ""));
      if (Number.isFinite(cleaned) && cleaned > 0) {
        return cleaned;
      }
    }
  }

  const sub = Number(p.subtotal ?? 0);
  const tax = Number(p.tax ?? 0);
  if (Number.isFinite(sub + tax) && sub + tax > 0) {
    return sub + tax;
  }

  if (p.bookingId) {
    const items = folioItems.filter((f) => f.bookingId === p.bookingId && !f.voided);
    if (items.length > 0) {
      const folioSub = items.reduce((s, f) => s + Number(f.amount || 0), 0);
      return folioSub;
    }

    const booking = bookings.find((b) => b.id === p.bookingId);
    if (booking) {
      const bTotal = Number(booking.totalAmount ?? booking.total ?? 0);
      if (Number.isFinite(bTotal) && bTotal > 0) return bTotal;
    }
  }

  return 0;
}

function getReceiptLabel(p) {
  if (p.receiptNo && p.receiptNo !== "undefined") return p.receiptNo;
  if (p.id) return `OR-${String(p.id).slice(-6).toUpperCase()}`;
  return "OR-RECORD";
}

function getFilterTitleLabel(filterVal) {
  switch (filterVal) {
    case "ADMIN":
      return "Admins";
    case "STAFF":
      return "Staff";
    case "GUEST":
      return "Guests (Online)";
    default:
      return "All";
  }
}

let period = 30;
function refundEntries(state) {
  const cancelled = (state.bookings || []).filter((b) => b.status === "cancelled" && Number(b.refundAmount) > 0);
  const key = (x) => `${x.guestName}|${x.roomNumber}|${x.checkIn}`;
  const seen = new Set(cancelled.map(key));
  const older = (state.auditLogs || []).filter((l) => /^(Guest )?Cancelled Reservation$/i.test(l.action) && Number(l.refundAmount) > 0 && !seen.has(key(l)));
  return [...cancelled, ...older].map((x) => {
    const at = x.cancelledAt || x.createdAt;
    return { id: `refund-${x.id}`, isRefund: true, receiptNo: "REFUND", bookingId: x.id, guestName: x.guestName, roomNumber: x.roomNumber, totalPaid: -Number(x.refundAmount), method: "Refund", processedRole: "Front Desk", processedBy: "Refund", paidAt: at, createdAt: at };
  });
}

export function renderReports(...args) {
  const [container, original, ...rest] = args;
  const state = { ...original, payments: (original.payments || []).filter((p) => !p.isRefund) };
  const refundRows = refundEntries(state);
  renderReportsBase(container, { ...state, payments: [...state.payments, ...refundRows] }, ...rest);
  if (state.user?.role !== "admin") return;
  const since = Date.now() - period * 86400000;
  const recent = (d) => new Date(d || 0).getTime() >= since;
  const pays = (state.payments || []).filter((p) => recent(p.paidAt || p.createdAt));
  const cancels = (state.auditLogs || []).filter((l) => /^(Guest )?Cancelled Reservation$/i.test(l.action));
  const refunds = refundRows.filter((p) => recent(p.paidAt)).reduce((s, p) => s - p.totalPaid, 0);
  const gross = pays.reduce((s, p) => s + getPaymentAmount(p, state.bookings, state.folioItems), 0);
  const rebooked = new Set(pays.filter((p) => cancels.some((c) => c.guestName === p.guestName && c.createdAt < (p.paidAt || p.createdAt))).map((p) => p.bookingId)).size;
  const money = (n) => `${state.settings?.[0]?.currency || "₱"}${n.toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
  const buttons = [[7, "Week"], [30, "Month"], [365, "Year"]].map(([d, t]) => `<button type="button" data-period="${d}" class="px-3 py-1 rounded-lg border text-xs ${d === period ? "bg-sky-600 text-white" : ""}">${t}</button>`).join(" ");
  container.insertAdjacentHTML("afterbegin", `<div class="mb-4 p-4 rounded-xl border border-slate-700">${buttons}<p class="mt-2 text-sm">Last ${period} days: net ${money(gross - refunds)} · refunds ${money(refunds)} · rebookings ${rebooked}</p></div>`);
  container.querySelectorAll("[data-period]").forEach((b) => (b.onclick = () => { period = Number(b.dataset.period); renderReports(container, original, ...rest); }));
}
function renderReportsBase(container, state, helpers) {
  const { rooms, bookings, payments, settings } = state;
  const folioItems = state.folioItems || [];
  const auditLogs = state.auditLogs || [];
  const staffUsers = state.staffUsers || [];
  const currency = settings[0]?.currency || "₱";
  const taxRate = Number(settings[0]?.taxRate ?? 12);

  const sortedPayments = [...payments].sort(
    (a, b) => new Date(b.paidAt || b.createdAt || 0) - new Date(a.paidAt || a.createdAt || 0)
  );

  const sortedLogs = [...auditLogs].sort(
    (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
  );

  const filteredPayments = sortedPayments.filter((p) =>
    matchesRoleFilter(p.processedRole, p.processedBy, staffUsers, p)
  );

  const totalRevenue = filteredPayments.reduce(
    (sum, p) => sum + getPaymentAmount(p, bookings, folioItems, taxRate),
    0
  );

  const isHousekeepingLog = (log) => {
    const text = `${log.action || ""} ${log.details || ""} ${log.actorRole || ""}`.toLowerCase();
    return (
      text.includes("housekeeping") ||
      text.includes("clean") ||
      text.includes("dirty") ||
      text.includes("rush") ||
      text.includes("maintenance")
    );
  };

  const filteredActivityLogs = sortedLogs
    .filter((log) => !isHousekeepingLog(log))
    .filter((log) => matchesRoleFilter(log.actorRole, log.actorName, staffUsers, null));

  const loggedHousekeeping = sortedLogs
    .filter((log) => isHousekeepingLog(log))
    .filter((log) => matchesRoleFilter(log.actorRole, log.actorName, staffUsers, null));

  const roomStatusFallback = rooms
    .filter((r) => r.status === "dirty" || r.status === "maintenance" || r.assignedTo || r.updatedBy)
    .map((r) => ({
      actorName: r.updatedBy || r.assignedTo || "Housekeeping Staff",
      actorRole: "Housekeeping Staff",
      action: r.status === "available" ? "Marked Room Clean" : `Room Status: ${r.status.toUpperCase()}`,
      target: `Room ${r.roomNumber}`,
      details: r.rush ? "Rush Turnover Priority" : r.type || "",
      createdAt: r.updatedAt || ""
    }))
    .filter((item) => matchesRoleFilter(item.actorRole, item.actorName, staffUsers, null));

  const filteredHousekeepingLogs =
    loggedHousekeeping.length > 0 ? loggedHousekeeping : roomStatusFallback;

  const occupiedCount = rooms.filter((r) => r.status === "occupied").length;
  const occupancyRate = rooms.length ? Math.round((occupiedCount / rooms.length) * 100) : 0;

  const tabButton = (id, label, count) => {
    const active = activeLogTab === id;
    return `
      <button
        type="button"
        data-log-tab="${id}"
        class="px-4 py-2 rounded-xl text-xs font-semibold transition flex items-center gap-2 cursor-pointer border ${
          active
            ? "bg-sky-500 text-slate-950 border-sky-400 shadow-sm"
            : "bg-obsidian text-slate-400 hover:text-white border-slate-800 hover:border-slate-700"
        }"
      >
        <span>${label}</span>
        <span class="px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
          active ? "bg-slate-950/20 text-slate-950" : "bg-slate-800 text-slate-300"
        }">${count}</span>
      </button>
    `;
  };

  let activeTableHtml = "";

  if (activeLogTab === "payments") {
    activeTableHtml = `
      <table class="w-full min-w-[980px] text-left text-xs border-separate border-spacing-0">
        <thead class="sticky top-0 bg-panel z-10">
          <tr class="border-b border-slate-800 text-slate-400">
            <th class="pb-3 pt-1 px-2.5 w-[105px]">Receipt #</th>
            <th class="pb-3 pt-1 px-2.5 w-[85px]">Room</th>
            <th class="pb-3 pt-1 px-2.5 w-[150px]">Guest</th>
            <th class="pb-3 pt-1 px-3 w-[230px]">Source &amp; Description</th>
            <th class="pb-3 pt-1 px-2.5 w-[115px]">Method</th>
            <th class="pb-3 pt-1 px-2.5 w-[170px]">Processed By</th>
            <th class="pb-3 pt-1 px-2.5 w-[125px]">Date &amp; Time</th>
            <th class="pb-3 pt-1 px-2.5 w-[105px] text-right">Amount Paid</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-800/70 align-top">
          ${
            filteredPayments.length === 0
              ? `<tr><td colspan="8" class="py-12 text-center text-slate-500">No payment receipts match this filter.</td></tr>`
              : filteredPayments
                  .map((p) => {
                    const amt = getPaymentAmount(p, bookings, folioItems, taxRate);
                    const badge = getActorBadgeMeta(p.processedRole, p.processedBy, staffUsers, p);
                    const sourceInfo = getPaymentSourceInfo(p, bookings);
                    const processorName =
                      badge.group === "GUEST"
                        ? p.processedBy || "Online Guest Portal"
                        : p.processedBy || "Mark Admin";
                    const dateStr =
                      p.paidAt || p.createdAt
                        ? new Date(p.paidAt || p.createdAt).toLocaleString()
                        : "-";

                    return `
                      <tr class="hover:bg-obsidian/40 transition">
                        <td class="py-3.5 px-2.5 font-mono text-sky-400 whitespace-nowrap">${getReceiptLabel(p)}</td>
                        <td class="py-3.5 px-2.5 font-bold text-white whitespace-nowrap">Room ${p.roomNumber || "-"}</td>
                        <td class="py-3.5 px-2.5 text-slate-300 break-all" title="${p.guestName || "-"}">${p.guestName || "-"}</td>
                        <td class="py-3.5 px-3">
                          <span class="inline-block px-2 py-0.5 rounded text-[10px] font-semibold border whitespace-nowrap ${sourceInfo.badgeClass}">
                            ${sourceInfo.sourceLabel}
                          </span>
                          <p class="text-[11px] text-slate-400 mt-1 leading-snug break-words" title="${sourceInfo.description}">
                            ${sourceInfo.description}
                          </p>
                        </td>
                        <td class="py-3.5 px-2.5 text-slate-400">${p.method || "Cash"}</td>
                        <td class="py-3.5 px-2.5">
                          <div class="flex items-center gap-1.5 flex-wrap">
                            <span class="font-semibold text-white break-all">${processorName}</span>
                            <span class="px-2 py-0.5 rounded text-[10px] font-medium border whitespace-nowrap ${badge.className}">${badge.label}</span>
                          </div>
                        </td>
                        <td class="py-3.5 px-2.5 text-slate-400 leading-snug">${dateStr}</td>
                        <td class="py-3.5 px-2.5 text-right font-mono font-bold text-emerald-400 whitespace-nowrap">${currency}${amt.toLocaleString(
                      undefined,
                      { minimumFractionDigits: 2, maximumFractionDigits: 2 }
                    )}</td>
                      </tr>
                    `;
                  })
                  .join("")
          }
        </tbody>
      </table>
    `;
  } else if (activeLogTab === "activity") {
    activeTableHtml = `
      <table class="w-full min-w-[820px] text-left text-xs border-separate border-spacing-0">
        <thead class="sticky top-0 bg-panel z-10">
          <tr class="border-b border-slate-800 text-slate-400">
            <th class="pb-3 pt-1 px-2.5 w-[180px]">Updated By</th>
            <th class="pb-3 pt-1 px-2.5 w-[170px]">Action</th>
            <th class="pb-3 pt-1 px-2.5 w-[150px]">Target</th>
            <th class="pb-3 pt-1 px-2.5">Details</th>
            <th class="pb-3 pt-1 px-2.5 w-[140px] text-right">Date &amp; Time</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-800/70 align-top">
          ${
            filteredActivityLogs.length === 0
              ? `<tr><td colspan="5" class="py-12 text-center text-slate-500">No activity logs recorded yet for this filter.</td></tr>`
              : filteredActivityLogs
                  .map((log) => {
                    const badge = getActorBadgeMeta(log.actorRole, log.actorName, staffUsers, null);
                    return `
                      <tr class="hover:bg-obsidian/40 transition">
                        <td class="py-3.5 px-2.5">
                          <div class="flex items-center gap-1.5 flex-wrap">
                            <span class="font-semibold text-white break-all">${log.actorName || "Staff"}</span>
                            <span class="px-2 py-0.5 rounded text-[10px] font-medium border whitespace-nowrap ${badge.className}">${badge.label}</span>
                          </div>
                        </td>
                        <td class="py-3.5 px-2.5 font-medium text-sky-400">${log.action || "-"}</td>
                        <td class="py-3.5 px-2.5 text-slate-200">${log.target || "-"}</td>
                        <td class="py-3.5 px-2.5 text-slate-400 leading-snug">${log.details || "-"}</td>
                        <td class="py-3.5 px-2.5 text-right text-slate-400">${
                          log.createdAt ? new Date(log.createdAt).toLocaleString() : "-"
                        }</td>
                      </tr>
                    `;
                  })
                  .join("")
          }
        </tbody>
      </table>
    `;
  } else {
    activeTableHtml = `
      <table class="w-full min-w-[820px] text-left text-xs border-separate border-spacing-0">
        <thead class="sticky top-0 bg-panel z-10">
          <tr class="border-b border-slate-800 text-slate-400">
            <th class="pb-3 pt-1 px-2.5 w-[180px]">Staff / Admin</th>
            <th class="pb-3 pt-1 px-2.5 w-[110px]">Room</th>
            <th class="pb-3 pt-1 px-2.5 w-[180px]">Housekeeping Action</th>
            <th class="pb-3 pt-1 px-2.5">Notes</th>
            <th class="pb-3 pt-1 px-2.5 w-[140px] text-right">Date &amp; Time</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-800/70 align-top">
          ${
            filteredHousekeepingLogs.length === 0
              ? `<tr><td colspan="5" class="py-12 text-center text-slate-500">No housekeeping logs recorded yet.</td></tr>`
              : filteredHousekeepingLogs
                  .map((log) => {
                    const badge = getActorBadgeMeta(log.actorRole, log.actorName, staffUsers, null);
                    return `
                      <tr class="hover:bg-obsidian/40 transition">
                        <td class="py-3.5 px-2.5">
                          <div class="flex items-center gap-1.5 flex-wrap">
                            <span class="font-semibold text-white break-all">${log.actorName || "Housekeeping"}</span>
                            <span class="px-2 py-0.5 rounded text-[10px] font-medium border whitespace-nowrap ${badge.className}">${badge.label}</span>
                          </div>
                        </td>
                        <td class="py-3.5 px-2.5 font-bold text-white whitespace-nowrap">${log.target || "-"}</td>
                        <td class="py-3.5 px-2.5 font-medium text-emerald-400">${log.action || "-"}</td>
                        <td class="py-3.5 px-2.5 text-slate-400 leading-snug">${log.details || "-"}</td>
                        <td class="py-3.5 px-2.5 text-right text-slate-400">${
                          log.createdAt ? new Date(log.createdAt).toLocaleString() : "Current Queue"
                        }</td>
                      </tr>
                    `;
                  })
                  .join("")
          }
        </tbody>
      </table>
    `;
  }

  container.innerHTML = `
    <div class="w-full min-h-[calc(100vh-7.5rem)] min-h-[calc(100dvh-7.5rem)] lg:h-[calc(100vh-7.5rem)] lg:h-[calc(100dvh-7.5rem)] min-h-0 flex flex-col gap-5">
      <!-- Top Summary Cards -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 shrink-0">
        <div class="bg-panel border border-slate-800 rounded-2xl p-5">
          <p class="text-xs text-slate-400">Collected Revenue (${getFilterTitleLabel(roleFilter)})</p>
          <p class="text-2xl font-bold text-emerald-400 mt-1">${currency}${totalRevenue.toLocaleString(
    undefined,
    { minimumFractionDigits: 2, maximumFractionDigits: 2 }
  )}</p>
        </div>
        <div class="bg-panel border border-slate-800 rounded-2xl p-5">
          <p class="text-xs text-slate-400">Current Occupancy</p>
          <p class="text-2xl font-bold text-sky-400 mt-1">${occupancyRate}% <span class="text-xs font-normal text-slate-400">(${occupiedCount}/${rooms.length} rooms)</span></p>
        </div>
        <div class="bg-panel border border-slate-800 rounded-2xl p-5">
          <p class="text-xs text-slate-400">Total Bookings Recorded</p>
          <p class="text-2xl font-bold text-white mt-1">${bookings.length}</p>
        </div>
      </div>

      <!-- Tabbed & Scrollable Logs Container -->
      <div class="bg-panel border border-slate-800 rounded-2xl p-5 flex-1 min-h-[380px] lg:min-h-0 flex flex-col">
        <div class="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800 shrink-0">
          <!-- Log View Switcher Buttons -->
          <div class="flex flex-wrap items-center gap-2">
            ${tabButton("payments", "Payment Logs", filteredPayments.length)}
            ${tabButton("activity", "Activity Log", filteredActivityLogs.length)}
            ${tabButton("housekeeping", "Housekeeping Logs", filteredHousekeepingLogs.length)}
          </div>

          <!-- Role Filter: All / Admins / Staff / Guests -->
          <div class="flex items-center gap-2">
            <label for="report-role-filter" class="text-xs text-slate-400">Filter:</label>
            <select id="report-role-filter" class="px-3 py-2 rounded-xl bg-obsidian border border-slate-700 text-xs font-semibold text-white cursor-pointer">
              <option value="ALL" ${roleFilter === "ALL" ? "selected" : ""}>All (Admins, Staff &amp; Guests)</option>
              <option value="ADMIN" ${roleFilter === "ADMIN" ? "selected" : ""}>Admins Only</option>
              <option value="STAFF" ${roleFilter === "STAFF" ? "selected" : ""}>Staff Only</option>
              <option value="GUEST" ${roleFilter === "GUEST" ? "selected" : ""}>Guests (Online Deposits)</option>
            </select>
          </div>
        </div>

        <!-- Scrollable Table Viewport -->
        <div class="mt-3 flex-1 min-h-0 overflow-x-auto overflow-y-auto pr-1">
          ${activeTableHtml}
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll("[data-log-tab]").forEach((btn) => {
    btn.onclick = () => {
      activeLogTab = btn.dataset.logTab;
      renderReports(container, state, helpers);
    };
  });

  const filterEl = document.getElementById("report-role-filter");
  if (filterEl) {
    filterEl.onchange = (e) => {
      roleFilter = e.target.value;
      renderReports(container, state, helpers);
    };
  }
}
