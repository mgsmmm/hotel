import { createRecord, updateRecord } from "../services/db.js";
import { showBookingReceiptModal, calculateBillBreakdown } from "./guestPortal.js";

const REQUEST_PRESETS = [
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

export function renderRequests(container, state, helpers, params = {}) {
  const {
    user,
    rooms = [],
    bookings = [],
    folioItems = [],
    payments = [],
    guestRequests = [],
    settings = []
  } = state;

  const currency = settings[0]?.currency || "₱";
  const taxRate = Number(settings[0]?.taxRate ?? 12);
  const hotelName = settings[0]?.hotelName || "Hotel MS";
  const isStaff = ["admin", "front_desk", "housekeeping"].includes(user.role);

  if (!isStaff) {
    const myBookings = bookings.filter(
      (b) =>
        b.status !== "checked_out" &&
        (b.guestUsername === user.username ||
          b.guestName?.toLowerCase().includes((user.name || "").toLowerCase()))
    );

    const eligibleBookings = myBookings.filter((b) => {
      const sub = Number(b.roomSubtotal || 0);
      const isPwdSenior = Boolean(b.isPwdSenior || Number(b.pwdSeniorDiscount || 0) > 0);
      const calc = calculateBillBreakdown({ grossSubtotal: sub, taxRate, isPwdSenior, amountPaid: 0 });
      const total = Number(b.totalAmount || calc.totalBill);
      const requiredDp = Number(b.downpaymentRequired || Math.round(total * 0.2 * 100) / 100);
      const paid = Number(b.downpaymentPaid || 0);
      return requiredDp > 0 && paid >= requiredDp;
    });

    if (myBookings.length === 0 || eligibleBookings.length === 0) {
      const unpaidBooking = myBookings[0] || null;
      const sub = Number(unpaidBooking?.roomSubtotal || 0);
      const isPwdSenior = Boolean(
        unpaidBooking?.isPwdSenior || Number(unpaidBooking?.pwdSeniorDiscount || 0) > 0
      );
      const calc = calculateBillBreakdown({ grossSubtotal: sub, taxRate, isPwdSenior, amountPaid: 0 });
      const total = Number(unpaidBooking?.totalAmount || calc.totalBill);
      const requiredDp = Number(
        unpaidBooking?.downpaymentRequired || Math.round(total * 0.2 * 100) / 100
      );
      const paid = Number(unpaidBooking?.downpaymentPaid || 0);

      container.innerHTML = `
        <div class="max-w-xl mx-auto bg-panel border border-slate-800 rounded-2xl p-8 text-center shadow-xl">
          <div class="inline-flex items-center justify-center w-12 h-12 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-lg font-bold mb-3">
            20%
          </div>
          <h3 class="text-lg font-bold text-white">20% Downpayment Required for Guest Requests</h3>
          <p class="text-xs text-slate-400 mt-1.5 leading-relaxed">
            ${
              unpaidBooking
                ? `Your reservation for <strong class="text-white">Room ${unpaidBooking.roomNumber}</strong> requires a fixed <strong class="text-sky-400">20% downpayment (${fmtMoney(currency, requiredDp)})</strong> out of <strong class="text-white">${fmtMoney(currency, total)}</strong> before submitting room service or special requests. Current paid: <strong class="text-amber-300">${fmtMoney(currency, paid)}</strong>.`
                : `You need an active room reservation with at least the fixed <strong class="text-sky-400">20% downpayment</strong> settled before submitting room service or special requests.`
            }
          </p>
          <button type="button" id="go-book-for-dp"
            class="mt-5 px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs cursor-pointer shadow-lg shadow-sky-500/20">
            Go to Book a Room & Pay 20% Downpayment
          </button>
        </div>
      `;

      document.getElementById("go-book-for-dp")?.addEventListener("click", () => {
        helpers.navigateTo("guestPortal");
      });
      return;
    }

    const selectedBooking =
      eligibleBookings.find((b) => b.id === params.bookingId) || eligibleBookings[0];

    const myRequests = [...guestRequests]
      .filter(
        (r) =>
          r.guestUsername === user.username ||
          eligibleBookings.some((b) => b.id === r.bookingId)
      )
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

    const bItems = folioItems.filter((f) => f.bookingId === selectedBooking.id && !f.voided);
    const matchingRoom = rooms.find(
      (r) => r.id === selectedBooking.roomId || r.roomNumber === selectedBooking.roomNumber
    );
    const nights = Math.max(1, Number(selectedBooking.nights || 1));
    const fallbackRoomSub = Number(matchingRoom?.rate || 0) * nights;
    const roomSub =
      Number(selectedBooking.roomSubtotal || 0) > 0
        ? Number(selectedBooking.roomSubtotal)
        : bItems.length === 0
        ? fallbackRoomSub
        : 0;
    const addOnSub = bItems.reduce((s, f) => s + Number(f.amount || 0), 0);
    const grossSub = roomSub + addOnSub;
    const isPwdSenior = Boolean(
      selectedBooking.isPwdSenior || Number(selectedBooking.pwdSeniorDiscount || 0) > 0
    );

    const {
      pwdSeniorDiscount,
      totalBill: bTotal,
      paidNow: bPaid,
      balanceAfterDownpayment: bBalance
    } = calculateBillBreakdown({
      grossSubtotal: grossSub,
      taxRate,
      isPwdSenior,
      amountPaid: selectedBooking.downpaymentPaid || 0
    });

    container.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div class="lg:col-span-5 bg-panel border border-slate-800 rounded-2xl p-6 h-fit shadow-xl">
          <div class="flex items-center justify-between mb-3">
            <span class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              ✓ 20% Downpayment Verified
            </span>
            <button type="button" id="req-view-receipt-btn"
              class="text-xs font-semibold text-sky-400 hover:underline cursor-pointer">
              View Receipt (${selectedBooking.downpaymentReceiptNo || "OR"})
            </button>
          </div>

          <h3 class="text-lg font-bold text-white">Submit a Stay Request</h3>
          <p class="text-xs text-slate-400 mt-0.5 mb-5">Request room amenities, dining, or housekeeping. Paid add-ons automatically update your receipt balance.</p>

          <form id="guest-request-form" class="space-y-4">
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Active Reservation</label>
              <select id="gr-booking"
                class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-sm text-white focus:outline-none focus:border-sky-400">
                ${eligibleBookings
                  .map(
                    (b) =>
                      `<option value="${b.id}" ${b.id === selectedBooking.id ? "selected" : ""}>Room ${b.roomNumber} — ${b.checkIn} → ${b.checkOut}</option>`
                  )
                  .join("")}
              </select>
            </div>

            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Request Type</label>
              <select id="gr-preset"
                class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-sm text-white focus:outline-none focus:border-sky-400">
                ${REQUEST_PRESETS.map(
                  (p, idx) => `<option value="${idx}">${p.label}</option>`
                ).join("")}
              </select>
            </div>

            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Details / Instructions</label>
              <textarea id="gr-details" rows="3" required placeholder="Specify quantity, preferred delivery time, or notes..."
                class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-sm text-white focus:outline-none focus:border-sky-400"></textarea>
            </div>

            <div class="p-3 rounded-xl bg-obsidian border border-slate-800 text-xs flex items-center justify-between">
              <span class="text-slate-400">Add-On Charge (Added to Final Bill):</span>
              <strong id="gr-addon-amount" class="font-mono text-sky-400">${fmtMoney(currency, 0)}</strong>
            </div>

            <button type="submit"
              class="w-full py-2.5 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm shadow-lg shadow-sky-500/20 transition cursor-pointer">
              Send Request
            </button>
          </form>
        </div>

        <div class="lg:col-span-7 space-y-5">
          <div class="bg-panel border border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p class="text-[11px] font-semibold uppercase tracking-wider text-sky-400">Current Stay Balance Summary</p>
              <h4 class="text-base font-bold text-white mt-0.5">Room ${selectedBooking.roomNumber} • Receipt ${selectedBooking.downpaymentReceiptNo || "—"}</h4>
              <p class="text-xs text-slate-400 mt-0.5">
                ${isPwdSenior ? `PWD/Senior Disc: <strong class="text-violet-300">-${fmtMoney(currency, pwdSeniorDiscount)}</strong> • ` : ""}
                100% Bill: <strong class="text-white">${fmtMoney(currency, bTotal)}</strong> •
                Paid: <strong class="text-emerald-400">-${fmtMoney(currency, bPaid)}</strong> •
                Balance (100% - 20%): <strong class="text-amber-300">${fmtMoney(currency, bBalance)}</strong>
              </p>
            </div>
            <button type="button" id="req-open-receipt-card"
              class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer">
              Open Full Receipt
            </button>
          </div>

          <div class="bg-panel border border-slate-800 rounded-2xl p-6 shadow-xl">
            <h3 class="text-lg font-bold text-white">My Requests</h3>
            <p class="text-xs text-slate-400 mt-0.5 mb-5">Track live progress from Front Desk & Housekeeping</p>

            ${
              myRequests.length === 0
                ? `<div class="py-10 px-4 rounded-xl bg-obsidian/60 border border-dashed border-slate-800 text-center">
                    <p class="text-sm font-medium text-slate-300">No requests submitted yet</p>
                    <p class="text-xs text-slate-500 mt-1">Use the form on the left to request room service, extra items, or assistance.</p>
                  </div>`
                : `<div class="space-y-3">
                    ${myRequests
                      .map((r) => {
                        const badgeClass =
                          r.status === "completed"
                            ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                            : r.status === "in_progress"
                            ? "bg-sky-500/15 text-sky-300 border-sky-500/30"
                            : "bg-amber-500/15 text-amber-300 border-amber-500/30";
                        return `
                          <div data-searchable class="p-4 rounded-xl bg-obsidian/80 border border-slate-800 flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <div class="flex items-center gap-2">
                                <span class="text-sm font-bold text-white">Room ${r.roomNumber} — ${r.requestType}</span>
                                <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full border capitalize ${badgeClass}">
                                  ${(r.status || "pending").replace("_", " ")}
                                </span>
                              </div>
                              <p class="text-xs text-slate-300 mt-1">${r.details}</p>
                              <p class="text-[11px] text-slate-500 mt-1">Submitted: ${new Date(r.createdAt).toLocaleString()}</p>
                            </div>
                            <div class="text-right">
                              <span class="font-mono text-xs font-semibold ${Number(r.amount || 0) > 0 ? "text-amber-300" : "text-slate-400"}">
                                ${Number(r.amount || 0) > 0 ? `+${fmtMoney(currency, r.amount)}` : "Complimentary"}
                              </span>
                            </div>
                          </div>
                        `;
                      })
                      .join("")}
                  </div>`
            }
          </div>
        </div>
      </div>
    `;

    const bookingSelect = document.getElementById("gr-booking");
    const presetSelect = document.getElementById("gr-preset");
    const addonAmountEl = document.getElementById("gr-addon-amount");

    if (bookingSelect) {
      bookingSelect.onchange = () => {
        helpers.navigateTo("request", { bookingId: bookingSelect.value });
      };
    }

    if (presetSelect && addonAmountEl) {
      presetSelect.onchange = () => {
        const preset = REQUEST_PRESETS[Number(presetSelect.value)] || REQUEST_PRESETS[0];
        addonAmountEl.textContent = fmtMoney(currency, preset.amount);
      };
    }

    const openReceiptHandler = () => {
      const relatedPayment =
        payments.find((p) => p.receiptNo === selectedBooking.downpaymentReceiptNo) ||
        payments.find((p) => p.bookingId === selectedBooking.id);
      showBookingReceiptModal(helpers, {
        booking: selectedBooking,
        payment: relatedPayment,
        folioItems,
        rooms,
        currency,
        taxRate,
        hotelName
      });
    };

    document.getElementById("req-view-receipt-btn")?.addEventListener("click", openReceiptHandler);
    document.getElementById("req-open-receipt-card")?.addEventListener("click", openReceiptHandler);

    document.getElementById("guest-request-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const preset = REQUEST_PRESETS[Number(presetSelect.value)] || REQUEST_PRESETS[0];
      const details = document.getElementById("gr-details").value.trim();
      const nowIso = new Date().toISOString();

      await createRecord("guest_requests", {
        bookingId: selectedBooking.id,
        roomNumber: selectedBooking.roomNumber,
        guestName: selectedBooking.guestName,
        guestUsername: user.username,
        category: preset.category,
        requestType: preset.label,
        details,
        amount: Number(preset.amount || 0),
        billedToFolio: false,
        status: "pending",
        createdAt: nowIso
      });

      await createRecord("audit_logs", {
        action: "Submitted Guest Request",
        target: `Room ${selectedBooking.roomNumber} (${selectedBooking.guestName})`,
        details: `${preset.label} — ${details}`,
        actorName: user.name,
        actorUsername: user.username,
        actorRole: "Hotel Guest",
        createdAt: nowIso
      });

      document.getElementById("gr-details").value = "";
    });

    return;
  }

  const sortedRequests = [...guestRequests].sort((a, b) =>
    String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
  );

  container.innerHTML = `
    <div class="bg-panel border border-slate-800 rounded-2xl p-6 shadow-xl">
      <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h3 class="text-lg font-bold text-white">Guest Service Requests</h3>
          <p class="text-xs text-slate-400 mt-0.5">Requests submitted by verified guests (20% downpayment paid)</p>
        </div>
        <span class="text-xs font-semibold px-3 py-1 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30">
          ${sortedRequests.filter((r) => r.status !== "completed").length} Active Request(s)
        </span>
      </div>

      ${
        sortedRequests.length === 0
          ? `<div class="py-12 text-center text-sm text-slate-400">No guest requests yet.</div>`
          : `<div class="overflow-x-auto">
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
                  ${sortedRequests
                    .map((r) => {
                      const badgeClass =
                        r.status === "completed"
                          ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                          : r.status === "in_progress"
                          ? "bg-sky-500/15 text-sky-300 border-sky-500/30"
                          : "bg-amber-500/15 text-amber-300 border-amber-500/30";
                      return `
                        <tr>
                          <td class="py-3.5 px-3">
                            <p class="font-bold text-white">Room ${r.roomNumber}</p>
                            <p class="text-slate-400">${r.guestName}</p>
                          </td>
                          <td class="py-3.5 px-3">
                            <p class="font-semibold text-slate-200">${r.requestType}</p>
                            <p class="text-slate-400 mt-0.5">${r.details}</p>
                          </td>
                          <td class="py-3.5 px-3 font-mono font-semibold text-sky-300">
                            ${Number(r.amount || 0) > 0 ? fmtMoney(currency, r.amount) : "Free"}
                          </td>
                          <td class="py-3.5 px-3">
                            <span class="px-2.5 py-0.5 rounded-full text-[10px] font-semibold border capitalize ${badgeClass}">
                              ${(r.status || "pending").replace("_", " ")}
                            </span>
                          </td>
                          <td class="py-3.5 px-3 text-right space-x-1.5">
                            ${
                              r.status === "pending"
                                ? `<button type="button" data-req-progress="${r.id}"
                                    class="px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 font-semibold cursor-pointer">
                                    In Progress
                                  </button>`
                                : ""
                            }
                            ${
                              r.status !== "completed"
                                ? `<button type="button" data-req-complete="${r.id}"
                                    class="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold cursor-pointer">
                                    Complete
                                  </button>`
                                : `<span class="text-[11px] text-slate-500">Handled by ${r.handledBy || "Staff"}</span>`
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
  `;

  container.querySelectorAll("[data-req-progress]").forEach((btn) => {
    btn.onclick = async () => {
      await updateRecord("guest_requests", btn.dataset.reqProgress, {
        status: "in_progress",
        handledBy: user.name
      });
    };
  });

  container.querySelectorAll("[data-req-complete]").forEach((btn) => {
    btn.onclick = async () => {
      const req = guestRequests.find((x) => x.id === btn.dataset.reqComplete);
      if (!req) return;
      const nowIso = new Date().toISOString();

      await updateRecord("guest_requests", req.id, {
        status: "completed",
        handledBy: user.name,
        completedAt: nowIso,
        billedToFolio: Number(req.amount || 0) > 0
      });

      if (Number(req.amount || 0) > 0 && !req.billedToFolio && req.bookingId) {
        await createRecord("folio_items", {
          bookingId: req.bookingId,
          roomNumber: req.roomNumber,
          description: `Guest Request: ${req.requestType}`,
          amount: Number(req.amount),
          category: "guest_request",
          addedBy: user.name,
          addedByRole: user.role,
          voided: false,
          createdAt: nowIso
        });
      }

      await createRecord("audit_logs", {
        action: "Completed Guest Request",
        target: `Room ${req.roomNumber} (${req.guestName})`,
        details: `${req.requestType}${Number(req.amount || 0) > 0 ? ` (+${fmtMoney(currency, req.amount)} added to folio)` : ""}`,
        actorName: user.name,
        actorUsername: user.username,
        actorRole: user.role,
        createdAt: nowIso
      });
    };
  });
}
