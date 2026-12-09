import { createRecord, updateRecord, deleteRecord } from "../services/db.js";
import { calculateBillBreakdown } from "./guestPortal.js";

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

function computeNights(checkIn, checkOut) {
  const startMs = parseDateMs(checkIn);
  const endMs = parseDateMs(checkOut);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return 1;
  return Math.max(1, Math.round((endMs - startMs) / 86400000));
}

function isRoomAvailableForDates(room, bookings, checkIn, checkOut) {
  if (!room || room.status === "maintenance" || room.status === "out_of_service") {
    return false;
  }

  const reqStart = parseDateMs(checkIn);
  const reqEnd = parseDateMs(checkOut);

  return !bookings.some((b) => {
    const status = String(b.status || "").toLowerCase();
    if (status === "checked_out" || status === "cancelled" || status === "canceled") {
      return false;
    }

    const matchesRoom =
      (room.id && b.roomId === room.id) ||
      (room.roomNumber && String(b.roomNumber).trim() === String(room.roomNumber).trim());
    if (!matchesRoom) return false;

    const bStart = parseDateMs(b.checkIn);
    const bEnd = parseDateMs(b.checkOut);

    if (
      !Number.isFinite(reqStart) ||
      !Number.isFinite(reqEnd) ||
      !Number.isFinite(bStart) ||
      !Number.isFinite(bEnd)
    ) {
      return true;
    }

    const effectiveReqEnd = reqEnd > reqStart ? reqEnd : reqStart + 86400000;
    const effectiveBEnd = bEnd > bStart ? bEnd : bStart + 86400000;

    // Checkout on Dec 14 makes Dec 14 check-in available (Dec 14 < Dec 14 is false)
    return reqStart < effectiveBEnd && effectiveReqEnd > bStart;
  });
}

