export function renderReports(container, state) {
  const { payments, settings } = state;
  const currency = settings[0]?.currency || "₱";
  const total = payments.reduce((s, p) => s + Number(p.amountPaid || 0), 0);

  container.innerHTML = `
    <div class="bg-panel border border-slate-800 rounded-2xl p-5 mb-5">
      <p class="text-xs text-slate-400">Total Collected Revenue</p>
      <p class="text-2xl font-bold text-emerald-400 mt-1">${currency}${total.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
    </div>
    <div class="bg-panel border border-slate-800 rounded-2xl p-5">
      <h3 class="text-base font-bold text-white mb-4">Settled Invoices</h3>
      ${
        payments.length === 0
          ? `<p class="text-xs text-slate-500">No settled payments yet.</p>`
          : payments
              .map(
                (p) => `
                <div class="flex justify-between py-2.5 border-b border-slate-800/70 text-xs">
                  <span class="text-white">Room ${p.roomNumber} — ${p.guestName} (${p.method})</span>
                  <span class="font-mono text-emerald-300">${currency}${Number(p.amountPaid).toLocaleString()}</span>
                </div>
              `
              )
              .join("")
      }
    </div>
  `;
}
