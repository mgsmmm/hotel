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
          ? `Online guest reservation deposit (${stayRange})`
          : "Online guest reservation deposit"),
      badgeClass: "bg-violet-500/15 text-violet-300 border-violet-500/30"
    };
  }

  if (
    lowerCombined.includes("checkout") ||
    lowerCombined.includes("check-out") ||
    lowerCombined.includes("settle") ||
    lowerCombined.includes("balance")
  ) {
    return {
      sourceLabel: rawType || "Checkout Settlement",
      description: rawDesc || "Final stay balance settlement at check-out",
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
      description: rawDesc || "Room service, minibar, or stay add-on payment",
      badgeClass: "bg-amber-500/15 text-amber-300 border-amber-500/30"
    };
  }

  if (lowerCombined.includes("check-in") || lowerCombined.includes("checkin")) {
    return {
      sourceLabel: rawType || "Check-In Payment",
      description: rawDesc || "Front desk payment collected at check-in",
      badgeClass: "bg-sky-500/15 text-sky-300 border-sky-500/30"
    };
  }

  return {
    sourceLabel: rawType || rawSource || "Front Desk Payment",
    description:
      rawDesc ||
      (stayRange ? `Room & stay payment (${stayRange})` : "Recorded reservation or stay payment"),
    badgeClass: "bg-slate-800 text-slate-300 border-slate-700"
  };
}