export function renderReservations(container, state, helpers) {
  const { user, rooms, bookings, settings } = state;
  const currency = settings[0]?.currency || "₱";
  const taxRate = Number(settings[0]?.taxRate ?? 12);

  const today = getLocalDateStr(0);
  const tomorrow = getLocalDateStr(1);

  const initialAvailableRooms = [...rooms]
    .filter((r) => isRoomAvailableForDates(r, bookings, today, tomorrow))
    .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber));

  const activeBookings = bookings.filter((b) => b.status !== "checked_out");

  container.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="bg-panel border border-slate-800 rounded-2xl p-5 h-fit">
        <h3 class="text-base font-bold text-white mb-1">New Reservation</h3>
        <p class="text-xs text-slate-400 mb-4">Select check-in & check-out dates first, then assign an available room</p>

        <form id="res-form" class="space-y-3.5">
          <!-- 1. CHECK-IN & CHECK-OUT DATES FIRST -->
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

          <!-- 2. AVAILABLE ROOMS FOR CHOSEN DATES -->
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
            <div class="flex justify-between font-bold text-white pt-1 border-t border-slate-800">
              <span>100% of Bill</span>
              <span id="res-total" class="font-mono">${fmtMoney(currency, 0)}</span>
            </div>
            <div class="flex justify-between text-sky-400">
              <span>20% Downpayment</span>
              <span id="res-dp" class="font-mono">-${fmtMoney(currency, 0)}</span>
            </div>
            <div class="flex justify-between font-bold text-amber-300 pt-1 border-t border-slate-800">
              <span>Balance After Downpayment (100% - 20%)</span>
              <span id="res-balance" class="font-mono">${fmtMoney(currency, 0)}</span>
            </div>
          </div>

          <button type="submit" id="res-submit-btn" ${initialAvailableRooms.length === 0 ? "disabled" : ""}
            class="w-full py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-semibold text-xs cursor-pointer">
            Create Reservation
          </button>
        </form>
      </div>

      <div class="lg:col-span-2 bg-panel border border-slate-800 rounded-2xl p-5">
        <h3 class="text-base font-bold text-white mb-4">Active & Upcoming Bookings</h3>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead>
              <tr class="border-b border-slate-800 text-slate-400">
                <th class="pb-3">Room</th>
                <th class="pb-3">Guest</th>
                <th class="pb-3">Stay & Billing</th>
                <th class="pb-3">Status</th>
                <th class="pb-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/70">
              ${
                activeBookings.length === 0
                  ? `<tr><td colspan="5" class="py-8 text-center text-slate-500">No active or upcoming bookings right now.</td></tr>`
                  : activeBookings
                      .map((b) => {
                        const room = rooms.find((r) => r.id === b.roomId || r.roomNumber === b.roomNumber);
                        const nights = Math.max(1, Number(b.nights || computeNights(b.checkIn, b.checkOut)));
                        const roomSub =
                          Number(b.roomSubtotal || 0) > 0
                            ? Number(b.roomSubtotal)
                            : Number(room?.rate || 0) * nights;
                        const isPwdSenior = Boolean(b.isPwdSenior || Number(b.pwdSeniorDiscount || 0) > 0);
                        const calc = calculateBillBreakdown({
                          grossSubtotal: roomSub,
                          taxRate,
                          isPwdSenior,
                          amountPaid: b.downpaymentPaid || 0
                        });

                        const totalBill =
                          Number(b.totalAmount || 0) > 0 ? Number(b.totalAmount) : calc.totalBill;
                        const dp20 =
                          Number(b.downpaymentRequired || 0) > 0
                            ? Number(b.downpaymentRequired)
                            : calc.downpayment20;
                        const balAfter = Math.max(
                          0,
                          Math.round((totalBill - Number(b.downpaymentPaid || 0)) * 100) / 100
                        );

                        return `
                        <tr>
                          <td class="py-3 font-bold text-white">Room ${b.roomNumber}</td>
                          <td class="py-3">
                            <p class="text-slate-200 font-medium">${b.guestName}</p>
                            <p class="text-slate-500">${b.guestPhone || ""}</p>
                            ${
                              isPwdSenior
                                ? `<span class="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-violet-500/15 text-violet-300 border border-violet-500/30">
                                    PWD / Senior Discount
                                  </span>`
                                : ""
                            }
                          </td>
                          <td class="py-3 text-slate-300 space-y-0.5">
                            <p>${b.checkIn} → ${b.checkOut} (${nights}n)</p>
                            <p class="text-[11px] text-slate-400">100% Bill: <strong class="text-white font-mono">${fmtMoney(currency, totalBill)}</strong> • 20% DP: <span class="text-sky-400 font-mono">-${fmtMoney(currency, dp20)}</span></p>
                            <p class="text-[11px] text-amber-300 font-semibold">Balance (100% - 20%): <span class="font-mono">${fmtMoney(currency, balAfter)}</span></p>
                          </td>
                          <td class="py-3">
                            <span class="px-2 py-0.5 rounded-full text-[11px] border capitalize ${
                              b.status === "checked_in"
                                ? "bg-sky-500/15 text-sky-300 border-sky-500/30"
                                : "bg-amber-500/15 text-amber-300 border-amber-500/30"
                            }">
                              ${b.status.replace("_", " ")}
                            </span>
                          </td>
                          <td class="py-3 text-right space-x-1">
                            ${
                              b.status === "reserved"
                                ? `<button data-checkin-b="${b.id}" class="px-2.5 py-1 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 cursor-pointer">Check In</button>`
                                : ""
                            }
                            ${
                              b.status === "checked_in"
                                ? `<button data-bill-b="${b.id}" class="px-2.5 py-1 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 cursor-pointer">Folio</button>`
                                : ""
                            }
                            <button data-cancel-b="${b.id}" class="px-2.5 py-1 rounded bg-rose-500/15 text-rose-300 cursor-pointer">Cancel</button>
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

  const roomSel = document.getElementById("res-room");
  const roomLabel = document.getElementById("res-room-label");
  const submitBtn = document.getElementById("res-submit-btn");
  const inInput = document.getElementById("res-in");
  const outInput = document.getElementById("res-out");
  const pwdSeniorCb = document.getElementById("res-pwd-senior");

  let currentAvailableRooms = [...initialAvailableRooms];

  function updateSummary() {
    const selected = currentAvailableRooms.find((r) => r.id === roomSel?.value) || currentAvailableRooms[0] || null;
    const nights = computeNights(inInput?.value, outInput?.value);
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
    const totEl = document.getElementById("res-total");
    const dpEl = document.getElementById("res-dp");
    const balEl = document.getElementById("res-balance");

    if (nightsEl) nightsEl.textContent = `Room Rate (${nights} night(s))`;
    if (subEl) subEl.textContent = fmtMoney(currency, subtotal);
    if (discRow) {
      discRow.classList.toggle("hidden", !isPwdSenior);
      discRow.classList.toggle("flex", isPwdSenior);
    }
    if (discEl) discEl.textContent = `-${fmtMoney(currency, calc.pwdSeniorDiscount)}`;
    if (totEl) totEl.textContent = fmtMoney(currency, calc.totalBill);
    if (dpEl) dpEl.textContent = `-${fmtMoney(currency, calc.downpayment20)}`;
    if (balEl) balEl.textContent = fmtMoney(currency, calc.balanceAfterDownpayment);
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
    const room = currentAvailableRooms.find((r) => r.id === document.getElementById("res-room").value) || rooms.find((r) => r.id === document.getElementById("res-room").value);
    if (!room) return;

    if (!isRoomAvailableForDates(room, bookings, checkIn, checkOut)) {
      alert(`Room ${room.roomNumber} is not available for ${checkIn} → ${checkOut}.`);
      refreshAvailableRoomsForDates();
      return;
    }

    const nights = computeNights(checkIn, checkOut);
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
      downpaymentRequired: calc.downpayment20,
      downpaymentPaid: 0,
      status: "reserved"
    });

    if (createdBooking && !bookings.some((b) => b.id === createdBooking.id)) {
      bookings.push(createdBooking);
    }
    refreshAvailableRoomsForDates();

    if (checkIn <= today && room.status === "available") {
      await updateRecord("rooms", room.id, { status: "reserved" });
    }
  };

  container.querySelectorAll("[data-checkin-b]").forEach((btn) => {
    btn.onclick = async () => {
      const b = bookings.find((x) => x.id === btn.dataset.checkinB);
      if (!b) return;
      const room = rooms.find((r) => r.id === b.roomId);
      const nights = Math.max(1, Number(b.nights || computeNights(b.checkIn, b.checkOut)));
      const roomAmount =
        Number(b.roomSubtotal || 0) > 0
          ? Number(b.roomSubtotal)
          : nights * Number(room?.rate || 0);

      await updateRecord("bookings", b.id, {
        status: "checked_in",
        nights,
        roomSubtotal: roomAmount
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
            createdAt: new Date().toISOString()
          });
        }
      }
    };
  });

  container.querySelectorAll("[data-bill-b]").forEach((btn) => {
    btn.onclick = () => helpers.navigateTo("billingPos", { bookingId: btn.dataset.billB });
  });

  container.querySelectorAll("[data-cancel-b]").forEach((btn) => {
    btn.onclick = async () => {
      const b = bookings.find((x) => x.id === btn.dataset.cancelB);
      if (b && b.roomId) {
        await updateRecord("rooms", b.roomId, { status: "available", rush: false });
      }
      await deleteRecord("bookings", btn.dataset.cancelB);
    };
  });
}
