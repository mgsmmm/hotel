let staffFilter = "ALL";

export function renderReports(container, state, helpers) {
  const { rooms, bookings, payments, settings } = state;
  const auditLogs = state.auditLogs || [];
  const currency = settings[0]?.currency || "₱";

  const sortedPayments = [...payments].sort(
    (a, b) => new Date(b.paidAt || 0) - new Date(a.paidAt || 0)
  );

  const sortedLogs = [...auditLogs].sort(
    (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
  );

  // Collect all unique staff/admin names across payments and audit logs
  const actorNames = Array.from(
    new Set([
      ...sortedPayments.map((p) => p.processedBy).filter(Boolean),
      ...sortedLogs.map((l) => l.actorName).filter(Boolean)
    ])
  ).sort((a, b) => a.localeCompare(b));

  const filteredPayments =
    staffFilter === "ALL"
      ? sortedPayments
      : sortedPayments.filter((p) => (p.processedBy || "Front Desk") === staffFilter);

  const filteredLogs =
    staffFilter === "ALL"
      ? sortedLogs
      : sortedLogs.filter((l) => (l.actorName || "Staff") === staffFilter);

  const totalRevenue = filteredPayments.reduce((s, p) => s + Number(p.totalPaid || 0), 0);
  const occupiedCount = rooms.filter((r) => r.status === "occupied").length;
  const occupancyRate = rooms.length ? Math.round((occupiedCount / rooms.length) * 100) : 0;

  container.innerHTML = `
    <div class="space-y-6">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div class="bg-panel border border-slate-800 rounded-2xl p-5">
          <p class="text-xs text-slate-400">Collected Revenue${staffFilter !== "ALL" ? ` (${staffFilter})` : ""}</p>
          <p class="text-2xl font-bold text-emerald-400 mt-1">${currency}${totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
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

      <!-- Payment & Settlement Logs -->
      <div class="bg-panel border border-slate-800 rounded-2xl p-5">
        <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 class="text-base font-bold text-white">Payment & Settlement Logs</h3>
            <p class="text-[11px] text-slate-400">Shows which Staff or Admin settled each guest payment</p>
          </div>

          <div class="flex items-center gap-2">
            <label class="text-xs text-slate-400">Filter by Staff/Admin:</label>
            <select id="report-staff-filter" class="px-3 py-1.5 rounded-lg bg-obsidian border border-slate-700 text-xs text-white">
              <option value="ALL" ${staffFilter === "ALL" ? "selected" : ""}>All Staff & Admins</option>
              ${actorNames
                .map(
                  (name) =>
                    `<option value="${name}" ${staffFilter === name ? "selected" : ""}>${name}</option>`
                )
                .join("")}
            </select>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead>
              <tr class="border-b border-slate-800 text-slate-400">
                <th class="pb-3">Receipt #</th>
                <th class="pb-3">Room</th>
                <th class="pb-3">Guest</th>
                <th class="pb-3">Method</th>
                <th class="pb-3">Processed By (Staff / Admin)</th>
                <th class="pb-3">Date & Time</th>
                <th class="pb-3 text-right">Amount Paid</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/70">
              ${
                filteredPayments.length === 0
                  ? `<tr><td colspan="7" class="py-8 text-center text-slate-500">No settled receipts recorded yet.</td></tr>`
                  : filteredPayments
                      .map(
                        (p) => `
                        <tr>
                          <td class="py-3 font-mono text-sky-300">${p.receiptNo}</td>
                          <td class="py-3 font-bold text-white">Room ${p.roomNumber}</td>
                          <td class="py-3 text-slate-300">${p.guestName}</td>
                          <td class="py-3 text-slate-400">${p.method}</td>
                          <td class="py-3">
                            <span class="font-semibold text-white">${p.processedBy || "Front Desk"}</span>
                            ${
                              p.processedRole
                                ? `<span class="ml-1.5 px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 text-[10px] font-medium">${p.processedRole}</span>`
                                : ""
                            }
                          </td>
                          <td class="py-3 text-slate-400">${p.paidAt ? new Date(p.paidAt).toLocaleString() : "-"}</td>
                          <td class="py-3 text-right font-mono font-bold text-emerald-400">${currency}${Number(p.totalPaid).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                        </tr>
                      `
                      )
                      .join("")
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- Staff & Admin Update Audit Trail -->
      <div class="bg-panel border border-slate-800 rounded-2xl p-5">
        <div class="mb-4">
          <h3 class="text-base font-bold text-white">Staff & Admin Activity Audit Log</h3>
          <p class="text-[11px] text-slate-400">Tracks who updated bookings, room statuses, rates, accounts, and charges</p>
        </div>

        <div class="overflow-x-auto max-h-80 overflow-y-auto">
          <table class="w-full text-left text-xs">
            <thead>
              <tr class="border-b border-slate-800 text-slate-400">
                <th class="pb-3">Updated By</th>
                <th class="pb-3">Action</th>
                <th class="pb-3">Target</th>
                <th class="pb-3">Details</th>
                <th class="pb-3 text-right">Date & Time</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/70">
              ${
                filteredLogs.length === 0
                  ? `<tr><td colspan="5" class="py-8 text-center text-slate-500">No activity logs recorded yet. Updates made by staff or admin will appear here automatically.</td></tr>`
                  : filteredLogs
                      .map(
                        (log) => `
                        <tr>
                          <td class="py-3">
                            <span class="font-semibold text-white">${log.actorName || "Staff"}</span>
                            ${
                              log.actorRole
                                ? `<span class="ml-1.5 px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 text-[10px] font-medium">${log.actorRole}</span>`
                                : ""
                            }
                          </td>
                          <td class="py-3 font-medium text-sky-300">${log.action}</td>
                          <td class="py-3 text-slate-200">${log.target || "-"}</td>
                          <td class="py-3 text-slate-400">${log.details || "-"}</td>
                          <td class="py-3 text-right text-slate-400">${log.createdAt ? new Date(log.createdAt).toLocaleString() : "-"}</td>
                        </tr>
                      `
                      )
                      .join("")
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const filterEl = document.getElementById("report-staff-filter");
  if (filterEl) {
    filterEl.onchange = (e) => {
      staffFilter = e.target.value;
      renderReports(container, state, helpers);
    };
  }
}
