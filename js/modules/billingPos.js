import { createRecord, updateRecord } from "../services/db.js";
import { calculateBillBreakdown } from "./guestPortal.js";

const ROLE_LABELS = {
  admin: "Administrator",
  front_desk: "Front Desk Staff",
  housekeeping: "Housekeeping Staff",
  guest: "Hotel Guest"
};

const CHARGE_CATEGORY_LABELS = {
  food_beverage: "Food & Beverage / Room Service",
  minibar: "Minibar",
  laundry: "Laundry & Pressing",
  extra_bed: "Extra Bed / Towels",
  damage_fee: "Incident / Damage Fee"
};

const POS_CATEGORY_ITEMS = {
  food_beverage: [
    { label: "Club Sandwich + Iced Tea", amount: 350 },
    { label: "Breakfast Set", amount: 450 },
    { label: "Bottled Water / Soft Drink", amount: 80 },
    { label: "Custom Item", amount: 0 }
  ],
  minibar: [
    { label: "Assorted Snacks / Chips", amount: 120 },
    { label: "Canned Soda / Juice", amount: 90 },
    { label: "Beer / Beverage", amount: 160 },
    { label: "Custom Item", amount: 0 }
  ],
  laundry: [
    { label: "Wash & Fold (Per Load)", amount: 250 },
    { label: "Pressing / Ironing (Per Piece)", amount: 120 },
    { label: "Express Same-Day Service", amount: 350 },
    { label: "Custom Item", amount: 0 }
  ],
  extra_bed: [
    { label: "Extra Folding Bed", amount: 800 },
    { label: "Extra Towels & Pillows", amount: 150 },
    { label: "Extra Blanket Set", amount: 200 },
    { label: "Custom Item", amount: 0 }
  ],
  damage_fee: [
    { label: "Stained Linen / Towel Fee", amount: 500 },
    { label: "Broken Glassware / Mug", amount: 300 },
    { label: "Lost Room Keycard", amount: 400 },
    { label: "Custom Item", amount: 0 }
  ]
};

