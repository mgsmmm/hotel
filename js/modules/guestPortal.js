import { createRecord, updateRecord } from "../services/db.js";

const ROOM_PREVIEWS = {
  "Standard Room": {
    image: "https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=1000&q=80",
    badge: "Cozy & Essential",
    specs: "1 Queen Bed • Up to 2 Guests • 24 sqm",
    amenities: ["Free Wi-Fi", "Smart TV", "Air Conditioning", "En-suite Shower"]
  },
  "Superior Room": {
    image: "https://images.unsplash.com/photo-1618773928121-c32242e63f39?auto=format&fit=crop&w=1000&q=80",
    badge: "Upgraded Comfort",
    specs: "1 King or 2 Twin Beds • Up to 2 Guests • 28 sqm",
    amenities: ["City View", "Mini Fridge", "Coffee & Tea Set", "Work Desk"]
  },
  "Deluxe Room": {
    image: "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1000&q=80",
    badge: "High-Floor View",
    specs: "1 King Bed • Up to 2 Guests • 34 sqm",
    amenities: ["Panoramic Window", "Rain Shower", "Plush Bathrobes", "Espresso Machine"]
  },
  "Executive / Club Room": {
    image: "https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1000&q=80",
    badge: "Club Lounge Access",
    specs: "1 King Bed • Up to 2 Guests • 40 sqm",
    amenities: ["Executive Lounge", "Free Breakfast", "Evening Cocktails", "Dedicated Workspace"]
  },
  "Family Room": {
    image: "https://images.unsplash.com/photo-1596394516093-501ba68a0ba6?auto=format&fit=crop&w=1000&q=80",
    badge: "Spacious Multi-Bed",
    specs: "2 Queen Beds • Up to 4 Guests • 46 sqm",
    amenities: ["2 Queen Beds", "Kid-Friendly Space", "Large Smart TV", "Mini Bar"]
  },
  "Junior Suite / Studio": {
    image: "https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&w=1000&q=80",
    badge: "Lounge + Kitchenette",
    specs: "1 King Bed + Sofa Lounge • Up to 3 Guests • 54 sqm",
    amenities: ["Sitting Lounge", "Compact Kitchenette", "Soaking Tub", "Smart Lighting"]
  },
  "One-Bedroom Suite": {
    image: "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1000&q=80",
    badge: "Separate Living Room",
    specs: "1 King Bedroom + Living Area • Up to 3 Guests • 68 sqm",
    amenities: ["Private Living Room", "Dining Nook", "Walk-In Closet", "Bathtub & Rain Shower"]
  },
  "Executive Suite": {
    image: "https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1000&q=80",
    badge: "Corner Luxury Suite",
    specs: "1 King Bedroom + Conference Lounge • Up to 4 Guests • 85 sqm",
    amenities: ["Corner Skyline View", "Club Lounge Access", "Guest Powder Room", "Bar Counter"]
  },
  "Presidential Suite": {
    image: "https://images.unsplash.com/photo-1631049552057-403cdb8f0658?auto=format&fit=crop&w=1000&q=80",
    badge: "Flagship Top-Floor Suite",
    specs: "Master King + Private Dining & Lounge • Up to 4 Guests • 130 sqm",
    amenities: ["360° City Panorama", "Private Dining Room", "Jacuzzi Tub", "24/7 Butler Service"]
  }
};

