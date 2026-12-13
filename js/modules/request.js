import { createRecord, updateRecord } from "../services/db.js";

export const REQUEST_PRESETS = [
  { label: "Extra Towels & Pillows (Complimentary)", category: "Housekeeping", amount: 0 },
  { label: "Room Cleaning / Turndown Service (Complimentary)", category: "Housekeeping", amount: 0 },
  { label: "Maintenance / AC or Wi-Fi Check (Complimentary)", category: "Maintenance", amount: 0 },
  { label: "Extra Folding Bed (₱800)", category: "Extra Bed", amount: 800 },
  { label: "Breakfast in Bed Set (₱450)", category: "Food & Beverage", amount: 450 },
  { label: "Late Check-Out Extension — 2 Hours (₱600)", category: "Front Desk", amount: 600 },
  { label: "Custom Request (Describe below)", category: "General", amount: 0 }
];

function fmtMoney(currency, val) {
  return `${currency}${Number(val || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function isBookingActive(booking) {
  if (!booking) return false;
  const st = String(booking.status || "").toLowerCase();
  return st !== "checked_out" && st !== "cancelled" && st !== "canceled";
}

async function postRequestChargeToFolio(req, user, currency) {
  const chargeAmount = Number(req.amount || 0);
  if (chargeAmount <= 0 || req.billedToFolio || !req.bookingId) return false;

  const qty = Math.max(1, parseInt(req.qty ?? 1, 10) || 1);
  const unitPrice =
    Number(req.unitPrice) > 0
      ? Number(req.unitPrice)
      : Math.round((chargeAmount / qty) * 100) / 100;

  const nowIso = new Date().toISOString();
  await createRecord("folio_items", {
    bookingId: req.bookingId,
    roomNumber: req.roomNumber,
    guestName: req.guestName || "",
    description:
      qty > 1
        ? `Guest Request: ${req.requestType} (x${qty})`
        : `Guest Request: ${req.requestType}`,
    amount: chargeAmount,
    unitPrice,
    qty,
    category: "guest_request",
    addedBy: user.name,
    addedByRole: user.role,
    voided: false,
    createdAt: nowIso
  });

  if (req.id) {
    await updateRecord("guest_requests", req.id, {
      billedToFolio: true,
      billedAt: nowIso
    });
  }

  await createRecord("audit_logs", {
    action: "Posted Guest Request Charge",
    target: `Room ${req.roomNumber} (${req.guestName})`,
    details: `${req.requestType}${qty > 1 ? ` ×${qty}` : ""} (+${fmtMoney(currency, chargeAmount)} added to folio)`,
    actorName: user.name,
    actorUsername: user.username,
    actorRole: user.role,
    createdAt: nowIso
  });

  return true;
}

export function renderRequests(container, state, helpers, params = {}) {
  const {
    user,
    bookings = [],
    guestRequests = [],
    settings = []
  } = state;

  const currency = settings[0]?.currency || "₱";
  const isStaff = ["admin", "front_desk", "housekeeping"].includes(user?.role);

  if (!isStaff) {
    container.innerHTML = `
      <div class="max-w-xl mx-auto bg-panel border border-slate-800 rounded-2xl p-8 text-center shadow-xl">
        <h3 class="text-lg font-bold text-white">Staff Access Only</h3>
        <p class="text-xs text-slate-400 mt-1.5 leading-relaxed">
          Guest requests are handled by front desk and housekeeping staff. Please call or approach the front desk for room assistance.
        </p>
      </div>
    `;
    return;
  }

  const activeBookings = bookings.filter(isBookingActive);
  const activeBookingIds = new Set(activeBookings.map((b) => b.id));

  const visibleRequests = guestRequests
    .filter((r) => !r.bookingId || activeBookingIds.has(r.bookingId))
    .sort((a, b) =>
      String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
    );

  const defaultBookingId = params?.bookingId || activeBookings[0]?.id || "";

  container.innerHTML = `
    <style>
      #sr-amount::-webkit-outer-spin-button,
      #sr-amount::-webkit-inner-spin-button,
      #sr-qty::-webkit-outer-spin-button,
      #sr-qty::-webkit-inner-spin-button {
        -webkit-appearance: none;
        margin: 0;
      }
      #sr-amount,
      #sr-qty {
        -moz-appearance: textfield;
      }
    </style>
    <div class="w-full min-h-[calc(100vh-7.5rem)] min-h-[calc(100dvh-7.5rem)] lg:h-[calc(100vh-7.5rem)] lg:h-[calc(100dvh-7.5rem)] min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start lg:items-stretch">
      <div class="lg:col-span-5 bg-panel border border-slate-800 rounded-2xl p-6 h-fit shadow-xl">
        <div class="flex items-center justify-between mb-3">
          <span class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30">
            Staff Request Desk
          </span>
          <span class="text-xs text-slate-400">${activeBookings.length} active stay(s)</span>
        </div>

        <h3 class="text-lg font-bold text-white">Log Guest Request</h3>
        <p class="text-xs text-slate-400 mt-0.5 mb-5">Log a phone or desk request by active room. Paid add-ons post directly to the guest's folio.</p>

        <form id="staff-request-form" class="space-y-4">
          <div>
            <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Active Room / Reservation</label>
            <select id="sr-booking" required ${activeBookings.length === 0 ? "disabled" : ""}
              class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-sm text-white focus:outline-none focus:border-sky-400">
              ${
                activeBookings.length === 0
                  ? `<option value="">No active reservations available</option>`
                  : activeBookings
                      .map(
                        (b) =>
                          `<option value="${b.id}" ${b.id === defaultBookingId ? "selected" : ""}>Room ${b.roomNumber} — ${b.guestName} (${b.checkIn} → ${b.checkOut})</option>`
                      )
                      .join("")
              }
            </select>
          </div>

          <div>
            <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Request Type</label>
            <select id="sr-preset"
              class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-sm text-white focus:outline-none focus:border-sky-400">
              ${REQUEST_PRESETS.map(
                (p, idx) => `<option value="${idx}">${p.label}</option>`
              ).join("")}
            </select>
          </div>

          <div>
            <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Quantity</label>
            <div class="flex items-center rounded-xl bg-obsidian border border-slate-700 focus-within:border-sky-400 overflow-hidden">
              <input id="sr-qty" type="number" min="1" value="1"
                class="w-full px-3.5 py-2.5 bg-transparent text-sm font-mono text-white focus:outline-none" />
              <div class="flex flex-col border-l border-slate-700 divide-y divide-slate-700 shrink-0">
                <button type="button" id="sr-qty-inc" title="Increase quantity (+1)" aria-label="Increase quantity by 1"
                  class="px-2.5 py-1 hover:bg-slate-800 text-[9px] leading-none text-sky-300 transition cursor-pointer">
                  ▲
                </button>
                <button type="button" id="sr-qty-dec" title="Decrease quantity (-1)" aria-label="Decrease quantity by 1"
                  class="px-2.5 py-1 hover:bg-slate-800 text-[9px] leading-none text-sky-300 transition cursor-pointer">
                  ▼
                </button>
              </div>
            </div>
          </div>

          <div>
            <div class="flex items-center justify-between mb-1">
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400">Add-On Charge (${currency})</label>
              <span id="sr-unit-hint" class="text-[11px] font-mono text-slate-400">${currency}0.00 / item</span>
            </div>
            <input id="sr-amount" type="number" min="0" step="any" value="0"
              class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-sm font-mono text-white focus:outline-none focus:border-sky-400" />
          </div>

          <div>
            <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Details / Instructions</label>
            <textarea id="sr-details" rows="3" required placeholder="Enter guest instructions, item count, or delivery notes..."
              class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-sm text-white focus:outline-none focus:border-sky-400"></textarea>
          </div>

          <button type="submit" ${activeBookings.length === 0 ? "disabled" : ""}
            class="w-full py-2.5 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-semibold text-sm shadow-lg shadow-sky-500/20 transition cursor-pointer">
            Create Request
          </button>
        </form>
      </div>

      <div class="lg:col-span-7 bg-panel border border-slate-800 rounded-2xl p-6 flex flex-col min-h-[340px] lg:min-h-0 shadow-xl">
        <div class="flex flex-wrap items-center justify-between gap-3 mb-5 shrink-0">
          <div>
            <h3 class="text-lg font-bold text-white">Guest Service Requests</h3>
            <p class="text-xs text-slate-400 mt-0.5">Track progress and sync paid add-on charges to guest folios</p>
          </div>
          <span class="text-xs font-semibold px-3 py-1 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30">
            ${visibleRequests.filter((r) => r.status !== "completed").length} Active Request(s)
          </span>
        </div>

        ${
          visibleRequests.length === 0
            ? `<div class="flex-1 flex items-center justify-center text-center text-sm text-slate-400">No active guest requests right now.</div>`
            : `<div class="flex-1 min-h-0 overflow-auto">
                <table class="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr class="border-b border-slate-800 text-slate-400 uppercase text-[11px]">
                      <th class="py-3 px-3">Room & Guest</th>
                      <th class="py-3 px-3">Request</th>
                      <th class="py-3 px-3">Add-On</th>
                      <th class="py-3 px-3">Status</th>
                      <th class="py-3 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-800/70">
                    ${visibleRequests
                      .map((r) => {
                        const badgeClass =
                          r.status === "completed"
                            ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                            : r.status === "in_progress"
                            ? "bg-sky-500/15 text-sky-300 border-sky-500/30"
                            : "bg-amber-500/15 text-amber-300 border-amber-500/30";
                        const itemQty = Math.max(1, parseInt(r.qty ?? 1, 10) || 1);
                        return `
                          <tr class="align-middle">
                            <td class="py-3.5 px-3">
                              <p class="font-bold text-white">Room ${r.roomNumber}</p>
                              <p class="text-slate-400">${r.guestName}</p>
                            </td>
                            <td class="py-3.5 px-3">
                              <p class="font-semibold text-slate-200">${r.requestType}${itemQty > 1 ? ` <span class="text-sky-300 font-mono">×${itemQty}</span>` : ""}</p>
                              <p class="text-slate-400 mt-0.5">${r.details}</p>
                              ${r.loggedBy ? `<p class="text-[10px] text-slate-500 mt-0.5">Logged by: ${r.loggedBy}</p>` : ""}
                            </td>
                            <td class="py-3.5 px-3 font-mono font-semibold text-sky-300 whitespace-nowrap">
                              ${
                                Number(r.amount || 0) > 0
                                  ? `${fmtMoney(currency, r.amount)}${r.billedToFolio ? ` <span class="text-[10px] text-emerald-400">(Billed)</span>` : ""}`
                                  : "Free"
                              }
                            </td>
                            <td class="py-3.5 px-3 whitespace-nowrap">
                              <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold border capitalize whitespace-nowrap ${badgeClass}">
                                ${(r.status || "pending").replace("_", " ")}
                              </span>
                            </td>
                            <td class="py-3.5 px-3 text-right">
                              ${
                                r.status === "pending"
                                  ? `<div class="inline-flex items-center justify-end p-1.5 rounded-xl bg-obsidian border border-slate-800 shadow-inner">
                                      <button type="button" data-req-progress="${r.id}"
                                        class="px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 text-[11px] font-semibold whitespace-nowrap transition cursor-pointer">
                                        In Progress
                                      </button>
                                    </div>`
                                  : r.status === "in_progress"
                                  ? `<div class="inline-flex items-center justify-end p-1.5 rounded-xl bg-obsidian border border-slate-800 shadow-inner">
                                      <button type="button" data-req-complete="${r.id}"
                                        class="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-semibold whitespace-nowrap shadow-sm transition cursor-pointer">
                                        Complete
                                      </button>
                                    </div>`
                                  : `<div class="inline-flex items-center px-3 py-1.5 rounded-xl bg-obsidian/70 border border-slate-800/80 text-[11px] text-slate-400 whitespace-nowrap">
                                      Handled by <strong class="text-slate-300 font-medium ml-1">${r.handledBy || "Staff"}</strong>
                                    </div>`
                              }
                            </td>
                          </tr>
                        `;
                      })
                      .join("")}
                  </tbody>
                </table>
              </div>`
        }
      </div>
    </div>
  `;

  const bookingSelect = document.getElementById("sr-booking");
  const presetSelect = document.getElementById("sr-preset");
  const qtyInput = document.getElementById("sr-qty");
  const qtyDecBtn = document.getElementById("sr-qty-dec");
  const qtyIncBtn = document.getElementById("sr-qty-inc");
  const amountInput = document.getElementById("sr-amount");
  const unitHint = document.getElementById("sr-unit-hint");
  const detailsInput = document.getElementById("sr-details");

  let unitPrice = Number(REQUEST_PRESETS[0]?.amount || 0);

  function getSanitizedQty() {
    const parsed = parseInt(qtyInput?.value, 10);
    return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
  }

  function syncChargeFromQtyAndUnit() {
    const qty = getSanitizedQty();
    if (qtyInput) qtyInput.value = String(qty);
    const total = Math.max(0, Math.round(unitPrice * qty * 100) / 100);
    if (amountInput) amountInput.value = String(total);
    if (unitHint) unitHint.textContent = `${fmtMoney(currency, unitPrice)} / item`;
  }

  if (presetSelect && amountInput) {
    presetSelect.onchange = () => {
      const preset = REQUEST_PRESETS[Number(presetSelect.value)] || REQUEST_PRESETS[0];
      unitPrice = Math.max(0, Number(preset.amount || 0));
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

  if (qtyIncBtn) {
    qtyIncBtn.onclick = () => {
      const nextQty = getSanitizedQty() + 1;
      if (qtyInput) qtyInput.value = String(nextQty);
      syncChargeFromQtyAndUnit();
    };
  }

  if (qtyInput) {
    qtyInput.oninput = () => {
      const raw = qtyInput.value.trim();
      if (raw === "") {
        if (amountInput) amountInput.value = "0";
        return;
      }
      const parsed = parseInt(raw, 10);
      const qty = Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
      const total = Math.max(0, Math.round(unitPrice * qty * 100) / 100);
      if (amountInput) amountInput.value = String(total);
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
      if (unitHint) unitHint.textContent = `${fmtMoney(currency, unitPrice)} / item`;
    };
  }

  syncChargeFromQtyAndUnit();

  document.getElementById("staff-request-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const selectedBooking = activeBookings.find((b) => b.id === bookingSelect?.value);
    if (!selectedBooking) return;

    const preset = REQUEST_PRESETS[Number(presetSelect?.value)] || REQUEST_PRESETS[0];
    const details = detailsInput?.value.trim() || "";
    const qty = getSanitizedQty();
    const amount = Math.max(0, Number(amountInput?.value ?? unitPrice * qty ?? 0));
    const nowIso = new Date().toISOString();

    const createdReq = await createRecord("guest_requests", {
      bookingId: selectedBooking.id,
      roomNumber: selectedBooking.roomNumber,
      guestName: selectedBooking.guestName,
      guestUsername: selectedBooking.guestUsername || "",
      category: preset.category,
      requestType: preset.label,
      details,
      qty,
      unitPrice,
      amount,
      billedToFolio: false,
      status: "pending",
      loggedBy: user.name,
      loggedByUsername: user.username,
      createdAt: nowIso
    });

    await createRecord("audit_logs", {
      action: "Logged Guest Request",
      target: `Room ${selectedBooking.roomNumber} (${selectedBooking.guestName})`,
      details: `${preset.label}${qty > 1 ? ` ×${qty}` : ""} — ${details}${amount > 0 ? ` (${fmtMoney(currency, amount)})` : ""}`,
      actorName: user.name,
      actorUsername: user.username,
      actorRole: user.role,
      createdAt: nowIso
    });

    if (amount > 0) {
      await postRequestChargeToFolio(createdReq, user, currency);
    }

    if (detailsInput) detailsInput.value = "";
    if (qtyInput) qtyInput.value = "1";
    syncChargeFromQtyAndUnit();
  });

  container.querySelectorAll("[data-req-progress]").forEach((btn) => {
    btn.onclick = async () => {
      const req = guestRequests.find((x) => x.id === btn.dataset.reqProgress);
      if (!req) return;

      await updateRecord("guest_requests", req.id, {
        status: "in_progress",
        handledBy: user.name
      });

      await postRequestChargeToFolio(req, user, currency);
    };
  });

  container.querySelectorAll("[data-req-complete]").forEach((btn) => {
    btn.onclick = async () => {
      const req = guestRequests.find((x) => x.id === btn.dataset.reqComplete);
      if (!req || req.status !== "in_progress") return;
      const nowIso = new Date().toISOString();

      await postRequestChargeToFolio(req, user, currency);

      await updateRecord("guest_requests", req.id, {
        status: "completed",
        handledBy: user.name,
        completedAt: nowIso
      });

      await createRecord("audit_logs", {
        action: "Completed Guest Request",
        target: `Room ${req.roomNumber} (${req.guestName})`,
        details: req.requestType,
        actorName: user.name,
        actorUsername: user.username,
        actorRole: user.role,
        createdAt: nowIso
      });
    };
  });
}
