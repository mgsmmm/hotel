import { canPerformAction } from "../config/permissions.js";
import { createRecord, updateRecord } from "../services/db.js";

export function renderBillingPos(container, state, helpers, params = {}) {
  const { user, bookings, folioItems, settings } = state;
  const currency = settings[0]?.currency || "₱";
  const taxRate = Number(settings[0]?.taxRate ?? 12);
  const hotelName = settings[0]?.hotelName || "HotelOS Grand";

  const canSettle = canPerformAction(user.role, "billingPos", "settleBill");
  const canVoidOrDiscount = canPerformAction(user.role, "billingPos", "voidOrDiscount");

  const inHouseBookings = bookings.filter((b) => b.status === "checked_in");

  if (!canSettle) {
    renderHousekeepingChargeOnlyView(container, user, inHouseBookings, currency);
    return;
  }

  const selectedBookingId =
    params.selectedBookingId || inHouseBookings[0]?.id || null;
  const activeBooking = inHouseBookings.find((b) => b.id === selectedBookingId);

  const items = activeBooking
    ? folioItems.filter((f) => f.bookingId === activeBooking.id)
    : [];

  const activeItems = items.filter((f) => !f.voided);
  const subtotal = activeItems.reduce((sum, f) => sum + Number(f.amount || 0), 0);
  const taxAmount = Math.max(0, subtotal * (taxRate / 100));
  const grandTotal = Math.max(0, subtotal + taxAmount);

  container.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="space-y-5">
        <div class="bg-panel border border-slate-800 rounded-2xl p-5">
          <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
            Select Active Guest Folio
          </label>
          <select id="folio-booking-select"
            class="w-full px-3 py-2.5 rounded-lg bg-obsidian border border-slate-700 text-sm text-white">
            ${
              inHouseBookings.length === 0
                ? `<option value="">No checked-in guests</option>`
                : inHouseBookings
                    .map(
                      (b) =>
                        `<option value="${b.id}" ${
                          b.id === selectedBookingId ? "selected" : ""
                        }>Room ${b.roomNumber} — ${b.guestName}</option>`
                    )
                    .join("")
            }
          </select>
        </div>

        ${
          activeBooking
            ? `
          <div class="bg-panel border border-slate-800 rounded-2xl p-5">
            <h3 class="text-sm font-bold text-white mb-1">Post Charge / Adjustment</h3>
            <p class="text-xs text-slate-400 mb-4">Add room service, extensions, minibar, or discounts</p>

            <form id="add-folio-item-form" class="space-y-3">
              <div>
                <label class="block text-xs text-slate-400 mb-1">Charge Type</label>
                <select id="fi-category" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white">
                  <option value="room_charge">Room Extension / Extra Bed</option>
                  <option value="food_minibar">Food / Room Service / Minibar</option>
                  <option value="damage_fee">Damage / Late Checkout Fee</option>
                  ${
                    canVoidOrDiscount
                      ? `<option value="discount">Admin Discount (Negative Amount)</option>`
                      : ""
                  }
                </select>
              </div>
              <div>
                <label class="block text-xs text-slate-400 mb-1">Description</label>
                <input id="fi-desc" type="text" required placeholder="e.g., Airport Transfer, Extra Towel"
                  class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
              </div>
              <div>
                <label class="block text-xs text-slate-400 mb-1">Amount (${currency})</label>
                <input id="fi-amount" type="number" step="0.01" required placeholder="500"
                  class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
              </div>
              <button type="submit"
                class="w-full py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition">
                + Add Line Item
              </button>
            </form>
          </div>
          `
            : ""
        }
      </div>

      <div class="lg:col-span-2 bg-panel border border-slate-800 rounded-2xl p-6">
        ${
          !activeBooking
            ? `<div class="py-16 text-center text-slate-400 text-sm">Check in a guest first to open a billing folio.</div>`
            : `
            <div id="printable-receipt">
              <div class="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-800">
                <div>
                  <span class="text-xs uppercase tracking-wider text-sky-400 font-semibold">${hotelName} — Guest Folio</span>
                  <h3 class="text-xl font-bold text-white mt-0.5">Room ${activeBooking.roomNumber} • ${activeBooking.guestName}</h3>
                  <p class="text-xs text-slate-400 mt-0.5">
                    Check-In: ${activeBooking.checkIn} | Check-Out: ${activeBooking.checkOut} (${activeBooking.nights} Night${activeBooking.nights > 1 ? "s" : ""})
                  </p>
                </div>
                <button id="print-folio-btn" type="button"
                  class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 font-medium">
                  Print Statement
                </button>
              </div>

              <div class="overflow-x-auto my-4">
                <table class="w-full text-left border-collapse">
                  <thead>
                    <tr class="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                      <th class="py-2 px-2">Description</th>
                      <th class="py-2 px-2">Posted By</th>
                      <th class="py-2 px-2 text-right">Amount</th>
                      ${canVoidOrDiscount ? `<th class="py-2 px-2 text-right">Admin</th>` : ""}
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-800/60 text-sm">
                    ${items
                      .map(
                        (item) => `
                        <tr class="${item.voided ? "opacity-40 line-through" : ""}">
                          <td class="py-2.5 px-2">
                            <div class="font-medium text-slate-200">${item.description}</div>
                            <div class="text-[11px] text-slate-500 capitalize">${item.category.replace("_", " ")}</div>
                          </td>
                          <td class="py-2.5 px-2 text-xs text-slate-400">${item.addedBy || "System"}</td>
                          <td class="py-2.5 px-2 text-right font-mono ${
                            Number(item.amount) < 0 ? "text-emerald-400" : "text-slate-100"
                          }">
                            ${currency}${Number(item.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          ${
                            canVoidOrDiscount
                              ? `<td class="py-2.5 px-2 text-right">
                                  ${
                                    !item.voided
                                      ? `<button data-void-id="${item.id}" class="text-[11px] text-rose-400 hover:underline">Void</button>`
                                      : `<span class="text-[10px] text-slate-500">Voided</span>`
                                  }
                                </td>`
                              : ""
                          }
                        </tr>
                      `
                      )
                      .join("")}
                  </tbody>
                </table>
              </div>

              <div class="bg-obsidian/70 border border-slate-800 rounded-xl p-4 space-y-1.5 text-sm">
                <div class="flex justify-between text-slate-400">
                  <span>Subtotal</span>
                  <span>${currency}${subtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                </div>
                <div class="flex justify-between text-slate-400">
                  <span>VAT / Hotel Tax (${taxRate}%)</span>
                  <span>${currency}${taxAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                </div>
                <div class="flex justify-between text-base font-bold text-white pt-2 border-t border-slate-800">
                  <span>Total Amount Due</span>
                  <span class="text-sky-400">${currency}${grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                </div>
              </div>
            </div>

            <form id="settle-checkout-form" class="mt-5 pt-5 border-t border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-3">
              <div class="flex-1">
                <label class="block text-xs text-slate-400 mb-1">Payment Method</label>
                <select id="pay-method" class="w-full px-3 py-2.5 rounded-lg bg-obsidian border border-slate-700 text-sm text-white">
                  <option value="cash">Cash</option>
                  <option value="card">Credit / Debit Card</option>
                  <option value="gcash_ewallet">GCash / Maya / E-Wallet</option>
                </select>
              </div>
              <button type="submit"
                class="px-6 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition">
                Settle Bill & Check Out Room ${activeBooking.roomNumber}
              </button>
            </form>
          `
        }
      </div>
    </div>
  `;

  const selectEl = document.getElementById("folio-booking-select");
  if (selectEl) {
    selectEl.onchange = (e) => {
      helpers.navigateTo("billingPos", { selectedBookingId: e.target.value });
    };
  }

  if (!activeBooking) return;

  const addForm = document.getElementById("add-folio-item-form");
  addForm.onsubmit = async (e) => {
    e.preventDefault();
    const category = document.getElementById("fi-category").value;
    const description = document.getElementById("fi-desc").value.trim();
    let amount = parseFloat(document.getElementById("fi-amount").value);

    if (category === "discount" && amount > 0) {
      amount = -Math.abs(amount);
    }

    await createRecord("folio_items", {
      bookingId: activeBooking.id,
      roomNumber: activeBooking.roomNumber,
      description,
      amount,
      category,
      addedBy: user.name,
      voided: false,
      createdAt: new Date().toISOString()
    });

    addForm.reset();
  };

  container.onclick = async (e) => {
    const voidBtn = e.target.closest("button[data-void-id]");
    if (voidBtn && canVoidOrDiscount) {
      await updateRecord("folio_items", voidBtn.dataset.voidId, { voided: true });
    }
  };

  const printBtn = document.getElementById("print-folio-btn");
  if (printBtn) {
    printBtn.onclick = () => window.print();
  }

  const settleForm = document.getElementById("settle-checkout-form");
  settleForm.onsubmit = async (e) => {
    e.preventDefault();
    const method = document.getElementById("pay-method").value;

    await createRecord("payments", {
      bookingId: activeBooking.id,
      roomNumber: activeBooking.roomNumber,
      guestName: activeBooking.guestName,
      subtotal,
      taxAmount,
      amountPaid: grandTotal,
      method,
      processedBy: user.name,
      paidAt: new Date().toISOString()
    });

    await updateRecord("bookings", activeBooking.id, { status: "checked_out" });
    await updateRecord("rooms", activeBooking.roomId, {
      status: "dirty",
      rush: false
    });

    alert(`Payment of ${currency}${grandTotal.toLocaleString()} settled. Room ${activeBooking.roomNumber} sent to Housekeeping as Dirty.`);
    helpers.navigateTo("roomGrid");
  };
}

function renderHousekeepingChargeOnlyView(container, user, inHouseBookings, currency) {
  container.innerHTML = `
    <div class="max-w-lg mx-auto bg-panel border border-slate-800 rounded-2xl p-6">
      <div class="mb-4">
        <span class="text-xs px-2.5 py-1 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
          Housekeeping Restricted Access
        </span>
        <h3 class="text-lg font-bold text-white mt-2">Log Minibar / Room Damage Fee</h3>
        <p class="text-xs text-slate-400 mt-1">
          Charges posted here are sent directly to Front Desk billing. Guest folio balances are hidden for your role.
        </p>
      </div>

      <form id="hk-billing-form" class="space-y-4">
        <div>
          <label class="block text-xs text-slate-400 mb-1">Occupied Room</label>
          <select id="hk-room-booking" required class="w-full px-3 py-2.5 rounded-lg bg-obsidian border border-slate-700 text-sm text-white">
            ${
              inHouseBookings.length === 0
                ? `<option value="">No occupied rooms right now</option>`
                : inHouseBookings
                    .map(
                      (b) =>
                        `<option value="${b.id}|${b.roomNumber}">Room ${b.roomNumber}</option>`
                    )
                    .join("")
            }
          </select>
        </div>

        <div>
          <label class="block text-xs text-slate-400 mb-1">Charge Category</label>
          <select id="hk-cat" class="w-full px-3 py-2.5 rounded-lg bg-obsidian border border-slate-700 text-sm text-white">
            <option value="food_minibar">Minibar Consumption</option>
            <option value="damage_fee">Damaged / Missing Item</option>
          </select>
        </div>

        <div>
          <label class="block text-xs text-slate-400 mb-1">Item Description</label>
          <input id="hk-desc" type="text" required placeholder="e.g., 1x Beer, Stained Bath Towel"
            class="w-full px-3 py-2.5 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
        </div>

        <div>
          <label class="block text-xs text-slate-400 mb-1">Fee Amount (${currency})</label>
          <input id="hk-amt" type="number" min="1" step="0.01" required placeholder="250"
            class="w-full px-3 py-2.5 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
        </div>

        <button type="submit" ${inHouseBookings.length === 0 ? "disabled" : ""}
          class="w-full py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-semibold text-sm">
          Submit Charge to Front Desk
        </button>
      </form>
    </div>
  `;

  const form = document.getElementById("hk-billing-form");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const [bookingId, roomNumber] = document.getElementById("hk-room-booking").value.split("|");
    const category = document.getElementById("hk-cat").value;
    const description = document.getElementById("hk-desc").value.trim();
    const amount = parseFloat(document.getElementById("hk-amt").value);

    await createRecord("folio_items", {
      bookingId,
      roomNumber,
      description,
      amount,
      category,
      addedBy: `${user.name} (Housekeeping)`,
      voided: false,
      createdAt: new Date().toISOString()
    });

    alert(`Charge posted to Room ${roomNumber}'s Front Desk folio.`);
    form.reset();
  };
}