function getLocalDateStr(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function getRoomPreview(room) {
  if (!room) {
    return {
      image: ROOM_PREVIEWS["Standard Room"].image,
      badge: "Unavailable",
      specs: "No rooms available for selected dates",
      amenities: []
    };
  }
  return (
    ROOM_PREVIEWS[room.subTier] ||
    ROOM_PREVIEWS[room.type] ||
    ROOM_PREVIEWS["Standard Room"]
  );
}

function buildRightPreviewCardHtml(room, currency) {
  if (!room) {
    return `
      <div class="bg-panel border border-slate-800 rounded-2xl p-5 shadow-xl">
        <h3 class="text-base font-bold text-white">Room Category Preview</h3>
        <p class="text-xs text-slate-400 mt-1">No rooms available for your chosen check-in and check-out dates.</p>
      </div>
    `;
  }

  const preview = getRoomPreview(room);
  const title = room.subTier || room.type;

  return `
    <div class="bg-panel border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
      <div class="grid grid-cols-1 md:grid-cols-12">
        <div class="md:col-span-5 relative min-h-[190px] bg-slate-900">
          <img
            src="${preview.image}"
            alt="${title} preview"
            onerror="this.style.display='none'; this.nextElementSibling.classList.remove('hidden');"
            class="h-full w-full object-cover"
          />
          <div class="hidden h-full w-full bg-gradient-to-br from-sky-900/60 via-slate-900 to-indigo-950 flex items-center justify-center p-4 text-center">
            <div>
              <p class="text-sm font-bold text-white">${title}</p>
              <p class="text-[11px] text-sky-300 mt-0.5">${preview.specs}</p>
            </div>
          </div>

          <span class="absolute top-3 left-3 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-950/80 text-sky-300 border border-sky-400/30 backdrop-blur-sm">
            ${preview.badge}
          </span>
        </div>

        <div class="md:col-span-7 p-5 flex flex-col justify-between gap-3">
          <div>
            <div class="flex items-start justify-between gap-2">
              <div>
                <p class="text-[11px] font-semibold uppercase tracking-wider text-sky-400">Selected Room Preview</p>
                <h3 class="text-base font-bold text-white mt-0.5">Room ${room.roomNumber} — ${title}</h3>
              </div>
              <span class="px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-500/30 text-xs font-bold text-sky-300 shrink-0">
                ${currency}${Number(room.rate).toLocaleString()} / night
              </span>
            </div>

            <p class="text-xs text-slate-400 mt-1">${preview.specs}</p>
            <p class="text-xs text-slate-300 mt-2 leading-relaxed">${room.description || ""}</p>
          </div>

          <div class="flex flex-wrap gap-1.5 pt-1">
            ${preview.amenities
              .map(
                (item) =>
                  `<span class="px-2.5 py-0.5 rounded-md bg-obsidian border border-slate-800 text-[10px] font-medium text-slate-300">${item}</span>`
              )
              .join("")}
          </div>
        </div>
      </div>
    </div>
  `;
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

function computeStayNights(checkIn, checkOut) {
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

export function calculateBillBreakdown({
  grossSubtotal,
  taxRate = 12,
  isPwdSenior = false,
  amountPaid = 0
}) {
  const cleanGross = Math.max(0, Math.round(Number(grossSubtotal || 0) * 100) / 100);
  const pwdSeniorDiscount = isPwdSenior
    ? Math.round(cleanGross * 0.2 * 100) / 100
    : 0;
  const discountedSubtotal = Math.max(0, Math.round((cleanGross - pwdSeniorDiscount) * 100) / 100);
  const effectiveTaxRate = isPwdSenior ? 0 : Number(taxRate || 0);
  const tax = Math.round(discountedSubtotal * (effectiveTaxRate / 100) * 100) / 100;
  const totalBill = Math.round((discountedSubtotal + tax) * 100) / 100;
  const downpayment20 = Math.round(totalBill * 0.2 * 100) / 100;
  const paidNow = Math.round(Number(amountPaid || 0) * 100) / 100;
  const balanceAfterDownpayment = Math.max(0, Math.round((totalBill - paidNow) * 100) / 100);

  return {
    grossSubtotal: cleanGross,
    pwdSeniorDiscount,
    discountedSubtotal,
    effectiveTaxRate,
    tax,
    totalBill,
    downpayment20,
    paidNow,
    balanceAfterDownpayment
  };
}

export function showBookingReceiptModal(
  helpers,
  {
    booking,
    payment,
    folioItems = [],
    rooms = [],
    currency = "₱",
    taxRate = 12,
    hotelName = "Hotel MS"
  }
) {
  if (!helpers?.openModal || !booking) return;

  const activeItems = folioItems.filter((f) => f.bookingId === booking.id && !f.voided);
  const matchingRoom = rooms.find((r) => r.id === booking.roomId || r.roomNumber === booking.roomNumber);
  const nights = Math.max(1, Number(booking.nights || computeStayNights(booking.checkIn, booking.checkOut)));
  const fallbackRoomSub = Number(matchingRoom?.rate || 0) * nights;

  const roomSubtotal =
    Number(booking.roomSubtotal || 0) > 0
      ? Number(booking.roomSubtotal)
      : activeItems.length === 0
      ? fallbackRoomSub
      : 0;
  const addOnSubtotal = activeItems.reduce((s, f) => s + Number(f.amount || 0), 0);
  const grossSubtotal = roomSubtotal + addOnSubtotal;
  const isPwdSenior = Boolean(booking.isPwdSenior || Number(booking.pwdSeniorDiscount || 0) > 0);
  const paidOverride = booking.downpaymentPaid ?? payment?.totalPaid ?? 0;

  const {
    pwdSeniorDiscount,
    effectiveTaxRate,
    tax,
    totalBill,
    downpayment20,
    paidNow: amountPaid,
    balanceAfterDownpayment
  } = calculateBillBreakdown({
    grossSubtotal,
    taxRate,
    isPwdSenior,
    amountPaid: paidOverride
  });

  const receiptNo = payment?.receiptNo || booking.downpaymentReceiptNo || "OR-PENDING";
  const paidDate = payment?.paidAt || booking.downpaymentPaidAt || new Date().toISOString();

  helpers.openModal(`
    <div id="printable-receipt" class="space-y-4">
      <div class="flex items-start justify-between border-b border-slate-800 pb-3">
        <div>
          <p class="text-[11px] font-semibold uppercase tracking-wider text-sky-400">${hotelName} • Official Receipt</p>
          <h3 class="text-lg font-bold text-white mt-0.5">${receiptNo}</h3>
          <p class="text-[11px] text-slate-400 mt-0.5">Issued: ${new Date(paidDate).toLocaleString()}</p>
        </div>
        <div class="flex flex-col items-end gap-1">
          <span class="px-2.5 py-1 rounded-full text-[11px] font-semibold ${
            balanceAfterDownpayment <= 0
              ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
              : "bg-sky-500/15 text-sky-300 border border-sky-500/30"
          }">
            ${balanceAfterDownpayment <= 0 ? "100% PAID" : "20% DOWNPAYMENT PAID"}
          </span>
          ${
            isPwdSenior
              ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-violet-500/15 text-violet-300 border border-violet-500/30">
                  PWD / SENIOR 20% + VAT EXEMPT
                </span>`
              : ""
          }
        </div>
      </div>

      <div class="p-4 rounded-xl bg-obsidian border border-slate-800 text-xs space-y-1.5">
        <div class="flex justify-between">
          <span class="text-slate-400">Guest Name:</span>
          <strong class="text-white">${booking.guestName}</strong>
        </div>
        <div class="flex justify-between">
          <span class="text-slate-400">Contact:</span>
          <span class="text-slate-200">${booking.guestPhone || "—"} ${booking.guestEmail ? `• ${booking.guestEmail}` : ""}</span>
        </div>
        <div class="flex justify-between">
          <span class="text-slate-400">Room:</span>
          <strong class="text-white">Room ${booking.roomNumber}${booking.roomType ? ` (${booking.roomType})` : ""}</strong>
        </div>
        <div class="flex justify-between">
          <span class="text-slate-400">Stay Schedule:</span>
          <span class="text-slate-200">${booking.checkIn} → ${booking.checkOut} (${nights} night(s))</span>
        </div>
        <div class="flex justify-between">
          <span class="text-slate-400">Payment Method:</span>
          <span class="text-slate-200">${payment?.method || booking.downpaymentMethod || "Online / E-Wallet"}${payment?.referenceNo || booking.downpaymentRef ? ` (Ref: ${payment?.referenceNo || booking.downpaymentRef})` : ""}</span>
        </div>
      </div>

      <div class="p-4 rounded-xl bg-obsidian/70 border border-slate-800 text-xs space-y-2">
        <p class="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Bill & Downpayment Breakdown</p>
        ${
          roomSubtotal > 0
            ? `<div class="flex justify-between text-slate-300">
                <span>Room Stay (${nights} night(s))</span>
                <span class="font-mono">${fmtMoney(currency, roomSubtotal)}</span>
              </div>`
            : ""
        }
        ${activeItems
          .map(
            (i) => `
          <div class="flex justify-between text-slate-300">
            <span>${i.description}</span>
            <span class="font-mono">${fmtMoney(currency, i.amount)}</span>
          </div>`
          )
          .join("")}
        ${
          isPwdSenior
            ? `<div class="flex justify-between text-violet-300">
                <span>PWD / Senior Discount (20%)</span>
                <span class="font-mono">-${fmtMoney(currency, pwdSeniorDiscount)}</span>
              </div>
              <div class="flex justify-between text-slate-400">
                <span>VAT / Service Tax (Exempt - 0%)</span>
                <span class="font-mono">${fmtMoney(currency, 0)}</span>
              </div>`
            : `<div class="flex justify-between text-slate-400">
                <span>VAT / Service Tax (${effectiveTaxRate}%)</span>
                <span class="font-mono">${fmtMoney(currency, tax)}</span>
              </div>`
        }
        <div class="flex justify-between font-bold text-white pt-2 border-t border-slate-800">
          <span>100% of Bill (Total Stay)</span>
          <span class="font-mono">${fmtMoney(currency, totalBill)}</span>
        </div>
        <div class="flex justify-between text-sky-400">
          <span>20% Downpayment</span>
          <span class="font-mono">-${fmtMoney(currency, downpayment20)}</span>
        </div>
        <div class="flex justify-between text-emerald-400">
          <span>Paid Now</span>
          <span class="font-mono">-${fmtMoney(currency, amountPaid)}</span>
        </div>
        <div class="flex justify-between text-sm font-bold text-amber-300 pt-1.5 border-t border-slate-800">
          <span>Total Balance After Downpayment</span>
          <span class="font-mono">${fmtMoney(currency, balanceAfterDownpayment)}</span>
        </div>
      </div>

      <div class="flex gap-2.5 pt-1">
        <button type="button" id="print-booking-receipt"
          class="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs cursor-pointer">
          Print Receipt
        </button>
        <button type="button" id="close-booking-receipt"
          class="flex-1 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs cursor-pointer">
          Done
        </button>
      </div>
    </div>
  `);

  document.getElementById("print-booking-receipt")?.addEventListener("click", () => {
    window.print();
  });
  document.getElementById("close-booking-receipt")?.addEventListener("click", () => {
    helpers.closeModal();
  });
}

export function renderGuestPortal(container, state, helpers) {
  const { user, rooms, bookings, folioItems, payments = [], settings } = state;
  const currency = settings[0]?.currency || "₱";
  const taxRate = Number(settings[0]?.taxRate ?? 12);
  const hotelName = settings[0]?.hotelName || "Hotel MS";

  const today = getLocalDateStr(0);
  const tomorrow = getLocalDateStr(1);

  const initialAvailableRooms = [...rooms]
    .filter((r) => isRoomAvailableForDates(r, bookings, today, tomorrow))
    .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber));

  const myBookings = bookings.filter(
    (b) =>
      b.status !== "checked_out" &&
      (b.guestUsername === user.username ||
        b.guestName.toLowerCase().includes(user.name.toLowerCase()))
  );

  container.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <!-- Left Column: Guest Room Reservation Form (Check-In Date First -> Available Rooms) -->
      <div class="lg:col-span-5 bg-panel border border-slate-800 rounded-2xl p-6 h-fit shadow-xl">
        <div class="flex items-center justify-between mb-3">
          <span class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
            20% Downpayment Required
          </span>
          <span id="gb-avail-count" class="text-xs text-slate-400">${initialAvailableRooms.length} rooms available</span>
        </div>

        <h3 class="text-lg font-bold text-white">Reserve a Room</h3>
        <p class="text-xs text-slate-400 mt-0.5 mb-5">Pick your check-in and check-out dates first to view available rooms.</p>

        <form id="guest-book-form" class="space-y-4">
          <!-- STEP 1: CHECK-IN & CHECK-OUT DATES FIRST -->
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-sky-400 mb-1">1. Check-In Date</label>
              <input id="gb-in" type="date" value="${today}" required
                class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-400" />
            </div>
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-sky-400 mb-1">Check-Out Date</label>
              <input id="gb-out" type="date" value="${tomorrow}" required
                class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-400" />
            </div>
          </div>

          <!-- STEP 2: AVAILABLE ROOMS FOR SELECTED DATES -->
          <div>
            <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">2. Available Rooms & Tier</label>
            <select id="gb-room" required
              class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-sm text-white focus:outline-none focus:border-sky-400">
              ${
                initialAvailableRooms.length === 0
                  ? `<option value="">No rooms available for selected dates</option>`
                  : initialAvailableRooms
                      .map(
                        (r) =>
                          `<option value="${r.id}">Room ${r.roomNumber} — ${r.subTier || r.type} (${currency}${Number(r.rate).toLocaleString()} / night)</option>`
                      )
                      .join("")
              }
            </select>
            <p id="selected-room-desc" class="text-[11px] text-sky-300/90 bg-sky-500/10 border border-sky-500/20 rounded-lg p-2.5 mt-2">
              ${initialAvailableRooms[0]?.description || ""}
            </p>
          </div>

          <div>
            <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Guest Full Name</label>
            <input id="gb-name" type="text" required value="${user.name || ""}"
              class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-sm text-white focus:outline-none focus:border-sky-400" />
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Contact Number</label>
              <input id="gb-phone" type="tel" required value="${user.phone || ""}" placeholder="0917-000-0000"
                class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-sm text-white focus:outline-none focus:border-sky-400" />
            </div>
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Email Address</label>
              <input id="gb-email" type="email" required value="${user.email || ""}" placeholder="guest@email.com"
                class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-sm text-white focus:outline-none focus:border-sky-400" />
            </div>
          </div>

          <div class="p-3.5 rounded-xl bg-obsidian/80 border border-slate-800">
            <label class="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <p class="text-xs font-semibold text-white">PWD / Senior Citizen Discount</p>
                <p class="text-[11px] text-slate-400">Automatic 20% discount + VAT exemption on stay</p>
              </div>
              <input id="gb-pwd-senior" type="checkbox"
                class="h-4 w-4 rounded border-slate-600 bg-obsidian text-violet-500 focus:ring-violet-400" />
            </label>
          </div>

          <!-- 100% BILL -> -20% DOWNPAYMENT -> TOTAL BALANCE AFTER DOWNPAYMENT -->
          <div class="p-2.5 rounded-xl bg-obsidian border border-slate-800 space-y-1.5 text-xs">
            <div class="flex justify-between text-slate-400">
              <span id="dp-nights-label">Room Rate (1 night)</span>
              <span id="dp-subtotal" class="font-mono text-slate-200">${currency}0.00</span>
            </div>
            <div id="dp-discount-row" class="hidden justify-between text-violet-300">
              <span>PWD / Senior Discount (20%)</span>
              <span id="dp-discount" class="font-mono">-${currency}0.00</span>
            </div>
            <div class="flex justify-between text-slate-400">
              <span id="dp-tax-label">VAT / Service Tax (${taxRate}%)</span>
              <span id="dp-tax" class="font-mono text-slate-200">${currency}0.00</span>
            </div>
            <div class="flex justify-between font-bold text-white pt-1.5 border-t border-slate-800">
              <span>100% of Bill (Total Stay)</span>
              <span id="dp-total" class="font-mono">${currency}0.00</span>
            </div>
            <div class="flex justify-between font-semibold text-sky-400">
              <span>20% Downpayment</span>
              <span id="dp-required" class="font-mono">-${currency}0.00</span>
            </div>
            <div class="flex justify-between text-sm font-bold text-amber-300 pt-1.5 border-t border-slate-800">
              <span>Total Balance After Downpayment</span>
              <span id="dp-balance" class="font-mono">${currency}0.00</span>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Payment Option</label>
              <select id="gb-pay-option"
                class="w-full px-3 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-400">
                <option value="downpayment">20% Downpayment (Fixed)</option>
                <option value="full">100% Full Payment</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Payment Method</label>
              <select id="gb-pay-method"
                class="w-full px-3 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-400">
                <option value="GCash / E-Wallet">GCash / E-Wallet</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Credit / Debit Card">Credit / Debit Card</option>
                <option value="Cash at Front Desk">Cash at Front Desk</option>
              </select>
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Payment Reference No.</label>
            <input id="gb-pay-ref" type="text" required placeholder="e.g. GCASH-849201 or CASH"
              class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-sm text-white focus:outline-none focus:border-sky-400" />
          </div>

          <div>
            <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Special Requests (Optional)</label>
            <input id="gb-notes" type="text" placeholder="Extra pillows, late arrival, etc."
              class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-sm text-white focus:outline-none focus:border-sky-400" />
          </div>

          <button type="submit" id="gb-submit-btn" ${initialAvailableRooms.length === 0 ? "disabled" : ""}
            class="w-full py-2.5 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-semibold text-sm shadow-lg shadow-sky-500/20 transition cursor-pointer">
            Pay 20% Downpayment & Confirm
          </button>
        </form>
      </div>

      <!-- Right Column: Room Look Preview + Active Bookings & Billing -->
      <div class="lg:col-span-7 space-y-5">
        <div id="right-room-preview">
          ${buildRightPreviewCardHtml(initialAvailableRooms[0], currency)}
        </div>

        <div class="bg-panel border border-slate-800 rounded-2xl p-6 shadow-xl">
          <h3 class="text-lg font-bold text-white">My Reservations & Billing</h3>
          <p class="text-xs text-slate-400 mt-0.5 mb-5">Track your booking status, 20% downpayment receipt, and remaining balance</p>

          ${
            myBookings.length === 0
              ? `<div class="py-10 px-4 rounded-xl bg-obsidian/60 border border-dashed border-slate-800 text-center">
                  <p class="text-sm font-medium text-slate-300">No active reservations yet</p>
                  <p class="text-xs text-slate-500 mt-1">Select your dates and room on the left and pay the 20% downpayment to book your stay.</p>
                </div>`
              : myBookings
                  .map((b) => {
                    const items = folioItems.filter((f) => f.bookingId === b.id && !f.voided);
                    const matchingRoom = rooms.find((r) => r.id === b.roomId || r.roomNumber === b.roomNumber);
                    const nights = Math.max(1, Number(b.nights || computeStayNights(b.checkIn, b.checkOut)));
                    const fallbackRoomSub = Number(matchingRoom?.rate || 0) * nights;

                    const roomSub =
                      Number(b.roomSubtotal || 0) > 0
                        ? Number(b.roomSubtotal)
                        : items.length === 0
                        ? fallbackRoomSub
                        : 0;
                    const addOnSub = items.reduce((s, f) => s + Number(f.amount || 0), 0);
                    const grossSub = roomSub + addOnSub;
                    const isPwdSenior = Boolean(b.isPwdSenior || Number(b.pwdSeniorDiscount || 0) > 0);

                    const {
                      pwdSeniorDiscount,
                      totalBill: total,
                      downpayment20: requiredDp,
                      balanceAfterDownpayment: balanceDue
                    } = calculateBillBreakdown({
                      grossSubtotal: grossSub,
                      taxRate,
                      isPwdSenior,
                      amountPaid: b.downpaymentPaid || 0
                    });

                    const paidAmount = Math.round(Number(b.downpaymentPaid || 0) * 100) / 100;
                    const hasMetDp = paidAmount >= requiredDp && requiredDp > 0;

                    return `
                      <div class="p-5 rounded-xl bg-obsidian/80 border border-slate-800 mb-4">
                        <div class="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-800">
                          <div>
                            <div class="flex items-center gap-2 flex-wrap">
                              <span class="text-base font-bold text-white">Room ${b.roomNumber}</span>
                              <span class="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30 capitalize">
                                ${b.status.replace("_", " ")}
                              </span>
                              <span class="text-[11px] font-medium px-2.5 py-0.5 rounded-full ${
                                hasMetDp
                                  ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                                  : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                              }">
                                ${hasMetDp ? "20% Downpayment Paid" : "Downpayment Pending"}
                              </span>
                              ${
                                isPwdSenior
                                  ? `<span class="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-violet-500/15 text-violet-300 border border-violet-500/30">
                                      PWD / Senior Discount
                                    </span>`
                                  : ""
                              }
                            </div>
                            <p class="text-xs text-slate-300 mt-1.5">${b.guestName} • ${b.guestPhone || "No phone"} ${b.guestEmail ? `• ${b.guestEmail}` : ""}</p>
                            <p class="text-xs text-slate-400 mt-0.5">Stay: ${b.checkIn} → ${b.checkOut} (${nights} night(s))</p>
                            ${b.notes ? `<p class="text-[11px] text-amber-300/90 mt-1">Note: ${b.notes}</p>` : ""}
                          </div>
                          <div class="text-right space-y-0.5">
                            ${
                              isPwdSenior
                                ? `<p class="text-[11px] text-violet-300">PWD / Senior (20%): <strong class="font-mono">-${fmtMoney(currency, pwdSeniorDiscount)}</strong></p>`
                                : ""
                            }
                            <p class="text-[11px] text-slate-400">100% of Bill: <strong class="text-white font-mono">${fmtMoney(currency, total)}</strong></p>
                            <p class="text-[11px] text-sky-400">20% Downpayment: <strong class="font-mono">-${fmtMoney(currency, requiredDp)}</strong></p>
                            <p class="text-[11px] text-emerald-400">Paid Now: <strong class="font-mono">-${fmtMoney(currency, paidAmount)}</strong></p>
                            <p class="text-sm font-bold text-amber-300 pt-1">Balance (100% - 20%): ${fmtMoney(currency, balanceDue)}</p>
                          </div>
                        </div>

                        <div class="mt-3 space-y-1.5">
                          ${
                            roomSub > 0
                              ? `<div class="flex justify-between text-xs text-slate-300">
                                  <span>Room Stay (${nights} night(s))</span>
                                  <span class="font-mono">${fmtMoney(currency, roomSub)}</span>
                                </div>`
                              : ""
                          }
                          ${items
                            .map(
                              (i) => `
                              <div class="flex justify-between text-xs text-slate-300">
                                <span>${i.description}</span>
                                <span class="font-mono">${currency}${Number(i.amount).toLocaleString()}</span>
                              </div>
                            `
                            )
                            .join("")}
                        </div>

                        <div class="mt-4 pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                          <span class="text-[11px] text-slate-400">
                            Receipt: <strong class="font-mono text-sky-300">${b.downpaymentReceiptNo || "—"}</strong>
                          </span>
                          <button type="button" data-view-receipt="${b.id}"
                            class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer">
                            View Receipt
                          </button>
                        </div>
                      </div>
                    `;
                  })
                  .join("")
          }
        </div>
      </div>
    </div>
  `;

  const roomSelect = document.getElementById("gb-room");
  const descPreview = document.getElementById("selected-room-desc");
  const rightPreview = document.getElementById("right-room-preview");
  const availCountEl = document.getElementById("gb-avail-count");
  const inInput = document.getElementById("gb-in");
  const outInput = document.getElementById("gb-out");
  const pwdSeniorCheckbox = document.getElementById("gb-pwd-senior");
  const payOptionSelect = document.getElementById("gb-pay-option");
  const submitBtn = document.getElementById("gb-submit-btn");

  let currentAvailableRooms = [...initialAvailableRooms];

  function getSelectedRoom() {
    return currentAvailableRooms.find((r) => r.id === roomSelect?.value) || currentAvailableRooms[0] || null;
  }

  function updateDownpaymentSummary() {
    const selected = getSelectedRoom();
    const nights = computeStayNights(inInput?.value, outInput?.value);
    const grossSubtotal = selected ? Number(selected.rate || 0) * nights : 0;
    const isPwdSenior = Boolean(pwdSeniorCheckbox?.checked);

    const previewCalc = calculateBillBreakdown({
      grossSubtotal,
      taxRate,
      isPwdSenior,
      amountPaid: 0
    });

    const payNow = payOptionSelect?.value === "full" ? previewCalc.totalBill : previewCalc.downpayment20;
    const balance = Math.max(0, Math.round((previewCalc.totalBill - payNow) * 100) / 100);

    const nightsLabel = document.getElementById("dp-nights-label");
    const subEl = document.getElementById("dp-subtotal");
    const discountRow = document.getElementById("dp-discount-row");
    const discountEl = document.getElementById("dp-discount");
    const taxLabelEl = document.getElementById("dp-tax-label");
    const taxEl = document.getElementById("dp-tax");
    const totalEl = document.getElementById("dp-total");
    const reqEl = document.getElementById("dp-required");
    const balEl = document.getElementById("dp-balance");

    if (nightsLabel) nightsLabel.textContent = `Room Rate (${nights} night(s))`;
    if (subEl) subEl.textContent = fmtMoney(currency, grossSubtotal);
    if (discountRow) {
      discountRow.classList.toggle("hidden", !isPwdSenior);
      discountRow.classList.toggle("flex", isPwdSenior);
    }
    if (discountEl) discountEl.textContent = `-${fmtMoney(currency, previewCalc.pwdSeniorDiscount)}`;
    if (taxLabelEl) {
      taxLabelEl.textContent = isPwdSenior
        ? "VAT / Service Tax (Exempt - 0%)"
        : `VAT / Service Tax (${taxRate}%)`;
    }
    if (taxEl) taxEl.textContent = fmtMoney(currency, previewCalc.tax);
    if (totalEl) totalEl.textContent = fmtMoney(currency, previewCalc.totalBill);
    if (reqEl) reqEl.textContent = `-${fmtMoney(currency, previewCalc.downpayment20)}`;
    if (balEl) balEl.textContent = fmtMoney(currency, balance);
    if (submitBtn) {
      submitBtn.disabled = currentAvailableRooms.length === 0;
      submitBtn.textContent =
        payOptionSelect?.value === "full"
          ? `Pay Full ${fmtMoney(currency, previewCalc.totalBill)} & Confirm`
          : `Pay 20% Downpayment (${fmtMoney(currency, previewCalc.downpayment20)}) & Confirm`;
    }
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

    const previousRoomId = roomSelect?.value;
    currentAvailableRooms = [...rooms]
      .filter((r) => isRoomAvailableForDates(r, bookings, inInput?.value, outInput?.value))
      .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber));

    if (availCountEl) {
      availCountEl.textContent = `${currentAvailableRooms.length} rooms available`;
    }

    if (roomSelect) {
      if (currentAvailableRooms.length === 0) {
        roomSelect.innerHTML = `<option value="">No rooms available for selected dates</option>`;
      } else {
        roomSelect.innerHTML = currentAvailableRooms
          .map(
            (r) =>
              `<option value="${r.id}">Room ${r.roomNumber} — ${r.subTier || r.type} (${currency}${Number(r.rate).toLocaleString()} / night)</option>`
          )
          .join("");
        if (currentAvailableRooms.some((r) => r.id === previousRoomId)) {
          roomSelect.value = previousRoomId;
        }
      }
    }

    const activeRoom = getSelectedRoom();
    if (descPreview) descPreview.textContent = activeRoom?.description || "";
    if (rightPreview) rightPreview.innerHTML = buildRightPreviewCardHtml(activeRoom, currency);
    updateDownpaymentSummary();
  }

  if (roomSelect) {
    roomSelect.onchange = () => {
      const selected = getSelectedRoom();
      if (descPreview) descPreview.textContent = selected?.description || "";
      if (rightPreview) rightPreview.innerHTML = buildRightPreviewCardHtml(selected, currency);
      updateDownpaymentSummary();
    };
  }
  if (inInput) inInput.onchange = refreshAvailableRoomsForDates;
  if (outInput) outInput.onchange = refreshAvailableRoomsForDates;
  if (pwdSeniorCheckbox) pwdSeniorCheckbox.onchange = updateDownpaymentSummary;
  if (payOptionSelect) payOptionSelect.onchange = updateDownpaymentSummary;
  updateDownpaymentSummary();

  container.querySelectorAll("[data-view-receipt]").forEach((btn) => {
    btn.onclick = () => {
      const targetBooking = myBookings.find((b) => b.id === btn.dataset.viewReceipt);
      if (!targetBooking) return;
      const relatedPayment =
        payments.find((p) => p.receiptNo === targetBooking.downpaymentReceiptNo) ||
        payments.find((p) => p.bookingId === targetBooking.id);
      showBookingReceiptModal(helpers, {
        booking: targetBooking,
        payment: relatedPayment,
        folioItems,
        rooms,
        currency,
        taxRate,
        hotelName
      });
    };
  });

  document.getElementById("guest-book-form").onsubmit = async (e) => {
    e.preventDefault();
    const checkIn = document.getElementById("gb-in").value;
    const checkOut = document.getElementById("gb-out").value;
    const roomId = document.getElementById("gb-room").value;
    const room = currentAvailableRooms.find((r) => r.id === roomId) || rooms.find((r) => r.id === roomId);
    if (!room) return;

    if (!isRoomAvailableForDates(room, bookings, checkIn, checkOut)) {
      alert(`Sorry, Room ${room.roomNumber} is no longer available for ${checkIn} → ${checkOut}. Please pick another room or date.`);
      refreshAvailableRoomsForDates();
      return;
    }

    const nights = computeStayNights(checkIn, checkOut);
    const roomSubtotal = Math.round(Number(room.rate || 0) * nights * 100) / 100;
    const isPwdSenior = Boolean(document.getElementById("gb-pwd-senior")?.checked);

    const payOption = document.getElementById("gb-pay-option").value;
    const method = document.getElementById("gb-pay-method").value;
    const referenceNo = document.getElementById("gb-pay-ref").value.trim();
    const receiptNo = "OR-" + Math.floor(100000 + Math.random() * 900000);
    const nowIso = new Date().toISOString();
    const guestName = document.getElementById("gb-name").value.trim();

    const calc = calculateBillBreakdown({
      grossSubtotal: roomSubtotal,
      taxRate,
      isPwdSenior,
      amountPaid: 0
    });
    const amountPaidNow = payOption === "full" ? calc.totalBill : calc.downpayment20;

    const createdBooking = await createRecord("bookings", {
      roomId: room.id,
      roomNumber: room.roomNumber,
      roomType: room.subTier || room.type,
      guestName,
      guestUsername: user.username,
      guestPhone: document.getElementById("gb-phone").value.trim(),
      guestEmail: document.getElementById("gb-email").value.trim(),
      notes: document.getElementById("gb-notes").value.trim(),
      isPwdSenior,
      pwdSeniorDiscount: calc.pwdSeniorDiscount,
      checkIn,
      checkOut,
      nights,
      roomSubtotal,
      totalAmount: calc.totalBill,
      downpaymentRequired: calc.downpayment20,
      downpaymentPaid: amountPaidNow,
      downpaymentReceiptNo: receiptNo,
      downpaymentMethod: method,
      downpaymentRef: referenceNo,
      downpaymentPaidAt: nowIso,
      status: "reserved"
    });

    // Immediately add to local bookings list and refresh dropdown so the paid room is gone right away for those dates
    if (createdBooking && !bookings.some((b) => b.id === createdBooking.id)) {
      bookings.push(createdBooking);
    }
    refreshAvailableRoomsForDates();

    const paidCalc = calculateBillBreakdown({
      grossSubtotal: roomSubtotal,
      taxRate,
      isPwdSenior,
      amountPaid: amountPaidNow
    });

    const createdPayment = await createRecord("payments", {
      receiptNo,
      bookingId: createdBooking.id,
      roomNumber: room.roomNumber,
      guestName,
      isPwdSenior,
      pwdSeniorDiscount: calc.pwdSeniorDiscount,
      paymentType: payOption === "full" ? "Full Booking Payment" : "20% Downpayment",
      subtotal: paidCalc.discountedSubtotal,
      tax: paidCalc.tax,
      totalPaid: amountPaidNow,
      method,
      referenceNo,
      processedBy: guestName,
      processedUsername: user.username,
      processedRole: "Hotel Guest",
      paidAt: nowIso
    });

    await createRecord("audit_logs", {
      action: payOption === "full" ? "Paid Full Reservation" : "Paid 20% Downpayment",
      target: `Room ${room.roomNumber} (${guestName})`,
      details: `${receiptNo} • ${fmtMoney(currency, amountPaidNow)} via ${method} (Ref: ${referenceNo})${isPwdSenior ? " • PWD/Senior Discount Applied" : ""}`,
      actorName: guestName,
      actorUsername: user.username,
      actorRole: "Hotel Guest",
      createdAt: nowIso
    });

    if (checkIn <= today && room.status === "available") {
      await updateRecord("rooms", room.id, { status: "reserved" });
    }

    showBookingReceiptModal(helpers, {
      booking: createdBooking,
      payment: createdPayment,
      folioItems: [],
      rooms,
      currency,
      taxRate,
      hotelName
    });
  };
}
