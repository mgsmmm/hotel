import { createRecord, updateRecord, deleteRecord } from "../services/db.js";
import { calculateBillBreakdown, computeStayNights, isRoomAvailableForDates } from "./guestPortal.js";

function getLocalDateStr(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function fmtMoney(currency, val) {
  return `${currency}${Number(val || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function parseDateMs(dateStr) {
  if (!dateStr) return NaN;
  return new Date(`${String(dateStr).trim()}T00:00:00`).getTime();
}

function isRoomAvailableExcludingBooking(room, bookings, checkIn, checkOut, excludeBookingId) {
  const filteredBookings = bookings.filter((b) => b.id !== excludeBookingId);
  return isRoomAvailableForDates(room, filteredBookings, checkIn, checkOut);
}

let resStatusFilter = "ALL"; // "ALL" | "reserved" | "checked_in"

// A guest's refund is judged by when they asked, not when staff approved.
async function cancelByStaff(b, state) {
  if (!b) return;
  if (String(b.status || "").toLowerCase() === "checked_in") return alert("Cannot cancel a reservation after the guest has already checked in.");
  const paid = Number(b.amountPaid ?? b.depositPaid ?? 0);
  const asOf = b.cancelRequestedAt ? new Date(b.cancelRequestedAt) : new Date();
  const bookedAt = new Date(b.createdAt || (state.payments || []).find((p) => p.bookingId === b.id)?.paidAt || NaN);
  const justBooked = asOf - bookedAt <= 48 * 3600000 && asOf <= new Date(`${b.checkIn}T23:59:59`);
  const early = new Date(`${b.checkIn}T14:00:00`) - asOf >= 48 * 3600000;
  const refund = justBooked || early ? paid : 0;
  if (!confirm(`Cancel this reservation? Refund due: ${refund.toFixed(2)} (paid ${paid.toFixed(2)}).`)) return;
  const now = new Date().toISOString();
  await createRecord("audit_logs", { action: "Cancelled Reservation", target: `Room ${b.roomNumber} (${b.guestName})`, details: `Refund due: ${refund.toFixed(2)}`, guestName: b.guestName, guestUsername: b.guestUsername || "", roomId: b.roomId || "", roomNumber: b.roomNumber, checkIn: b.checkIn, checkOut: b.checkOut, refundAmount: refund, actorName: state.user?.name || "Staff", actorRole: "Front Desk", createdAt: now });
  const patch = { status: "cancelled", cancelledAt: now, cancelledByRole: "staff", refundAmount: refund, refundStatus: refund > 0 ? "due" : paid > 0 ? "forfeited" : "not_applicable" };
  await updateRecord("bookings", b.id, patch);
  Object.assign(b, patch);
  const held = (state.bookings || []).some((x) => x.id !== b.id && x.roomId === b.roomId && ["reserved", "checked_in"].includes(x.status));
  if (!held && (state.rooms || []).find((r) => r.id === b.roomId)?.status === "reserved") await updateRecord("rooms", b.roomId, { status: "available", rush: false });
}

function addRequestPanel(args) {
  const [container, state] = args;
  const asked = (state.bookings || []).filter((b) => b.status === "reserved" && b.cancelRequestedAt);
  if (!asked.length) return;
  const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  container.insertAdjacentHTML("afterbegin", `<div class="mb-4 p-4 rounded-xl border border-rose-500/40 text-sm"><b>Cancellation requests</b>${asked.map((b) => `<p class="mt-2">Room ${esc(b.roomNumber)} · ${esc(b.guestName)} · ${esc(b.checkIn)} <button type="button" data-approve="${esc(b.id)}" class="ml-2 px-2 py-1 rounded bg-rose-600 text-white text-xs">Approve</button> <button type="button" data-reject="${esc(b.id)}" class="px-2 py-1 rounded border text-xs">Reject</button></p>`).join("")}</div>`);
  const find = (id) => asked.find((x) => x.id === id);
  container.querySelectorAll("[data-approve]").forEach((btn) => (btn.onclick = async () => {
    await cancelByStaff(find(btn.dataset.approve), state);
    renderReservations(...args);
  }));
  container.querySelectorAll("[data-reject]").forEach((btn) => (btn.onclick = async () => {
    const b = find(btn.dataset.reject);
    if (!confirm(`Reject the cancellation request from ${b.guestName}?`)) return;
    await updateRecord("bookings", b.id, { cancelRequestedAt: "" });
    b.cancelRequestedAt = "";
    renderReservations(...args);
  }));
}

export function renderReservations(...args) {
  renderReservationsBase(...args);
  addRequestPanel(args);
  const [container, state] = args;
  const due = (state.bookings || []).filter((b) => b.status === "cancelled" && Number(b.refundAmount) > 0 && b.refundStatus !== "paid");
  if (!due.length) return;
  const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  container.insertAdjacentHTML("afterbegin", `<div class="mb-4 p-4 rounded-xl border border-amber-500/40 text-sm"><b>Refunds to pay</b>${due.map((b) => `<p class="mt-2">Room ${esc(b.roomNumber)} · ${esc(b.guestName)} · ₱${Number(b.refundAmount).toFixed(2)} <button type="button" data-refunded="${esc(b.id)}" class="ml-2 px-2 py-1 rounded bg-emerald-600 text-white text-xs">Mark as paid</button></p>`).join("")}</div>`);
  container.querySelectorAll("[data-refunded]").forEach((btn) => (btn.onclick = async () => {
    const b = due.find((x) => x.id === btn.dataset.refunded);
    if (!confirm(`Confirm that ₱${Number(b.refundAmount).toFixed(2)} was given to ${b.guestName}?`)) return;
    const patch = { refundStatus: "paid", refundPaidAt: new Date().toISOString() };
    await updateRecord("bookings", b.id, patch);
    Object.assign(b, patch);
    await createRecord("audit_logs", { action: "Refund Paid", target: `Room ${b.roomNumber} (${b.guestName})`, details: `Refund paid: ${Number(b.refundAmount).toFixed(2)}`, actorName: state.user?.name || "Staff", actorRole: "Front Desk", createdAt: patch.refundPaidAt });
    renderReservations(...args);
  }));
}

function renderReservationsBase(container, state, helpers) {
  const { user, rooms, bookings, settings } = state;
  const currency = settings[0]?.currency || "₱";
  const taxRate = Number(settings[0]?.taxRate ?? 12);

  const today = getLocalDateStr(0);
  const tomorrow = getLocalDateStr(1);

  const initialAvailableRooms = [...rooms]
    .filter((r) => isRoomAvailableForDates(r, bookings, today, tomorrow))
    .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber));

  const activeBookings = bookings
    .filter((b) => !["checked_out", "cancelled"].includes(b.status))
    .filter((b) => resStatusFilter === "ALL" || String(b.status || "").toLowerCase() === resStatusFilter);

  container.innerHTML = `
    <div class="w-full min-h-[calc(100vh-7.5rem)] min-h-[calc(100dvh-7.5rem)] lg:h-[calc(100vh-7.5rem)] lg:h-[calc(100dvh-7.5rem)] min-h-0 grid grid-cols-1 lg:grid-cols-3 gap-5 items-start lg:items-stretch">
      <div class="bg-panel border border-slate-800 rounded-2xl p-5 h-fit">
        <h3 class="text-base font-bold text-white mb-1">New Reservation</h3>
        <p class="text-xs text-slate-400 mb-4">Select dates & room. Front desk applies PWD/Senior discount and collects payment upon check-in.</p>

        <form id="res-form" class="space-y-3.5">
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-xs font-medium text-sky-400 mb-1">1. Check-In</label>
              <input id="res-in" type="date" value="${today}" required class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white" />
            </div>
            <div>
              <label class="block text-xs font-medium text-sky-400 mb-1">Check-Out</label>
              <input id="res-out" type="date" value="${tomorrow}" required class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white" />
            </div>
          </div>

          <div>
            <label id="res-room-label" class="block text-xs text-slate-400 mb-1">2. Assign Available Room (${initialAvailableRooms.length} available)</label>
            <select id="res-room" required class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white">
              ${
                initialAvailableRooms.length === 0
                  ? `<option value="">No rooms available for selected dates</option>`
                  : initialAvailableRooms
                      .map(
                        (r) =>
                          `<option value="${r.id}">Room ${r.roomNumber} — ${r.subTier || r.type} (${fmtMoney(currency, r.rate)}/night)</option>`
                      )
                      .join("")
              }
            </select>
          </div>

          <div>
            <label class="block text-xs text-slate-400 mb-1">Guest Full Name</label>
            <input id="res-guest" required placeholder="Full Name" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
          </div>
          <div>
            <label class="block text-xs text-slate-400 mb-1">Contact Number</label>
            <input id="res-phone" required placeholder="0917-000-0000" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
          </div>

          <div class="p-3 rounded-xl bg-obsidian/80 border border-slate-800">
            <label class="flex items-center justify-between gap-2 cursor-pointer">
              <span class="text-xs font-medium text-white">PWD / Senior Citizen (20% Off + VAT Exempt)</span>
              <input id="res-pwd-senior" type="checkbox" class="h-4 w-4 rounded border-slate-600 bg-obsidian text-violet-500" />
            </label>
          </div>

          <div class="p-3 rounded-xl bg-obsidian border border-slate-800 space-y-1 text-xs">
            <div class="flex justify-between text-slate-400">
              <span id="res-nights-label">Room Rate (1 night)</span>
              <span id="res-subtotal" class="font-mono text-slate-200">${fmtMoney(currency, 0)}</span>
            </div>
            <div id="res-discount-row" class="hidden justify-between text-violet-300">
              <span>PWD / Senior Discount (20%)</span>
              <span id="res-discount" class="font-mono">-${fmtMoney(currency, 0)}</span>
            </div>
            <div class="flex justify-between text-slate-400">
              <span id="res-tax-label">VAT included (${taxRate}%)</span>
              <span id="res-tax" class="font-mono text-slate-200">${fmtMoney(currency, 0)}</span>
            </div>
            <div class="flex justify-between font-bold text-white pt-1 border-t border-slate-800">
              <span>Total Due at Check-In</span>
              <span id="res-total" class="font-mono text-emerald-400">${fmtMoney(currency, 0)}</span>
            </div>
          </div>

          <button type="submit" id="res-submit-btn" ${initialAvailableRooms.length === 0 ? "disabled" : ""}
            class="w-full py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-semibold text-xs cursor-pointer">
            Create Reservation
          </button>
        </form>
      </div>

      <div class="lg:col-span-2 bg-panel border border-slate-800 rounded-2xl p-5 flex flex-col min-h-[360px] lg:min-h-0">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-4 shrink-0">
          <h3 class="text-base font-bold text-white">Active &amp; Upcoming Bookings</h3>
          <div class="flex items-center gap-2">
            <label for="res-status-filter" class="text-xs text-slate-400">Status:</label>
            <select id="res-status-filter" class="px-2.5 py-1.5 rounded-lg bg-obsidian border border-slate-700 text-xs font-semibold text-white cursor-pointer">
              <option value="ALL" ${resStatusFilter === "ALL" ? "selected" : ""}>All Active (${bookings.filter((b) => !["checked_out", "cancelled"].includes(b.status)).length})</option>
              <option value="reserved" ${resStatusFilter === "reserved" ? "selected" : ""}>Reserved (${bookings.filter((b) => b.status === "reserved").length})</option>
              <option value="checked_in" ${resStatusFilter === "checked_in" ? "selected" : ""}>Checked In (${bookings.filter((b) => b.status === "checked_in").length})</option>
            </select>
          </div>
        </div>
        <div class="flex-1 min-h-0 overflow-x-auto overflow-y-auto">
          <table class="w-full text-left text-xs border-collapse">
            <thead class="sticky top-0 bg-panel z-10">
              <tr class="border-b border-slate-800 text-slate-400">
                <th class="pb-3 pr-2 whitespace-nowrap">Room</th>
                <th class="pb-3 px-2">Guest</th>
                <th class="pb-3 px-2">Stay &amp; Billing</th>
                <th class="pb-3 px-2 whitespace-nowrap">Status</th>
                <th class="pb-3 pl-2 text-right whitespace-nowrap sticky right-0 bg-panel">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/70">
              ${
                activeBookings.length === 0
                  ? `<tr><td colspan="5" class="py-12 text-center text-slate-500">No bookings match the selected filter.</td></tr>`
                  : activeBookings
                      .map((b) => {
                        const room = rooms.find((r) => r.id === b.roomId || r.roomNumber === b.roomNumber);
                        const nights = Math.max(1, Number(b.nights || computeStayNights(b.checkIn, b.checkOut)));
                        const roomSub =
                          Number(b.roomSubtotal || 0) > 0
                            ? Number(b.roomSubtotal)
                            : Number(room?.rate || 0) * nights;
                        const isPwdSenior = Boolean(b.isPwdSenior || Number(b.pwdSeniorDiscount || 0) > 0);
                        const paidSoFar = Math.round(Number(b.amountPaid ?? b.depositPaid ?? b.downpaymentPaid ?? 0) * 100) / 100;
                        const isCheckedIn = String(b.status || "").toLowerCase() === "checked_in";
                        const canAdjustUnpaid = b.status === "reserved" && paidSoFar <= 0;

                        const calc = calculateBillBreakdown({
                          grossSubtotal: roomSub,
                          taxRate,
                          isPwdSenior,
                          amountPaid: paidSoFar
                        });

                        return `
                        <tr class="align-middle hover:bg-obsidian/30 transition">
                          <td class="py-3 pr-2 font-bold text-white whitespace-nowrap">Room ${b.roomNumber}</td>
                          <td class="py-3 px-2 max-w-[150px]">
                            <p class="text-slate-200 font-medium truncate" title="${b.guestName}">${b.guestName}</p>
                            <p class="text-slate-500 text-[11px] truncate">${b.guestPhone || ""}</p>
                            ${
                              isPwdSenior
                                ? `<span class="inline-flex items-center mt-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-violet-500/15 text-violet-300 border border-violet-500/30 whitespace-nowrap">
                                    PWD/Senior (20% Off)
                                  </span>`
                                : ""
                            }
                          </td>
                          <td class="py-3 px-2 text-slate-300 space-y-0.5 whitespace-nowrap">
                            <p>${b.checkIn} → ${b.checkOut} (${nights}n)</p>
                            <p class="text-[11px] text-slate-400">Total: <strong class="text-white font-mono">${fmtMoney(currency, calc.totalBill)}</strong> • Paid: <span class="text-emerald-400 font-mono">${fmtMoney(currency, paidSoFar)}</span></p>
                            <p class="text-[11px] text-amber-300 font-semibold">Due: <span class="font-mono">${fmtMoney(currency, calc.balanceDue)}</span></p>
                          </td>
                          <td class="py-3 px-2 whitespace-nowrap">
                            <span class="inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[11px] font-semibold border capitalize whitespace-nowrap shrink-0 ${
                              isCheckedIn
                                ? "bg-sky-500/15 text-sky-300 border-sky-500/30"
                                : "bg-amber-500/15 text-amber-300 border-amber-500/30"
                            }">
                              ${b.status.replace("_", " ")}
                            </span>
                          </td>
                          <td class="py-3 pl-2 text-right whitespace-nowrap sticky right-0 bg-panel">
                            <div class="inline-flex items-center justify-end gap-1">
                              ${
                                canAdjustUnpaid
                                  ? `<button data-adjust-b="${b.id}" class="px-2 py-1 rounded bg-sky-500/20 text-sky-300 border border-sky-500/30 text-[11px] font-medium cursor-pointer">Adjust</button>`
                                  : ""
                              }
                              ${
                                b.status === "reserved"
                                  ? `<button data-checkin-b="${b.id}" class="px-2 py-1 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[11px] font-medium cursor-pointer">Check In</button>`
                                  : ""
                              }
                              ${
                                isCheckedIn
                                  ? `<button data-bill-b="${b.id}" class="px-2 py-1 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-[11px] font-medium cursor-pointer">Folio</button>`
                                  : ""
                              }
                              ${
                                !isCheckedIn
                                  ? `<button data-cancel-b="${b.id}" class="px-2 py-1 rounded bg-rose-500/15 text-rose-300 border border-rose-500/25 text-[11px] font-medium cursor-pointer">Cancel</button>`
                                  : ""
                              }
                            </div>
                          </td>
                        </tr>
                      `;
                      })
                      .join("")
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const resStatusEl = document.getElementById("res-status-filter");
  if (resStatusEl) {
    resStatusEl.onchange = (e) => {
      resStatusFilter = e.target.value;
      renderReservations(container, state, helpers);
    };
  }

  const roomSel = document.getElementById("res-room");
  const roomLabel = document.getElementById("res-room-label");
  const submitBtn = document.getElementById("res-submit-btn");
  const inInput = document.getElementById("res-in");
  const outInput = document.getElementById("res-out");
  const pwdSeniorCb = document.getElementById("res-pwd-senior");

  let currentAvailableRooms = [...initialAvailableRooms];

  function updateSummary() {
    const selected = currentAvailableRooms.find((r) => r.id === roomSel?.value) || currentAvailableRooms[0] || null;
    const nights = computeStayNights(inInput?.value, outInput?.value);
    const subtotal = selected ? Number(selected.rate || 0) * nights : 0;
    const isPwdSenior = Boolean(pwdSeniorCb?.checked);

    const calc = calculateBillBreakdown({
      grossSubtotal: subtotal,
      taxRate,
      isPwdSenior,
      amountPaid: 0
    });

    const nightsEl = document.getElementById("res-nights-label");
    const subEl = document.getElementById("res-subtotal");
    const discRow = document.getElementById("res-discount-row");
    const discEl = document.getElementById("res-discount");
    const taxLabelEl = document.getElementById("res-tax-label");
    const taxEl = document.getElementById("res-tax");
    const totEl = document.getElementById("res-total");

    if (nightsEl) nightsEl.textContent = `Room Rate (${nights} night(s))`;
    if (subEl) subEl.textContent = fmtMoney(currency, subtotal);
    if (discRow) {
      discRow.classList.toggle("hidden", !isPwdSenior);
      discRow.classList.toggle("flex", isPwdSenior);
    }
    if (discEl) discEl.textContent = `-${fmtMoney(currency, calc.pwdSeniorDiscount)}`;
    if (taxLabelEl) {
      taxLabelEl.textContent = isPwdSenior ? "VAT included (Exempt - 0%)" : `VAT included (${taxRate}%)`;
    }
    if (taxEl) taxEl.textContent = fmtMoney(currency, calc.tax);
    if (totEl) totEl.textContent = fmtMoney(currency, calc.totalBill);
    if (submitBtn) submitBtn.disabled = currentAvailableRooms.length === 0;
  }

  function refreshAvailableRoomsForDates() {
    if (inInput?.value && outInput?.value && outInput.value <= inInput.value) {
      const startMs = parseDateMs(inInput.value);
      if (Number.isFinite(startMs)) {
        const nextDay = new Date(startMs + 86400000);
        const yyyy = nextDay.getFullYear();
        const mm = String(nextDay.getMonth() + 1).padStart(2, "0");
        const dd = String(nextDay.getDate()).padStart(2, "0");
        outInput.value = `${yyyy}-${mm}-${dd}`;
      }
    }

    const previousRoomId = roomSel?.value;
    currentAvailableRooms = [...rooms]
      .filter((r) => isRoomAvailableForDates(r, bookings, inInput?.value, outInput?.value))
      .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber));

    if (roomLabel) {
      roomLabel.textContent = `2. Assign Available Room (${currentAvailableRooms.length} available)`;
    }

    if (roomSel) {
      if (currentAvailableRooms.length === 0) {
        roomSel.innerHTML = `<option value="">No rooms available for selected dates</option>`;
      } else {
        roomSel.innerHTML = currentAvailableRooms
          .map(
            (r) =>
              `<option value="${r.id}">Room ${r.roomNumber} — ${r.subTier || r.type} (${fmtMoney(currency, r.rate)}/night)</option>`
          )
          .join("");
        if (currentAvailableRooms.some((r) => r.id === previousRoomId)) {
          roomSel.value = previousRoomId;
        }
      }
    }

    updateSummary();
  }

  if (inInput) inInput.onchange = refreshAvailableRoomsForDates;
  if (outInput) outInput.onchange = refreshAvailableRoomsForDates;
  if (roomSel) roomSel.onchange = updateSummary;
  if (pwdSeniorCb) pwdSeniorCb.onchange = updateSummary;
  updateSummary();

  document.getElementById("res-form").onsubmit = async (e) => {
    e.preventDefault();
    const checkIn = document.getElementById("res-in").value;
    const checkOut = document.getElementById("res-out").value;
    const room =
      currentAvailableRooms.find((r) => r.id === document.getElementById("res-room").value) ||
      rooms.find((r) => r.id === document.getElementById("res-room").value);
    if (!room) return;

    if (checkIn < getLocalDateStr(0) || checkOut <= checkIn) {
      alert("Check-in cannot be in the past, and check-out must be after check-in.");
      return;
    }

    if (!isRoomAvailableForDates(room, bookings, checkIn, checkOut)) {
      alert(`Room ${room.roomNumber} is not available for ${checkIn} → ${checkOut}.`);
      refreshAvailableRoomsForDates();
      return;
    }

    const nights = computeStayNights(checkIn, checkOut);
    const roomSubtotal = Math.round(Number(room.rate || 0) * nights * 100) / 100;
    const isPwdSenior = Boolean(document.getElementById("res-pwd-senior")?.checked);

    const calc = calculateBillBreakdown({
      grossSubtotal: roomSubtotal,
      taxRate,
      isPwdSenior,
      amountPaid: 0
    });

    const createdBooking = await createRecord("bookings", {
      roomId: room.id,
      roomNumber: room.roomNumber,
      roomType: room.subTier || room.type,
      guestName: document.getElementById("res-guest").value.trim(),
      guestPhone: document.getElementById("res-phone").value.trim(),
      isPwdSenior,
      pwdSeniorDiscount: calc.pwdSeniorDiscount,
      checkIn,
      checkOut,
      nights,
      roomSubtotal,
      totalAmount: calc.totalBill,
      depositPaid: 0,
      amountPaid: 0,
      paymentStatus: "pay_upon_checkin",
      status: "reserved"
    });

    if (createdBooking && !bookings.some((b) => b.id === createdBooking.id)) {
      bookings.push(createdBooking);
    }
    refreshAvailableRoomsForDates();

    if (checkIn <= today && room.status === "available") {
      if ((room.status || "available") === "available") await updateRecord("rooms", room.id, { status: "reserved" });
    }
  };

  container.querySelectorAll("[data-adjust-b]").forEach((btn) => {
    btn.onclick = () => {
      const b = bookings.find((x) => x.id === btn.dataset.adjustB);
      if (!b) return;

      const paidSoFar = Math.round(Number(b.amountPaid ?? b.depositPaid ?? b.downpaymentPaid ?? 0) * 100) / 100;
      if (b.status !== "reserved" || paidSoFar > 0) {
        alert("Only unpaid reserved bookings can be adjusted here.");
        return;
      }

      const oldRoom = rooms.find((r) => r.id === b.roomId || r.roomNumber === b.roomNumber);
      const initialDiscount = Boolean(b.isPwdSenior || Number(b.pwdSeniorDiscount || 0) > 0);

      const candidateRooms = [...rooms]
        .filter((r) => isRoomAvailableExcludingBooking(r, bookings, b.checkIn, b.checkOut, b.id) || r.id === oldRoom?.id)
        .sort((a, c) => a.roomNumber.localeCompare(c.roomNumber));

      helpers.openModal(`
        <div class="space-y-4">
          <div class="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h3 class="text-base font-bold text-white">Adjust Unpaid Reservation</h3>
              <p class="text-xs text-slate-400">
                ${b.guestName} • Room ${b.roomNumber} (${b.checkIn} → ${b.checkOut})
              </p>
            </div>
            <button type="button" id="close-adj-modal" class="text-xs text-slate-400 hover:text-white cursor-pointer">✕</button>
          </div>

          <form id="adjust-res-form" class="space-y-3.5">
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs text-sky-400 font-medium mb-1">Check-In Date</label>
                <input id="adj-in" type="date" value="${b.checkIn}" required
                  class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white" />
              </div>
              <div>
                <label class="block text-xs text-sky-400 font-medium mb-1">Check-Out Date</label>
                <input id="adj-out" type="date" value="${b.checkOut}" required
                  class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white" />
              </div>
            </div>

            <div>
              <label class="block text-xs text-slate-400 mb-1">Assigned Room</label>
              <select id="adj-room" required class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white">
                ${candidateRooms
                  .map(
                    (r) =>
                      `<option value="${r.id}" ${r.id === oldRoom?.id ? "selected" : ""}>Room ${r.roomNumber} — ${r.subTier || r.type} (${fmtMoney(currency, r.rate)}/night)</option>`
                  )
                  .join("")}
              </select>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs text-slate-400 mb-1">Guest Full Name</label>
                <input id="adj-guest" type="text" required value="${b.guestName || ""}"
                  class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white" />
              </div>
              <div>
                <label class="block text-xs text-slate-400 mb-1">Contact Number</label>
                <input id="adj-phone" type="text" required value="${b.guestPhone || ""}"
                  class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white" />
              </div>
            </div>

            <label class="flex items-center justify-between p-3 rounded-xl bg-obsidian border border-slate-800 cursor-pointer">
              <div>
                <p class="text-xs font-semibold text-white">PWD / Senior Citizen Discount</p>
                <p class="text-[11px] text-slate-400">20% discount + VAT exemption (0%)</p>
              </div>
              <input id="adj-pwd-senior" type="checkbox" ${initialDiscount ? "checked" : ""}
                class="h-4 w-4 rounded border-slate-600 bg-obsidian text-violet-500" />
            </label>

            <div id="adj-calc-box" class="p-3.5 rounded-xl bg-obsidian border border-slate-800 space-y-1.5 text-xs"></div>

            <div class="flex justify-end gap-2 pt-2">
              <button type="button" id="cancel-adj-modal" class="px-3.5 py-2 rounded-lg bg-slate-800 text-xs font-semibold text-slate-300 cursor-pointer">Cancel</button>
              <button type="submit" id="save-adj-btn" class="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer">
                Save Adjustment
              </button>
            </div>
          </form>
        </div>
      `);

      const adjIn = document.getElementById("adj-in");
      const adjOut = document.getElementById("adj-out");
      const adjRoom = document.getElementById("adj-room");
      const adjPwd = document.getElementById("adj-pwd-senior");
      const adjBox = document.getElementById("adj-calc-box");
      const saveAdjBtn = document.getElementById("save-adj-btn");

      function refreshAdjustRoomsAndCalc() {
        if (adjIn?.value && adjOut?.value && adjOut.value <= adjIn.value) {
          const startMs = parseDateMs(adjIn.value);
          if (Number.isFinite(startMs)) {
            const nextDay = new Date(startMs + 86400000);
            const yyyy = nextDay.getFullYear();
            const mm = String(nextDay.getMonth() + 1).padStart(2, "0");
            const dd = String(nextDay.getDate()).padStart(2, "0");
            adjOut.value = `${yyyy}-${mm}-${dd}`;
          }
        }

        const prevId = adjRoom?.value;
        const availableForNewDates = [...rooms]
          .filter((r) => isRoomAvailableExcludingBooking(r, bookings, adjIn?.value, adjOut?.value, b.id))
          .sort((a, c) => a.roomNumber.localeCompare(c.roomNumber));

        if (adjRoom) {
          if (availableForNewDates.length === 0) {
            adjRoom.innerHTML = `<option value="">No rooms available for selected dates</option>`;
          } else {
            adjRoom.innerHTML = availableForNewDates
              .map(
                (r) =>
                  `<option value="${r.id}">Room ${r.roomNumber} — ${r.subTier || r.type} (${fmtMoney(currency, r.rate)}/night)</option>`
              )
              .join("");
            if (availableForNewDates.some((r) => r.id === prevId)) {
              adjRoom.value = prevId;
            }
          }
        }

        const chosenRoom = availableForNewDates.find((r) => r.id === adjRoom?.value) || availableForNewDates[0] || null;
        if (saveAdjBtn) saveAdjBtn.disabled = !chosenRoom;

        const newNights = computeStayNights(adjIn?.value, adjOut?.value);
        const newSubtotal = chosenRoom ? Math.round(Number(chosenRoom.rate || 0) * newNights * 100) / 100 : 0;
        const isPwd = Boolean(adjPwd?.checked);

        const calc = calculateBillBreakdown({
          grossSubtotal: newSubtotal,
          taxRate,
          isPwdSenior: isPwd,
          amountPaid: 0
        });

        if (adjBox) {
          adjBox.innerHTML = `
            <div class="flex justify-between text-slate-400">
              <span>Adjusted Stay (${newNights} night(s) @ ${fmtMoney(currency, chosenRoom?.rate || 0)})</span>
              <span class="font-mono text-slate-200">${fmtMoney(currency, newSubtotal)}</span>
            </div>
            ${
              isPwd
                ? `<div class="flex justify-between text-violet-300">
                    <span>PWD / Senior Discount (20%)</span>
                    <span class="font-mono">-${fmtMoney(currency, calc.pwdSeniorDiscount)}</span>
                  </div>`
                : ""
            }
            <div class="flex justify-between text-slate-400">
              <span>VAT included (${calc.effectiveTaxRate}%)</span>
              <span class="font-mono text-slate-200">${fmtMoney(currency, calc.tax)}</span>
            </div>
            <div class="flex justify-between font-bold text-emerald-400 pt-1.5 border-t border-slate-800">
              <span>New Total Due at Check-In</span>
              <span class="font-mono">${fmtMoney(currency, calc.totalBill)}</span>
            </div>
          `;
        }
      }

      refreshAdjustRoomsAndCalc();
      if (adjIn) adjIn.onchange = refreshAdjustRoomsAndCalc;
      if (adjOut) adjOut.onchange = refreshAdjustRoomsAndCalc;
      if (adjRoom) adjRoom.onchange = refreshAdjustRoomsAndCalc;
      if (adjPwd) adjPwd.onchange = refreshAdjustRoomsAndCalc;

      document.getElementById("close-adj-modal").onclick = () => helpers.closeModal();
      document.getElementById("cancel-adj-modal").onclick = () => helpers.closeModal();

      document.getElementById("adjust-res-form").onsubmit = async (e) => {
        e.preventDefault();
        const newCheckIn = adjIn.value;
        const newCheckOut = adjOut.value;
        if (newCheckOut <= newCheckIn || (newCheckIn !== b.checkIn && newCheckIn < getLocalDateStr(0))) {
          alert("Check-in cannot be in the past, and check-out must be after check-in.");
          return;
        }
        const chosenRoom = rooms.find((r) => r.id === adjRoom.value);
        if (!chosenRoom) return;

        if (!isRoomAvailableExcludingBooking(chosenRoom, bookings, newCheckIn, newCheckOut, b.id)) {
          alert(`Room ${chosenRoom.roomNumber} is not available for ${newCheckIn} → ${newCheckOut}.`);
          refreshAdjustRoomsAndCalc();
          return;
        }

        const newNights = computeStayNights(newCheckIn, newCheckOut);
        const newSubtotal = Math.round(Number(chosenRoom.rate || 0) * newNights * 100) / 100;
        const isPwd = Boolean(adjPwd?.checked);
        const guestName = document.getElementById("adj-guest").value.trim();
        const guestPhone = document.getElementById("adj-phone").value.trim();
        const nowIso = new Date().toISOString();

        const calc = calculateBillBreakdown({
          grossSubtotal: newSubtotal,
          taxRate,
          isPwdSenior: isPwd,
          amountPaid: 0
        });

        await updateRecord("bookings", b.id, {
          roomId: chosenRoom.id,
          roomNumber: chosenRoom.roomNumber,
          roomType: chosenRoom.subTier || chosenRoom.type,
          guestName,
          guestPhone,
          checkIn: newCheckIn,
          checkOut: newCheckOut,
          nights: newNights,
          roomSubtotal: newSubtotal,
          isPwdSenior: isPwd,
          pwdSeniorDiscount: calc.pwdSeniorDiscount,
          totalAmount: calc.totalBill,
          amountPaid: 0,
          paymentStatus: "pay_upon_checkin",
          updatedAt: nowIso
        });

        if (oldRoom && oldRoom.id !== chosenRoom.id) {
          if (oldRoom.status === "reserved") await updateRecord("rooms", oldRoom.id, { status: "available", rush: false });
          if (newCheckIn <= today && chosenRoom.status === "available") {
            if ((chosenRoom.status || "available") === "available") await updateRecord("rooms", chosenRoom.id, { status: "reserved" });
          }
        } else if (chosenRoom.status === "available" && newCheckIn <= today) {
          if ((chosenRoom.status || "available") === "available") await updateRecord("rooms", chosenRoom.id, { status: "reserved" });
        }

        await createRecord("audit_logs", {
          action: "Adjusted Unpaid Reservation",
          target: `Room ${chosenRoom.roomNumber} (${guestName})`,
          details: `${b.checkIn} → ${b.checkOut} changed to ${newCheckIn} → ${newCheckOut} (${newNights}n) • Due at Check-In: ${fmtMoney(currency, calc.totalBill)}`,
          actorName: user.name,
          actorUsername: user.username,
          actorRole: user.role,
          createdAt: nowIso
        });

        helpers.closeModal();
      };
    };
  });

  container.querySelectorAll("[data-checkin-b]").forEach((btn) => {
    btn.onclick = () => {
      const b = bookings.find((x) => x.id === btn.dataset.checkinB);
      if (!b) return;
      const target = rooms.find((r) => r.id === b.roomId || r.roomNumber === b.roomNumber);
      if (["dirty", "maintenance", "out_of_service"].includes(target?.status)) {
        alert(`Room ${b.roomNumber} is ${target.status}. Housekeeping must mark it clean first.`);
        return;
      }
      if (bookings.some((x) => x.id !== b.id && x.roomId === b.roomId && x.status === "checked_in")) {
        alert(`Room ${b.roomNumber} still has a checked-in guest. Check them out first.`);
        return;
      }
      if (b.cancelRequestedAt) return alert("Approve or reject the cancellation request first.");
      const now = getLocalDateStr(0);
      if (now < b.checkIn || now >= b.checkOut) {
        alert(`Check-in not allowed today. This booking is for ${b.checkIn} to ${b.checkOut}.`);
        return;
      }
      const room = rooms.find((r) => r.id === b.roomId || r.roomNumber === b.roomNumber);
      const nights = Math.max(1, Number(b.nights || computeStayNights(b.checkIn, b.checkOut)));
      const roomAmount =
        Number(b.roomSubtotal || 0) > 0
          ? Number(b.roomSubtotal)
          : nights * Number(room?.rate || 0);
      const alreadyPaid = Math.round(Number(b.amountPaid ?? b.depositPaid ?? b.downpaymentPaid ?? 0) * 100) / 100;
      const initialDiscount = Boolean(b.isPwdSenior || Number(b.pwdSeniorDiscount || 0) > 0);

      helpers.openModal(`
        <div class="space-y-4">
          <div class="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h3 class="text-base font-bold text-white">Check-In &amp; Payment — Room ${b.roomNumber}</h3>
              <p class="text-xs text-slate-400">${b.guestName} • ${b.checkIn} → ${b.checkOut} (${nights} night(s))</p>
            </div>
            <button type="button" id="close-ci-modal" class="text-xs text-slate-400 hover:text-white cursor-pointer">✕</button>
          </div>

          <form id="checkin-pay-form" class="space-y-3.5">
            <label class="flex items-center justify-between p-3 rounded-xl bg-obsidian border border-slate-800 cursor-pointer">
              <div>
                <p class="text-xs font-semibold text-white">Apply PWD / Senior Citizen Discount</p>
                <p class="text-[11px] text-slate-400">20% discount + VAT exemption (0%)</p>
              </div>
              <input id="ci-pwd-senior" type="checkbox" ${initialDiscount ? "checked" : ""}
                class="h-4 w-4 rounded border-slate-600 bg-obsidian text-violet-500" />
            </label>

            <div id="ci-calc-box" class="p-3.5 rounded-xl bg-obsidian border border-slate-800 space-y-1.5 text-xs"></div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs text-slate-400 mb-1">Amount Collected Now (${currency})</label>
                <input id="ci-pay-amount" type="number" min="0" step="0.01" required
                  class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm font-mono text-white" />
              </div>
              <div>
                <label class="block text-xs text-slate-400 mb-1">Payment Method</label>
                <select id="ci-pay-method" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white">
                  <option value="Cash">Cash</option>
                  <option value="GCash / E-Wallet">GCash / E-Wallet</option>
                  <option value="Credit / Debit Card">Credit / Debit Card</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </select>
              </div>
            </div>

            <div class="flex justify-end gap-2 pt-2">
              <button type="button" id="cancel-ci-modal" class="px-3.5 py-2 rounded-lg bg-slate-800 text-xs font-semibold text-slate-300 cursor-pointer">Cancel</button>
              <button type="submit" class="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold cursor-pointer">
                Complete Check-In
              </button>
            </div>
          </form>
        </div>
      `);

      const pwdCb = document.getElementById("ci-pwd-senior");
      const amtInput = document.getElementById("ci-pay-amount");
      const calcBox = document.getElementById("ci-calc-box");

      function renderCheckinCalc(syncInput = false) {
        const isPwd = Boolean(pwdCb?.checked);
        const calc = calculateBillBreakdown({
          grossSubtotal: roomAmount,
          taxRate,
          isPwdSenior: isPwd,
          amountPaid: alreadyPaid
        });

        if (syncInput && amtInput) {
          amtInput.value = calc.balanceDue.toFixed(2);
        }

        if (calcBox) {
          calcBox.innerHTML = `
            <div class="flex justify-between text-slate-400">
              <span>Room Stay (${nights}n)</span>
              <span class="font-mono text-slate-200">${fmtMoney(currency, roomAmount)}</span>
            </div>
            ${
              isPwd
                ? `<div class="flex justify-between text-violet-300">
                    <span>PWD / Senior Discount (20%)</span>
                    <span class="font-mono">-${fmtMoney(currency, calc.pwdSeniorDiscount)}</span>
                  </div>`
                : ""
            }
            <div class="flex justify-between text-slate-400">
              <span>VAT included (${calc.effectiveTaxRate}%)</span>
              <span class="font-mono text-slate-200">${fmtMoney(currency, calc.tax)}</span>
            </div>
            <div class="flex justify-between font-bold text-white pt-1.5 border-t border-slate-800">
              <span>Total Stay Bill</span>
              <span class="font-mono">${fmtMoney(currency, calc.totalBill)}</span>
            </div>
            ${
              alreadyPaid > 0
                ? `<div class="flex justify-between text-sky-400">
                    <span>Deposit / Already Paid</span>
                    <span class="font-mono">-${fmtMoney(currency, alreadyPaid)}</span>
                  </div>`
                : ""
            }
            <div class="flex justify-between font-bold text-emerald-400 pt-1 border-t border-slate-800">
              <span>Balance Due at Check-In</span>
              <span class="font-mono">${fmtMoney(currency, calc.balanceDue)}</span>
            </div>
          `;
        }
      }

      renderCheckinCalc(true);
      if (pwdCb) pwdCb.onchange = () => renderCheckinCalc(true);

      document.getElementById("close-ci-modal").onclick = () => helpers.closeModal();
      document.getElementById("cancel-ci-modal").onclick = () => helpers.closeModal();

      document.getElementById("checkin-pay-form").onsubmit = async (e) => {
        e.preventDefault();
        const isPwd = Boolean(pwdCb?.checked);
        const collectedNow = Math.max(0, Number(amtInput?.value || 0));
        const method = document.getElementById("ci-pay-method")?.value || "Cash";
        const newTotalPaid = Math.round((alreadyPaid + collectedNow) * 100) / 100;
        const nowIso = new Date().toISOString();

        const finalCalc = calculateBillBreakdown({
          grossSubtotal: roomAmount,
          taxRate,
          isPwdSenior: isPwd,
          amountPaid: newTotalPaid
        });

        await updateRecord("bookings", b.id, {
          status: "checked_in",
          nights,
          roomSubtotal: roomAmount,
          isPwdSenior: isPwd,
          pwdSeniorDiscount: finalCalc.pwdSeniorDiscount,
          totalAmount: finalCalc.totalBill,
          amountPaid: newTotalPaid,
          paymentStatus: finalCalc.balanceDue <= 0 ? "paid" : "partial",
          checkedInBy: user.name,
          checkedInAt: nowIso
        });

        if (room) {
          await updateRecord("rooms", room.id, { status: "occupied", rush: false });
          if (roomAmount > 0) {
            await createRecord("folio_items", {
              bookingId: b.id,
              roomNumber: b.roomNumber,
              description: `Room Stay (${nights} Night(s) @ ${fmtMoney(currency, room.rate)})`,
              amount: roomAmount,
              category: "room_stay",
              addedBy: user.name,
              voided: false,
              createdAt: nowIso
            });
          }
        }

        if (collectedNow > 0) {
          const receiptNo = "OR-" + Math.floor(100000 + Math.random() * 900000);
          await createRecord("payments", {
            receiptNo,
            bookingId: b.id,
            roomNumber: b.roomNumber,
            guestName: b.guestName,
            isPwdSenior: isPwd,
            pwdSeniorDiscount: finalCalc.pwdSeniorDiscount,
            paymentType: "Check-In Payment",
            subtotal: finalCalc.discountedSubtotal,
            tax: finalCalc.tax,
            totalPaid: collectedNow,
            method,
            processedBy: user.name,
            processedUsername: user.username,
            processedRole: user.role,
            paidAt: nowIso
          });

          await createRecord("audit_logs", {
            action: "Checked In & Collected Payment",
            target: `Room ${b.roomNumber} (${b.guestName})`,
            details: `${receiptNo} • ${fmtMoney(currency, collectedNow)} via ${method}${isPwd ? " • PWD/Senior 20% + VAT Exempt" : ""}`,
            actorName: user.name,
            actorUsername: user.username,
            actorRole: user.role,
            createdAt: nowIso
          });
        }

        helpers.closeModal();
      };
    };
  });

  container.querySelectorAll("[data-bill-b]").forEach((btn) => {
    btn.onclick = () => helpers.navigateTo("billingPos", { bookingId: btn.dataset.billB });
  });

  container.querySelectorAll("[data-cancel-b]").forEach((btn) => {
    btn.onclick = () => cancelByStaff(bookings.find((x) => x.id === btn.dataset.cancelB), state);
  });
}