function getPaymentAmount(p, bookings = [], folioItems = [], taxRate = 12) {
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

  // Fallback: compute from subtotal + tax if stored on payment
  const sub = Number(p.subtotal ?? 0);
  const tax = Number(p.tax ?? 0);
  if (Number.isFinite(sub + tax) && sub + tax > 0) {
    return sub + tax;
  }

  // Fallback for legacy receipts: calculate from linked booking / folio items
  if (p.bookingId) {
    const items = folioItems.filter((f) => f.bookingId === p.bookingId && !f.voided);
    if (items.length > 0) {
      const folioSub = items.reduce((s, f) => s + Number(f.amount || 0), 0);
      return folioSub + folioSub * (taxRate / 100);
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

export function renderReports(container, state, helpers) {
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

  // Filter payments by Admins / Staff / Guests
  const filteredPayments = sortedPayments.filter((p) =>
    matchesRoleFilter(p.processedRole, p.processedBy, staffUsers, p)
  );

  // Collected Revenue is the exact sum of every row's Amount Paid in filteredPayments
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
      <table class="w-full text-left text-xs">
        <thead class="sticky top-0 bg-panel z-10">
          <tr class="border-b border-slate-800 text-slate-400">
            <th class="pb-3 pt-1">Receipt #</th>
            <th class="pb-3 pt-1">Room</th>
            <th class="pb-3 pt-1">Guest</th>
            <th class="pb-3 pt-1">Source &amp; Description</th>
            <th class="pb-3 pt-1">Method</th>
            <th class="pb-3 pt-1">Processed By</th>
            <th class="pb-3 pt-1">Date &amp; Time</th>
            <th class="pb-3 pt-1 text-right">Amount Paid</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-800/70">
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

                    return `
                      <tr class="hover:bg-obsidian/40 transition">
                        <td class="py-3 font-mono text-sky-400">${getReceiptLabel(p)}</td>
                        <td class="py-3 font-bold text-white">Room ${p.roomNumber || "-"}</td>
                        <td class="py-3 text-slate-300 max-w-[180px] truncate" title="${p.guestName || "-"}">${p.guestName || "-"}</td>
                        <td class="py-3 max-w-[240px]">
                          <span class="inline-block px-2 py-0.5 rounded text-[10px] font-semibold border ${sourceInfo.badgeClass}">
                            ${sourceInfo.sourceLabel}
                          </span>
                          <p class="text-[11px] text-slate-400 mt-1 truncate" title="${sourceInfo.description}">
                            ${sourceInfo.description}
                          </p>
                        </td>
                        <td class="py-3 text-slate-400">${p.method || "Cash"}</td>
                        <td class="py-3">
                          <span class="font-semibold text-white">${processorName}</span>
                          <span class="ml-1.5 px-2 py-0.5 rounded text-[10px] font-medium border ${badge.className}">${badge.label}</span>
                        </td>
                        <td class="py-3 text-slate-400">${
                          p.paidAt || p.createdAt
                            ? new Date(p.paidAt || p.createdAt).toLocaleString()
                            : "-"
                        }</td>
                        <td class="py-3 text-right font-mono font-bold text-emerald-400">${currency}${amt.toLocaleString(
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
      <table class="w-full text-left text-xs">
        <thead class="sticky top-0 bg-panel z-10">
          <tr class="border-b border-slate-800 text-slate-400">
            <th class="pb-3 pt-1">Updated By</th>
            <th class="pb-3 pt-1">Action</th>
            <th class="pb-3 pt-1">Target</th>
            <th class="pb-3 pt-1">Details</th>
            <th class="pb-3 pt-1 text-right">Date &amp; Time</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-800/70">
          ${
            filteredActivityLogs.length === 0
              ? `<tr><td colspan="5" class="py-12 text-center text-slate-500">No activity logs recorded yet for this filter.</td></tr>`
              : filteredActivityLogs
                  .map((log) => {
                    const badge = getActorBadgeMeta(log.actorRole, log.actorName, staffUsers, null);
                    return `
                      <tr class="hover:bg-obsidian/40 transition">
                        <td class="py-3">
                          <span class="font-semibold text-white">${log.actorName || "Staff"}</span>
                          <span class="ml-1.5 px-2 py-0.5 rounded text-[10px] font-medium border ${badge.className}">${badge.label}</span>
                        </td>
                        <td class="py-3 font-medium text-sky-400">${log.action || "-"}</td>
                        <td class="py-3 text-slate-200">${log.target || "-"}</td>
                        <td class="py-3 text-slate-400">${log.details || "-"}</td>
                        <td class="py-3 text-right text-slate-400">${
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
      <table class="w-full text-left text-xs">
        <thead class="sticky top-0 bg-panel z-10">
          <tr class="border-b border-slate-800 text-slate-400">
            <th class="pb-3 pt-1">Staff / Admin</th>
            <th class="pb-3 pt-1">Room</th>
            <th class="pb-3 pt-1">Housekeeping Action</th>
            <th class="pb-3 pt-1">Notes</th>
            <th class="pb-3 pt-1 text-right">Date &amp; Time</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-800/70">
          ${
            filteredHousekeepingLogs.length === 0
              ? `<tr><td colspan="5" class="py-12 text-center text-slate-500">No housekeeping logs recorded yet.</td></tr>`
              : filteredHousekeepingLogs
                  .map((log) => {
                    const badge = getActorBadgeMeta(log.actorRole, log.actorName, staffUsers, null);
                    return `
                      <tr class="hover:bg-obsidian/40 transition">
                        <td class="py-3">
                          <span class="font-semibold text-white">${log.actorName || "Housekeeping"}</span>
                          <span class="ml-1.5 px-2 py-0.5 rounded text-[10px] font-medium border ${badge.className}">${badge.label}</span>
                        </td>
                        <td class="py-3 font-bold text-white">${log.target || "-"}</td>
                        <td class="py-3 font-medium text-emerald-400">${log.action || "-"}</td>
                        <td class="py-3 text-slate-400">${log.details || "-"}</td>
                        <td class="py-3 text-right text-slate-400">${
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
    <div class="space-y-5">
      <!-- Top Summary Cards -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
      <div class="bg-panel border border-slate-800 rounded-2xl p-5 flex flex-col">
        <div class="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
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
        <div class="mt-3 overflow-x-auto overflow-y-auto max-h-[420px] pr-1">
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
