import { createRecord, updateRecord } from "../services/db.js";

export function renderBillingPos(container, state, helpers, params = {}) {
  const { user, bookings, folioItems, settings } = state;
  const currency = settings[0]?.currency || "₱";
  const taxRate = Number(settings[0]?.taxRate ?? 12);
  const isHkOnly = user.role === "housekeeping";
  const canSettle = ["admin", "front_desk"].includes(user.role);
  const canVoid = user.role === "admin";

  const activeBookings = bookings.filter((b) => b.status === "checked_in");
  if (activeBookings.length === 0) {
    container.innerHTML = `<div class="bg-panel border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-400">No checked-in guests right now.</div>`;
    return;
  }

  const selectedId =
    params.bookingId && activeBookings.some((b) => b.id === params.bookingId)
      ? params.bookingId
      : activeBookings[0].id;
  const currentBooking = activeBookings.find((b) => b.id === selectedId);
  const items = folioItems.filter((f) => f.bookingId === currentBooking.id);
  const subtotal = items.filter((f) => !f.voided).reduce((s, f) => s + Number(f.amount || 0), 0);
  const tax = subtotal * (taxRate / 100);
  const grandTotal = subtotal + tax;

  container.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="space-y-5">
        <div class="bg-panel border border-slate-800 rounded-2xl p-5">
          <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Active Guest Folio</label>
          <select id="folio-select" class="w-full px-3 py-2.5 rounded-lg bg-obsidian border border-slate-700 text-sm text-white">
            ${activeBookings
              .map((b) => `<option value="${b.id}" ${b.id === selectedId ? "selected" : ""}>Room ${b.roomNumber} — ${b.guestName}</option>`)
              .join("")}
          </select>
        </div>

        <div class="bg-panel border border-slate-800 rounded-2xl p-5">
          <h3 class="text-sm font-bold text-white mb-1">${isHkOnly ? "Log Minibar / Damage" : "Post Incidental Charge"}</h3>
          <form id="charge-form" class="space-y-3 mt-3">
            <select id="ch-cat" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white">
              <option value="food_minibar">Minibar / Snacks</option>
              <option value="damage_fee">Room Damage / Missing Item</option>
              ${!isHkOnly ? `<option value="room_service">Room Service / Dining</option>` : ""}
            </select>
            <input id="ch-desc" required placeholder="Item description" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white" />
            <input id="ch-amt" type="number" min="1" step="0.01" required placeholder="Amount (${currency})" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white" />
            <button type="submit" class="w-full py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs cursor-pointer">Add to Folio</button>
          </form>
        </div>
      </div>

      <div class="lg:col-span-2 bg-panel border border-slate-800 rounded-2xl p-6 flex flex-col justify-between">
        <div>
          <div class="flex justify-between items-start pb-4 border-b border-slate-800">
            <div>
              <h3 class="text-lg font-bold text-white">Room ${currentBooking.roomNumber} — ${currentBooking.guestName}</h3>
              <p class="text-xs text-slate-400">Stay: ${currentBooking.checkIn} to ${currentBooking.checkOut}</p>
            </div>
          </div>
          <table class="w-full text-left text-xs mt-4">
            <thead>
              <tr class="border-b border-slate-800 text-slate-400">
                <th class="pb-2">Description</th>
                <th class="pb-2">Posted By</th>
                <th class="pb-2 text-right">Amount</th>
                ${canVoid ? `<th class="pb-2 text-right">Admin</th>` : ""}
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/60">
              ${items
                .map(
                  (i) => `
                  <tr class="${i.voided ? "opacity-40 line-through" : ""}">
                    <td class="py-3 text-slate-200">${i.description}</td>
                    <td class="py-3 text-slate-400">${i.addedBy}</td>
                    <td class="py-3 text-right font-mono text-white">${currency}${Number(i.amount).toLocaleString()}</td>
                    ${
                      canVoid
                        ? `<td class="py-3 text-right">${!i.voided ? `<button data-void="${i.id}" class="px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 cursor-pointer">Void</button>` : "Voided"}</td>`
                        : ""
                    }
                  </tr>
                `
                )
                .join("")}
            </tbody>
          </table>
        </div>

        <div class="mt-6 pt-4 border-t border-slate-800">
          <div class="flex justify-between text-xs text-slate-400 mb-1">
            <span>Subtotal</span><span>${currency}${subtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
          </div>
          <div class="flex justify-between text-xs text-slate-400 mb-2">
            <span>Tax (${taxRate}%)</span><span>${currency}${tax.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
          </div>
          <div class="flex justify-between text-base font-bold text-white mb-4">
            <span>Total Due</span><span class="text-sky-400">${currency}${grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
          </div>
          ${
            canSettle
              ? `<div class="flex gap-2 justify-end">
                  <select id="pay-method" class="px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white">
                    <option>Cash</option>
                    <option>Credit / Debit Card</option>
                    <option>GCash / E-Wallet</option>
                  </select>
                  <button id="settle-btn" class="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer">Settle & Check Out</button>
                </div>`
              : `<p class="text-xs text-amber-300/80 text-right">Read-only folio totals for Housekeeping.</p>`
          }
        </div>
      </div>
    </div>
  `;

  document.getElementById("folio-select").onchange = (e) => helpers.navigateTo("billingPos", { bookingId: e.target.value });
  document.getElementById("charge-form").onsubmit = async (e) => {
    e.preventDefault();
    await createRecord("folio_items", {
      bookingId: currentBooking.id,
      roomNumber: currentBooking.roomNumber,
      description: document.getElementById("ch-desc").value.trim(),
      amount: Number(document.getElementById("ch-amt").value),
      category: document.getElementById("ch-cat").value,
      addedBy: user.name,
      voided: false,
      createdAt: new Date().toISOString()
    });
  };
  container.querySelectorAll("[data-void]").forEach((btn) => {
    btn.onclick = () => updateRecord("folio_items", btn.dataset.void, { voided: true });
  });
  const settleBtn = document.getElementById("settle-btn");
  if (settleBtn) {
    settleBtn.onclick = async () => {
      const method = document.getElementById("pay-method").value;
      await createRecord("payments", {
        bookingId: currentBooking.id,
        roomNumber: currentBooking.roomNumber,
        guestName: currentBooking.guestName,
        amountPaid: grandTotal,
        method,
        processedBy: user.name,
        paidAt: new Date().toISOString()
      });
      await updateRecord("bookings", currentBooking.id, { status: "checked_out" });
      await updateRecord("rooms", currentBooking.roomId, { status: "dirty", rush: true });
      alert(`Settled ${currency}${grandTotal.toFixed(2)} via ${method}. Room ${currentBooking.roomNumber} queued for Housekeeping.`);
    };
  }
}