export function renderBillingPos(container, state, helpers, params = {}) {
  const { user, rooms = [], bookings = [], folioItems = [], settings = [] } = state;
  const currency = settings[0]?.currency || "₱";
  const taxRate = Number(settings[0]?.taxRate ?? 12);

  const activeBookings = bookings.filter((b) => b.status === "checked_in");
  const selectedBooking =
    activeBookings.find((b) => b.id === params.bookingId) || activeBookings[0] || null;

  const items = selectedBooking
    ? folioItems.filter((f) => f.bookingId === selectedBooking.id)
    : [];

  const activeCharges = items.filter((f) => !f.voided);
  const matchingRoom = selectedBooking
    ? rooms.find((r) => r.id === selectedBooking.roomId || r.roomNumber === selectedBooking.roomNumber)
    : null;
  const nights = Math.max(1, Number(selectedBooking?.nights || 1));
  const fallbackRoomSub = Number(matchingRoom?.rate || 0) * nights;

  const hasRoomFolioItem = activeCharges.some(
    (f) => f.category === "room_stay" || /room stay/i.test(f.description || "")
  );
  const baseRoomSubtotal = !selectedBooking || hasRoomFolioItem
    ? 0
    : Number(selectedBooking.roomSubtotal || 0) > 0
    ? Number(selectedBooking.roomSubtotal)
    : fallbackRoomSub;

  const addOnSubtotal = activeCharges.reduce((sum, f) => sum + Number(f.amount || 0), 0);
  const grossSubtotal = Math.round((baseRoomSubtotal + addOnSubtotal) * 100) / 100;
  const isPwdSenior = Boolean(
    selectedBooking?.isPwdSenior || Number(selectedBooking?.pwdSeniorDiscount || 0) > 0
  );
  const paidSoFar = Math.round(
    Number(selectedBooking?.amountPaid ?? selectedBooking?.downpaymentPaid ?? 0) * 100
  ) / 100;

  const {
    pwdSeniorDiscount,
    discountedSubtotal: subtotal,
    effectiveTaxRate,
    tax,
    totalBill: grandTotal,
    balanceDue
  } = calculateBillBreakdown({
    grossSubtotal,
    taxRate,
    isPwdSenior,
    amountPaid: paidSoFar
  });

  const initialCat = "food_beverage";
  const initialCatItems = POS_CATEGORY_ITEMS[initialCat] || [];

  container.innerHTML = `
    <style>
      #pos-amount::-webkit-outer-spin-button,
      #pos-amount::-webkit-inner-spin-button,
      #pos-qty::-webkit-outer-spin-button,
      #pos-qty::-webkit-inner-spin-button {
        -webkit-appearance: none;
        margin: 0;
      }
      #pos-amount,
      #pos-qty {
        -moz-appearance: textfield;
      }
    </style>
    <div class="w-full min-h-[calc(100vh-7.5rem)] min-h-[calc(100dvh-7.5rem)] lg:h-[calc(100vh-7.5rem)] lg:h-[calc(100dvh-7.5rem)] min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div class="lg:col-span-5 flex flex-col gap-5 min-h-0 lg:overflow-y-auto">
        <div class="bg-panel border border-slate-800 rounded-2xl p-5 shrink-0">
          <h3 class="text-base font-bold text-white mb-1">Active Guest Billing</h3>
          <p class="text-xs text-slate-400 mb-3">Select an occupied room to post charges or settle bill</p>
          <select id="folio-booking-select" class="w-full px-3 py-2.5 rounded-lg bg-obsidian border border-slate-700 text-sm text-white">
            ${
              activeBookings.length === 0
                ? `<option value="">No checked-in guests right now</option>`
                : activeBookings
                    .map(
                      (b) =>
                        `<option value="${b.id}" ${selectedBooking?.id === b.id ? "selected" : ""}>Room ${b.roomNumber} — ${b.guestName}</option>`
                    )
                    .join("")
            }
          </select>
        </div>

        <div class="bg-panel border border-slate-800 rounded-2xl p-5 shrink-0">
          <h3 class="text-base font-bold text-white mb-1">Add Incidental / POS Charge</h3>
          <p class="text-xs text-slate-400 mb-4">Post room service, minibar, laundry, or damage fees</p>

          <form id="pos-charge-form" class="space-y-3">
            <div>
              <label class="block text-xs text-slate-400 mb-1">Charge Category</label>
              <select id="pos-cat" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white">
                <option value="food_beverage">Food & Beverage</option>
                <option value="minibar">Minibar</option>
                <option value="laundry">Laundry</option>
                <option value="extra_bed">Extra Bed / Towels</option>
                <option value="damage_fee">Damage Fee</option>
              </select>
            </div>
            <div>
              <label class="block text-xs text-slate-400 mb-1">Select Item</label>
              <select id="pos-item-select" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white">
                ${initialCatItems
                  .map(
                    (it, idx) =>
                      `<option value="${idx}">${it.label}${it.amount > 0 ? ` (${currency}${it.amount.toLocaleString()})` : ""}</option>`
                  )
                  .join("")}
              </select>
            </div>
            <div>
              <label class="block text-xs text-slate-400 mb-1">Item Description</label>
              <input id="pos-desc" required maxlength="100" value="${initialCatItems[0]?.label || ""}" placeholder="e.g. Club Sandwich + Iced Tea" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
            </div>
            <div>
              <label class="block text-xs text-slate-400 mb-1">Quantity</label>
              <div class="flex items-center rounded-lg bg-obsidian border border-slate-700 focus-within:border-sky-400 overflow-hidden">
                <input id="pos-qty" type="number" min="1" value="1"
                  class="w-full px-3 py-2 bg-transparent text-sm font-mono text-white focus:outline-none" />
                <div class="flex flex-col border-l border-slate-700 divide-y divide-slate-700 shrink-0">
                  <button type="button" id="pos-qty-inc" title="Increase quantity (+1)" aria-label="Increase quantity by 1"
                    class="px-2.5 py-1 hover:bg-slate-800 text-[9px] leading-none text-sky-300 transition cursor-pointer">
                    ▲
                  </button>
                  <button type="button" id="pos-qty-dec" title="Decrease quantity (-1)" aria-label="Decrease quantity by 1"
                    class="px-2.5 py-1 hover:bg-slate-800 text-[9px] leading-none text-sky-300 transition cursor-pointer">
                    ▼
                  </button>
                </div>
              </div>
            </div>
            <div>
              <div class="flex items-center justify-between mb-1">
                <label class="block text-xs text-slate-400">Amount (${currency})</label>
                <span id="pos-unit-hint" class="text-[11px] font-mono text-slate-400">${currency}0.00 / item</span>
              </div>
              <input id="pos-amount" type="number" min="0.01" step="any" required value="${initialCatItems[0]?.amount || ""}" placeholder="350" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm font-mono text-white focus:outline-none focus:border-sky-400" />
            </div>
            <button type="submit" id="pos-submit-btn" ${!selectedBooking ? "disabled" : ""}
              class="w-full py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-semibold text-xs cursor-pointer">
              Post Charge to Folio
            </button>
          </form>
        </div>
      </div>

      <div class="lg:col-span-7 bg-panel border border-slate-800 rounded-2xl p-6 flex flex-col min-h-[340px] lg:min-h-0">
        ${
          !selectedBooking
            ? `<div class="flex-1 flex items-center justify-center text-center text-sm text-slate-400">Check in a guest first to generate an active billing folio.</div>`
            : `
              <div class="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-800 shrink-0">
                <div>
                  <span class="text-[11px] uppercase tracking-wider text-sky-400 font-semibold">Statement of Account</span>
                  <div class="flex items-center gap-2 flex-wrap mt-0.5">
                    <h3 class="text-xl font-bold text-white">Room ${selectedBooking.roomNumber} — ${selectedBooking.guestName}</h3>
                    ${
                      isPwdSenior
                        ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-violet-500/15 text-violet-300 border border-violet-500/30">
                            PWD / Senior Discount Applied
                          </span>`
                        : ""
                    }
                  </div>
                  <p class="text-xs text-slate-400 mt-1">Stay: ${selectedBooking.checkIn} → ${selectedBooking.checkOut} (${nights} night(s))</p>
                </div>
                <div class="text-right">
                  <p class="text-xs text-slate-400">Remaining Balance Due</p>
                  <p class="text-2xl font-bold text-emerald-400">${currency}${balanceDue.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
                </div>
              </div>

              <div class="my-4 space-y-2 flex-1 min-h-0 overflow-y-auto pr-1">
                ${
                  baseRoomSubtotal > 0
                    ? `
                      <div class="flex items-center justify-between p-3 rounded-xl bg-obsidian/70 border border-slate-800 text-xs">
                        <div>
                          <p class="font-medium text-slate-200">Room Stay (${nights} night(s))</p>
                          <p class="text-[11px] text-slate-500">From reservation rate</p>
                        </div>
                        <span class="font-mono font-semibold text-white">${currency}${baseRoomSubtotal.toLocaleString()}</span>
                      </div>
                    `
                    : ""
                }
                ${
                  items.length === 0 && baseRoomSubtotal === 0
                    ? `<p class="text-xs text-slate-500 py-6 text-center">No charges posted yet.</p>`
                    : items
                        .map(
                          (f) => `
                          <div class="flex items-center justify-between p-3 rounded-xl bg-obsidian/70 border border-slate-800 text-xs ${f.voided ? "opacity-45 line-through" : ""}">
                            <div>
                              <p class="font-medium text-slate-200">${f.description}${Number(f.qty || 1) > 1 ? ` <span class="text-sky-300 font-mono">×${Number(f.qty)}</span>` : ""}</p>
                              <p class="text-[11px] text-slate-500">Added by ${f.addedBy || "Staff"}${f.voided ? ` • Voided by ${f.voidedBy || "Staff"}` : ""}</p>
                            </div>
                            <div class="flex items-center gap-3">
                              <span class="font-mono font-semibold text-white">${currency}${Number(f.amount).toLocaleString()}</span>
                              ${
                                !f.voided
                                  ? `<button type="button" data-void-item="${f.id}" class="text-[11px] text-rose-400 hover:underline cursor-pointer">Void</button>`
                                  : `<span class="text-[10px] text-rose-400">VOID</span>`
                              }
                            </div>
                          </div>
                        `
                        )
                        .join("")
                }
              </div>

              <div class="border-t border-slate-800 pt-4 space-y-1.5 text-xs shrink-0">
                <div class="flex justify-between text-slate-400">
                  <span>Gross Subtotal</span>
                  <span>${currency}${grossSubtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                </div>
                ${
                  isPwdSenior
                    ? `
                      <div class="flex justify-between text-violet-300 font-medium">
                        <span>PWD / Senior Discount (20%)</span>
                        <span>-${currency}${pwdSeniorDiscount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                      </div>
                      <div class="flex justify-between text-slate-400">
                        <span>Net Subtotal</span>
                        <span>${currency}${subtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                      </div>
                    `
                    : ""
                }
                <div class="flex justify-between text-slate-400">
                  <span>VAT / Service Tax (${effectiveTaxRate}%)</span>
                  <span>${currency}${tax.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                </div>
                <div class="flex justify-between text-sm font-bold text-white pt-2 border-t border-slate-800/80">
                  <span>100% of Bill (Grand Total)</span>
                  <span>${currency}${grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                </div>
                ${
                  paidSoFar > 0
                    ? `
                      <div class="flex justify-between text-sky-400 font-medium">
                        <span>Less: Paid at Check-In / Deposit</span>
                        <span>-${currency}${paidSoFar.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                      </div>
                      <div class="flex justify-between text-sm font-bold text-emerald-400 pt-1.5 border-t border-slate-800/80">
                        <span>Remaining Balance Due</span>
                        <span>${currency}${balanceDue.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                      </div>
                    `
                    : ""
                }
              </div>

              <form id="settle-form" class="mt-5 pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div class="flex items-center gap-2">
                  <label class="text-xs text-slate-400">Payment Method:</label>
                  <select id="pay-method" class="px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white">
                    <option value="Cash">Cash</option>
                    <option value="Credit / Debit Card">Credit / Debit Card</option>
                    <option value="GCash / E-Wallet">GCash / E-Wallet</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                </div>
                <button type="submit" id="settle-submit-btn"
                  class="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-semibold text-xs cursor-pointer shadow-lg shadow-emerald-500/20">
                  Settle Bill & Check Out Guest
                </button>
              </form>
            `
        }
      </div>
    </div>
  `;

  const sel = document.getElementById("folio-booking-select");
  if (sel) {
    sel.onchange = () => helpers.navigateTo("billingPos", { bookingId: sel.value });
  }

  const catSelect = document.getElementById("pos-cat");
  const itemSelect = document.getElementById("pos-item-select");
  const descInput = document.getElementById("pos-desc");
  const qtyInput = document.getElementById("pos-qty");
  const qtyIncBtn = document.getElementById("pos-qty-inc");
  const qtyDecBtn = document.getElementById("pos-qty-dec");
  const amountInput = document.getElementById("pos-amount");
  const unitHint = document.getElementById("pos-unit-hint");

  let unitPrice = Number(initialCatItems[0]?.amount || 0);

  function getSanitizedQty() {
    const parsed = parseInt(qtyInput?.value, 10);
    return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
  }

  function formatUnitHint(val) {
    return `${currency}${Number(val || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })} / item`;
  }

  function syncChargeFromQtyAndUnit() {
    const qty = getSanitizedQty();
    if (qtyInput) qtyInput.value = String(qty);
    const total = Math.max(0, Math.round(unitPrice * qty * 100) / 100);
    if (amountInput) amountInput.value = total > 0 ? String(total) : "";
    if (unitHint) unitHint.textContent = formatUnitHint(unitPrice);
  }

  function populateItemsForCategory(catKey) {
    const list = POS_CATEGORY_ITEMS[catKey] || [];
    if (itemSelect) {
      itemSelect.innerHTML = list
        .map(
          (it, idx) =>
            `<option value="${idx}">${it.label}${it.amount > 0 ? ` (${currency}${it.amount.toLocaleString()})` : ""}</option>`
        )
        .join("");
    }
    const first = list[0];
    if (first && first.label !== "Custom Item") {
      if (descInput) descInput.value = first.label;
      unitPrice = Number(first.amount || 0);
    } else {
      if (descInput) descInput.value = "";
      unitPrice = 0;
    }
    syncChargeFromQtyAndUnit();
  }

  if (catSelect) {
    catSelect.onchange = () => {
      populateItemsForCategory(catSelect.value);
    };
  }

  if (itemSelect) {
    itemSelect.onchange = () => {
      const catKey = catSelect?.value || initialCat;
      const list = POS_CATEGORY_ITEMS[catKey] || [];
      const chosen = list[Number(itemSelect.value)];
      if (!chosen) return;
      if (chosen.label === "Custom Item") {
        if (descInput) {
          descInput.value = "";
          descInput.focus();
        }
        unitPrice = 0;
      } else {
        if (descInput) descInput.value = chosen.label;
        unitPrice = Number(chosen.amount || 0);
      }
      syncChargeFromQtyAndUnit();
    };
  }

  if (qtyIncBtn) {
    qtyIncBtn.onclick = () => {
      const nextQty = getSanitizedQty() + 1;
      if (qtyInput) qtyInput.value = String(nextQty);
      syncChargeFromQtyAndUnit();
    };
  }

  if (qtyDecBtn) {
    qtyDecBtn.onclick = () => {
      const nextQty = Math.max(1, getSanitizedQty() - 1);
      if (qtyInput) qtyInput.value = String(nextQty);
      syncChargeFromQtyAndUnit();
    };
  }

  if (qtyInput) {
    qtyInput.oninput = () => {
      const raw = qtyInput.value.trim();
      if (raw === "") {
        if (amountInput) amountInput.value = "";
        return;
      }
      const qty = getSanitizedQty();
      const total = Math.max(0, Math.round(unitPrice * qty * 100) / 100);
      if (amountInput) amountInput.value = total > 0 ? String(total) : "";
    };
    qtyInput.onblur = () => {
      syncChargeFromQtyAndUnit();
    };
  }

  if (amountInput) {
    amountInput.oninput = () => {
      const qty = getSanitizedQty();
      const enteredTotal = Math.max(0, Number(amountInput.value || 0));
      unitPrice = qty > 0 ? Math.round((enteredTotal / qty) * 100) / 100 : enteredTotal;
      if (unitHint) unitHint.textContent = formatUnitHint(unitPrice);
    };
  }

  if (unitHint) unitHint.textContent = formatUnitHint(unitPrice);

  let isPostingCharge = false;
  let voidingItemId = null;
  let isSettlingBill = false;

  const posForm = document.getElementById("pos-charge-form");
  if (posForm && selectedBooking) {
    posForm.onsubmit = async (e) => {
      e.preventDefault();
      if (isPostingCharge) return;
      isPostingCharge = true;

      const posBtn = document.getElementById("pos-submit-btn");
      if (posBtn) {
        posBtn.disabled = true;
        posBtn.textContent = "Posting...";
      }

      try {
        const baseDesc = descInput?.value.trim() || "";
        const qty = getSanitizedQty();
        const amount = Number(amountInput?.value);
        const category = catSelect?.value || initialCat;
        const categoryLabel = CHARGE_CATEGORY_LABELS[category] || category;
        const roleLabel = ROLE_LABELS[user.role] || user.role;

        if (!baseDesc || !Number.isFinite(amount) || amount <= 0) {
          alert("Please enter a valid description and positive amount.");
          return;
        }

        const resolvedUnitPrice =
          unitPrice > 0 ? unitPrice : Math.round((amount / qty) * 100) / 100;
        const description = qty > 1 ? `${baseDesc} (x${qty})` : baseDesc;

        await createRecord("folio_items", {
          bookingId: selectedBooking.id,
          roomNumber: selectedBooking.roomNumber,
          description,
          amount,
          unitPrice: resolvedUnitPrice,
          qty,
          category,
          addedBy: user.name,
          addedByRole: roleLabel,
          voided: false,
          createdAt: new Date().toISOString()
        });

        await createRecord("audit_logs", {
          action: "Posted Charge",
          target: `Room ${selectedBooking.roomNumber} (${selectedBooking.guestName})`,
          details: `${categoryLabel}: ${description} — ${currency}${amount.toLocaleString()}`,
          actorName: user.name,
          actorUsername: user.username,
          actorRole: roleLabel,
          createdAt: new Date().toISOString()
        });

        if (qtyInput) qtyInput.value = "1";
        populateItemsForCategory(category);
      } catch (err) {
        console.error("Failed to post charge:", err);
        alert(err?.message || "Failed to post charge.");
      } finally {
        isPostingCharge = false;
        if (posBtn) {
          posBtn.disabled = !selectedBooking;
          posBtn.textContent = "Post Charge to Folio";
        }
      }
    };
  }

  container.querySelectorAll("[data-void-item]").forEach((btn) => {
    btn.onclick = async () => {
      const itemId = btn.dataset.voidItem;
      if (!itemId || voidingItemId === itemId || isSettlingBill) return;
      voidingItemId = itemId;
      btn.disabled = true;
      btn.textContent = "Voiding...";

      try {
        const targetItem = items.find((x) => x.id === itemId);
        if (!targetItem || targetItem.voided) return;
        const roleLabel = ROLE_LABELS[user.role] || user.role;

        await updateRecord("folio_items", itemId, {
          voided: true,
          voidedBy: user.name,
          voidedByRole: roleLabel
        });

        await createRecord("audit_logs", {
          action: "Voided Charge",
          target: `Room ${selectedBooking.roomNumber} (${selectedBooking.guestName})`,
          details: `${targetItem.description} (${currency}${Number(targetItem.amount).toLocaleString()})`,
          actorName: user.name,
          actorUsername: user.username,
          actorRole: roleLabel,
          createdAt: new Date().toISOString()
        });
      } catch (err) {
        console.error("Failed to void item:", err);
        alert(err?.message || "Failed to void charge.");
        btn.disabled = false;
        btn.textContent = "Void";
      } finally {
        if (voidingItemId === itemId) voidingItemId = null;
      }
    };
  });

  const settleForm = document.getElementById("settle-form");
  if (settleForm && selectedBooking) {
    settleForm.onsubmit = async (e) => {
      e.preventDefault();
      if (isSettlingBill) return;
      isSettlingBill = true;

      const settleBtn = document.getElementById("settle-submit-btn");
      if (settleBtn) {
        settleBtn.disabled = true;
        settleBtn.textContent = "Settling & Checking Out...";
      }

      try {
        const latestBooking = bookings.find((b) => b.id === selectedBooking.id) || selectedBooking;
        if (latestBooking.status === "checked_out") {
          alert(`Room ${selectedBooking.roomNumber} is already checked out.`);
          helpers.navigateTo("roomGrid");
          return;
        }

        const method = document.getElementById("pay-method").value;
        const receiptNo = "OR-" + Math.floor(100000 + Math.random() * 900000);
        const roleLabel = ROLE_LABELS[user.role] || user.role;
        const nowIso = new Date().toISOString();
        const paymentType = paidSoFar > 0 ? "Final Balance Settlement" : "Full Check-Out Payment";
        const addOnSummary = activeCharges.length > 0 ? ` + ${activeCharges.length} folio item(s)` : "";
        const paymentDescription = `${paymentType} for Room ${selectedBooking.roomNumber} (${selectedBooking.checkIn} → ${selectedBooking.checkOut})${addOnSummary}`;

        await createRecord("payments", {
          receiptNo,
          bookingId: selectedBooking.id,
          roomNumber: selectedBooking.roomNumber,
          guestName: selectedBooking.guestName,
          isPwdSenior,
          pwdSeniorDiscount,
          paymentType,
          paymentSource: "Front Desk / POS Checkout",
          description: paymentDescription,
          subtotal,
          tax,
          totalPaid: balanceDue,
          method,
          processedBy: user.name,
          processedUsername: user.username,
          processedRole: roleLabel,
          paidAt: nowIso
        });

        await createRecord("audit_logs", {
          action: "Settled Payment & Check-Out",
          target: `Room ${selectedBooking.roomNumber} (${selectedBooking.guestName})`,
          details: `${receiptNo} • ${paymentType} • ${currency}${balanceDue.toLocaleString(undefined, { minimumFractionDigits: 2 })} via ${method}`,
          actorName: user.name,
          actorUsername: user.username,
          actorRole: roleLabel,
          createdAt: nowIso
        });

        await updateRecord("bookings", selectedBooking.id, {
          status: "checked_out",
          amountPaid: grandTotal,
          paymentStatus: "paid",
          checkedOutBy: user.name,
          checkedOutAt: nowIso
        });

        if (selectedBooking.roomId) {
          await updateRecord("rooms", selectedBooking.roomId, {
            status: "dirty",
            rush: true,
            updatedBy: user.name
          });
        }

        helpers.openModal(`
          <div class="text-center space-y-3">
            <div class="inline-flex items-center justify-center w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-300 text-xl font-bold">✓</div>
            <h3 class="text-lg font-bold text-white">Payment Settled & Checked Out</h3>
            <p class="text-xs text-slate-400">Official Receipt: <span class="font-mono text-sky-300">${receiptNo}</span></p>
            <div class="p-4 rounded-xl bg-obsidian border border-slate-800 text-left text-xs space-y-1.5">
              <p><span class="text-slate-400">Guest:</span> <strong class="text-white">${selectedBooking.guestName}</strong></p>
              <p><span class="text-slate-400">Room:</span> <strong class="text-white">Room ${selectedBooking.roomNumber}</strong> (Moved to Housekeeping Rush Queue)</p>
              ${
                isPwdSenior
                  ? `<p><span class="text-slate-400">PWD / Senior Discount (20%):</span> <strong class="text-violet-300">-${currency}${pwdSeniorDiscount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong></p>`
                  : ""
              }
              <p><span class="text-slate-400">100% of Bill:</span> <strong class="text-white">${currency}${grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong></p>
              ${
                paidSoFar > 0
                  ? `<p><span class="text-slate-400">Paid at Check-In / Deposit:</span> <strong class="text-sky-300">-${currency}${paidSoFar.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong></p>`
                  : ""
              }
              <p><span class="text-slate-400">Balance Settled Now:</span> <strong class="text-emerald-400">${currency}${balanceDue.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong> (${method})</p>
              <p><span class="text-slate-400">Processed By:</span> <strong class="text-sky-300">${user.name}</strong> <span class="text-slate-400">(${roleLabel})</span></p>
            </div>
            <button id="close-receipt-modal" class="w-full py-2.5 rounded-xl bg-sky-500 text-slate-950 font-semibold text-xs cursor-pointer">Done</button>
          </div>
        `);
        document.getElementById("close-receipt-modal").onclick = () => {
          helpers.closeModal();
          helpers.navigateTo("roomGrid");
        };
      } catch (err) {
        console.error("Failed to settle bill:", err);
        isSettlingBill = false;
        if (settleBtn) {
          settleBtn.disabled = false;
          settleBtn.textContent = "Settle Bill & Check Out Guest";
        }
        alert(err?.message || "Failed to settle bill and check out guest.");
      }
    };
  }
}
