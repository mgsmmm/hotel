import { canPerformAction } from "../config/permissions.js";

export function renderReports(container, state) {
  const { user, payments, folioItems, bookings, rooms, settings } = state;
  const currency = settings[0]?.currency || "₱";
  const isFullAdminView = canPerformAction(user.role, "reports", "fullRevenueLogs");

  const todayStr = new Date().toISOString().split("T")[0];

  const visiblePayments = isFullAdminView
    ? [...payments].sort((a, b) => new Date(b.paidAt) - new Date(a.paidAt))
    : payments
        .filter((p) => (p.paidAt || "").startsWith(todayStr))
        .sort((a, b) => new Date(b.paidAt) - new Date(a.paidAt));

  const totalCollected = visiblePayments.reduce(
    (sum, p) => sum + Number(p.amountPaid || 0),
    0
  );
  const totalTax = visiblePayments.reduce(
    (sum, p) => sum + Number(p.taxAmount || 0),
    0
  );

  const byMethod = {
    cash: 0,
    card: 0,
    gcash_ewallet: 0
  };
  visiblePayments.forEach((p) => {
    const m = p.method || "cash";
    byMethod[m] = (byMethod[m] || 0) + Number(p.amountPaid || 0);
  });

  const activeBookingIds = new Set(
    bookings.filter((b) => b.status === "checked_in").map((b) => b.id)
  );
  const openFolioBalance = folioItems
    .filter((f) => activeBookingIds.has(f.bookingId) && !f.voided)
    .reduce((sum, f) => sum + Number(f.amount || 0), 0);

  const occupancyRate =
    rooms.length > 0
      ? Math.round(
          (rooms.filter((r) => r.status === "occupied").length / rooms.length) * 100
        )
      : 0;

  container.innerHTML = `
    <div class="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div>
        <span class="text-xs px-2.5 py-0.5 rounded border ${
          isFullAdminView
            ? "bg-indigo-500/15 text-indigo-300 border-indigo-500/30"
            : "bg-sky-500/15 text-sky-300 border-sky-500/30"
        }">
          ${isFullAdminView ? "Admin Full Revenue & Audit Logs" : `Front Desk Shift Summary (${todayStr})`}
        </span>
      </div>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      <div class="bg-panel border border-slate-800 rounded-2xl p-4">
        <p class="text-xs text-slate-400">${isFullAdminView ? "Total Settled Revenue" : "Today's Shift Collections"}</p>
        <p class="text-2xl font-bold text-emerald-400 mt-1">${currency}${totalCollected.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
        <p class="text-[11px] text-slate-500 mt-1">${visiblePayments.length} settled invoice(s)</p>
      </div>

      <div class="bg-panel border border-slate-800 rounded-2xl p-4">
        <p class="text-xs text-slate-400">Open In-House Folios</p>
        <p class="text-2xl font-bold text-sky-400 mt-1">${currency}${openFolioBalance.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
        <p class="text-[11px] text-slate-500 mt-1">Unsettled running charges</p>
      </div>

      <div class="bg-panel border border-slate-800 rounded-2xl p-4">
        <p class="text-xs text-slate-400">Tax Collected</p>
        <p class="text-2xl font-bold text-white mt-1">${currency}${totalTax.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
        <p class="text-[11px] text-slate-500 mt-1">Included in settled bills</p>
      </div>

      <div class="bg-panel border border-slate-800 rounded-2xl p-4">
        <p class="text-xs text-slate-400">Current Occupancy</p>
        <p class="text-2xl font-bold text-indigo-300 mt-1">${occupancyRate}%</p>
        <p class="text-[11px] text-slate-500 mt-1">${rooms.filter((r) => r.status === "occupied").length} of ${rooms.length} rooms occupied</p>
      </div>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
      <div class="bg-panel border border-slate-800 rounded-xl p-4 flex items-center justify-between">
        <span class="text-xs text-slate-400">Cash Payments</span>
        <span class="text-sm font-bold text-white">${currency}${byMethod.cash.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
      </div>
      <div class="bg-panel border border-slate-800 rounded-xl p-4 flex items-center justify-between">
        <span class="text-xs text-slate-400">Card Payments</span>
        <span class="text-sm font-bold text-white">${currency}${byMethod.card.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
      </div>
      <div class="bg-panel border border-slate-800 rounded-xl p-4 flex items-center justify-between">
        <span class="text-xs text-slate-400">GCash / E-Wallet</span>
        <span class="text-sm font-bold text-white">${currency}${byMethod.gcash_ewallet.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
      </div>
    </div>

    <div class="bg-panel border border-slate-800 rounded-2xl p-5">
      <h3 class="text-base font-bold text-white mb-4">
        ${isFullAdminView ? "All Settled Invoices" : "Today's Settled Invoices"}
      </h3>
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="border-b border-slate-800 text-[11px] uppercase text-slate-400">
              <th class="py-2.5 px-3">Date / Time</th>
              <th class="py-2.5 px-3">Room</th>
              <th class="py-2.5 px-3">Guest</th>
              <th class="py-2.5 px-3">Method</th>
              <th class="py-2.5 px-3">Processed By</th>
              <th class="py-2.5 px-3 text-right">Amount Paid</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/70 text-sm">
            ${
              visiblePayments.length === 0
                ? `<tr><td colspan="6" class="py-8 text-center text-xs text-slate-500">No settled payments recorded yet.</td></tr>`
                : visiblePayments
                    .map(
                      (p) => `
                      <tr class="hover:bg-slate-800/30">
                        <td class="py-3 px-3 text-xs text-slate-400">${new Date(p.paidAt).toLocaleString()}</td>
                        <td class="py-3 px-3 font-semibold text-white">Room ${p.roomNumber}</td>
                        <td class="py-3 px-3 text-slate-200">${p.guestName}</td>
                        <td class="py-3 px-3 text-xs uppercase text-slate-300">${(p.method || "").replace("_", " ")}</td>
                        <td class="py-3 px-3 text-xs text-slate-400">${p.processedBy || "Front Desk"}</td>
                        <td class="py-3 px-3 text-right font-mono font-semibold text-emerald-400">
                          ${currency}${Number(p.amountPaid).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    `
                    )
                    .join("")
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}
