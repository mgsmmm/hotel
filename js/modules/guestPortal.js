import { createRecord, updateRecord } from "../services/db.js";

const DUMMY_PAYMENT_ACCOUNTS = {
  "GCash / E-Wallet": {
    providerLabel: "GCash",
    accountName: "GCash Surname",
    accountNumber: "0912-345-6789"
  },
  "Bank Transfer": {
    providerLabel: "Bank Transfer",
    accountName: "Bank Surname",
    accountNumber: "0091-2345-6789"
  }
};

// Anti-spam cooldown between rapid submissions (10 seconds)
const BOOKING_COOLDOWN_MS = 10000;

function escapeAttr(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getLocalDateStr(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function getTierSlug(tierName) {
  return String(tierName || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

function getRoomTierName(room) {
  return String(room?.subTier || room?.type || "Standard").trim() || "Standard";
}

function getTierPreviewRecordByName(tierName, state = {}) {
  const { roomPreviews = [], auditLogs = [], settings = [] } = state;
  const cleanTier = String(tierName || "").trim();
  if (!cleanTier) return null;

  const target = cleanTier.toLowerCase();
  const targetSlug = getTierSlug(cleanTier);

  const settingsMap = settings[0]?.tierDescriptions;
  let settingsSuggestion = "";
  if (settingsMap && typeof settingsMap === "object") {
    settingsSuggestion = String(
      settingsMap[cleanTier] ?? settingsMap[target] ?? settingsMap[targetSlug] ?? ""
    ).trim();
  }

  const latestAudit = [...(Array.isArray(auditLogs) ? auditLogs : [])]
    .filter(
      (a) =>
        a.action === "Updated Tier Preview" &&
        a.previewData &&
        String(a.previewData.tier || a.target || "")
          .trim()
          .toLowerCase()
          .startsWith(target)
    )
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))[0];

  const previewRec =
    (Array.isArray(roomPreviews) ? roomPreviews : []).find(
      (p) =>
        (targetSlug && String(p.id || "").toLowerCase() === targetSlug) ||
        (target && String(p.tier || p.subTier || p.type || "").trim().toLowerCase() === target)
    ) || null;

  const merged = {
    ...(previewRec || {}),
    ...(latestAudit?.previewData || {})
  };

  const tierSuggestion = String(
    merged.tierSuggestion ??
      merged.suggestion ??
      merged.shortDescription ??
      settingsSuggestion ??
      ""
  ).trim();

  return {
    ...merged,
    tierSuggestion
  };
}

function getTierSuggestionText(tierName, state = {}) {
  if (!String(tierName || "").trim()) return "";
  const rec = getTierPreviewRecordByName(tierName, state);
  return String(rec?.tierSuggestion || "").trim();
}

function getTierPreviewRecord(room, state = {}) {
  if (!room) return null;
  return getTierPreviewRecordByName(getRoomTierName(room), state);
}

function getRoomPreview(room, state = {}) {
  if (!room) {
    return {
      image: "",
      badge: "",
      specs: "",
      description: "",
      amenities: []
    };
  }

  const tierRec = getTierPreviewRecord(room, state) || {};
  const rawAmenities = tierRec.amenities ?? room.customAmenities ?? [];
  const amenities = Array.isArray(rawAmenities)
    ? rawAmenities.map((s) => String(s).trim()).filter(Boolean)
    : typeof rawAmenities === "string" && rawAmenities.trim()
    ? rawAmenities.split(",").map((s) => s.trim()).filter(Boolean)
    : [];

  return {
    image: String(
      tierRec.imageUrl || tierRec.image || tierRec.photoUrl || room.imageUrl || room.image || ""
    ).trim(),
    badge: String(tierRec.badge ?? room.customBadge ?? "").trim(),
    specs: String(tierRec.specs ?? room.customSpecs ?? "").trim(),
    description: String(tierRec.description ?? room.customDescription ?? room.description ?? "").trim(),
    amenities
  };
}

function buildRightPreviewCardHtml(room, selectedTier, tierRoomCount, currency, state = {}) {
  if (!room) {
    const tierNote = selectedTier
      ? tierRoomCount > 0
        ? `Pick a room from the ${selectedTier} tier dropdown (${tierRoomCount} available) to preview its full details.`
        : `No available rooms in the ${selectedTier} tier for your selected dates.`
      : "Pick a room tier on the left first, then choose an available room to see its full preview.";

    return `
      <div class="bg-panel border border-slate-800 rounded-2xl p-5 shadow-xl">
        <p class="text-[11px] font-semibold uppercase tracking-wider text-sky-400">Room Category Preview</p>
        <h3 class="text-base font-bold text-white mt-0.5">${selectedTier ? `${escapeHtml(selectedTier)} Tier` : "Select a Tier First"}</h3>
        <p class="text-xs text-slate-400 mt-1">${escapeHtml(tierNote)}</p>
      </div>
    `;
  }

  const preview = getRoomPreview(room, state);
  const title = getRoomTierName(room);

  return `
    <div class="bg-panel border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
      <div class="grid grid-cols-1 ${preview.image ? "md:grid-cols-12" : "grid-cols-1"}">
        ${
          preview.image
            ? `<div class="md:col-span-5 relative min-h-[190px] bg-slate-900">
                <img
                  src="${escapeAttr(preview.image)}"
                  alt="${escapeAttr(title || `Room ${room.roomNumber}`)} preview"
                  onerror="this.style.display='none'; this.nextElementSibling.classList.remove('hidden');"
                  class="h-full w-full object-cover"
                />
                <div class="hidden h-full w-full bg-gradient-to-br from-sky-900/60 via-slate-900 to-indigo-950 flex items-center justify-center p-4 text-center">
                  <div>
                    <p class="text-sm font-bold text-white">${escapeHtml(title || `Room ${room.roomNumber}`)}</p>
                    ${preview.specs ? `<p class="text-[11px] text-sky-300 mt-0.5">${escapeHtml(preview.specs)}</p>` : ""}
                  </div>
                </div>

                ${
                  preview.badge
                    ? `<span class="absolute top-3 left-3 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-950/80 text-sky-300 border border-sky-400/30 backdrop-blur-sm">
                        ${escapeHtml(preview.badge)}
                      </span>`
                    : ""
                }
              </div>`
            : ""
        }

        <div class="${preview.image ? "md:col-span-7" : "col-span-1"} p-5 flex flex-col justify-between gap-3">
          <div>
            <div class="flex items-start justify-between gap-2">
              <div>
                <p class="text-[11px] font-semibold uppercase tracking-wider text-sky-400">Selected Room Preview</p>
                <h3 class="text-base font-bold text-white mt-0.5">Room ${escapeHtml(room.roomNumber)}${title ? ` — ${escapeHtml(title)}` : ""}</h3>
              </div>
              <span class="px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-500/30 text-xs font-bold text-sky-300 shrink-0">
                ${currency}${Number(room.rate || 0).toLocaleString()} / night
              </span>
            </div>

            ${preview.specs ? `<p class="text-xs text-slate-400 mt-1">${escapeHtml(preview.specs)}</p>` : ""}
            ${preview.description ? `<p class="text-xs text-slate-300 mt-2 leading-relaxed">${escapeHtml(preview.description)}</p>` : ""}
          </div>

          ${
            preview.amenities.length > 0
              ? `<div class="flex flex-wrap gap-1.5 pt-1">
                  ${preview.amenities
                    .map(
                      (item) =>
                        `<span class="px-2.5 py-0.5 rounded-md bg-obsidian border border-slate-800 text-[10px] font-medium text-slate-300">${escapeHtml(item)}</span>`
                    )
                    .join("")}
                </div>`
              : ""
          }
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

export function computeStayNights(checkIn, checkOut) {
  const startMs = parseDateMs(checkIn);
  const endMs = parseDateMs(checkOut);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return 1;
  return Math.max(1, Math.round((endMs - startMs) / 86400000));
}

export function isRoomAvailableForDates(room, bookings, checkIn, checkOut) {
  if (!room || room.status === "maintenance" || room.status === "out_of_service") {
    return false;
  }

  const reqStart = parseDateMs(checkIn);
  const reqEnd = parseDateMs(checkOut);

  return !(Array.isArray(bookings) ? bookings : []).some((b) => {
    const status = String(b.status || "").toLowerCase();
    if (status === "checked_out" || status === "cancelled" || status === "canceled") {
      return false;
    }

    const matchesRoom =
      (room.id && b.roomId === room.id) ||
      (room.roomNumber && String(b.roomNumber).trim() === String(room.roomNumber).trim());
    if (!matchesRoom) return false;

    const today = getLocalDateStr(0);
    if (status === "checked_in" && b.checkOut < today && checkIn <= today) return true;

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
  const rate = Number(taxRate || 0) / 100;
  const net = cleanGross / (1 + rate); // listed prices already include VAT
  const totalBill = Math.round((isPwdSenior ? net * 0.8 : cleanGross) * 100) / 100;
  const pwdSeniorDiscount = Math.round((cleanGross - totalBill) * 100) / 100;
  const effectiveTaxRate = isPwdSenior ? 0 : Number(taxRate || 0);
  const tax = isPwdSenior ? 0 : Math.round((cleanGross - net) * 100) / 100;
  const discountedSubtotal = Math.round((totalBill - tax) * 100) / 100;
  const paidNow = Math.round(Number(amountPaid || 0) * 100) / 100;
  const balanceDue = Math.max(0, Math.round((totalBill - paidNow) * 100) / 100);

  return {
    grossSubtotal: cleanGross,
    pwdSeniorDiscount,
    discountedSubtotal,
    effectiveTaxRate,
    tax,
    totalBill,
    paidNow,
    balanceDue
  };
}

function groupRoomsByTier(availableRooms = []) {
  const map = new Map();
  availableRooms.forEach((r) => {
    const tier = getRoomTierName(r);
    if (!map.has(tier)) map.set(tier, []);
    map.get(tier).push(r);
  });
  return Array.from(map.entries()).map(([tier, list]) => {
    const minRate = Math.min(...list.map((x) => Number(x.rate || 0)));
    return { tier, rooms: list, minRate };
  });
}

function buildTierDropdownItemsHtml(tiers, selectedTier, currency, state) {
  if (!tiers || tiers.length === 0) {
    return `<div class="px-3.5 py-2.5 text-xs text-slate-400">No room tiers available for selected dates</div>`;
  }

  return tiers
    .map((t) => {
      const isSelected = t.tier === selectedTier;
      const tierDesc = getTierSuggestionText(t.tier, state);
      return `
        <button
          type="button"
          data-tier-value="${escapeAttr(t.tier)}"
          class="group w-full text-left px-3.5 py-2.5 transition flex flex-col gap-0.5 cursor-pointer border-b last:border-b-0 border-slate-800/70 ${
            isSelected
              ? "bg-sky-500/20 text-black font-semibold"
              : "text-black hover:bg-sky-500/15"
          }"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="text-sm font-medium text-black">${escapeHtml(t.tier)}</span>
            <span class="text-[11px] font-mono text-slate-500 group-hover:text-sky-700 shrink-0">
              ${t.rooms.length} avail • from ${currency}${Number(t.minRate).toLocaleString()}/night
            </span>
          </div>
          ${
            tierDesc
              ? `<span class="hidden group-hover:block text-[11px] text-sky-700 leading-snug pt-0.5">
                  ${escapeHtml(tierDesc)}
                </span>`
              : ""
          }
        </button>
      `;
    })
    .join("");
}

function buildRoomDropdownItemsHtml(tierRooms, selectedRoomId, selectedTier, currency) {
  if (!selectedTier) {
    return `<div class="px-3.5 py-2.5 text-xs text-slate-400">Select a tier first to view available rooms</div>`;
  }
  if (!tierRooms || tierRooms.length === 0) {
    return `<div class="px-3.5 py-2.5 text-xs text-slate-400">No rooms available in ${escapeHtml(selectedTier)} tier</div>`;
  }

  return tierRooms
    .map((r) => {
      const isSelected = r.id === selectedRoomId;
      return `
        <button
          type="button"
          data-room-value="${escapeAttr(r.id)}"
          class="w-full text-left px-3.5 py-2 transition flex items-center justify-between gap-2 cursor-pointer border-b last:border-b-0 border-slate-800/70 ${
            isSelected
              ? "bg-sky-500/20 text-black font-semibold"
              : "text-black hover:bg-sky-500/15"
          }"
        >
          <span class="text-sm font-medium text-black">Room ${escapeHtml(r.roomNumber)}</span>
          <span class="text-xs font-mono text-slate-500 shrink-0">${currency}${Number(r.rate || 0).toLocaleString()} / night</span>
        </button>
      `;
    })
    .join("");
}

function addRebookPanel(container, state) {
  const { user, rooms = [], bookings = [], auditLogs = [] } = state;
  const cancelled = [...bookings.filter((b) => b.status === "cancelled").map((b) => ({ ...b, createdAt: b.cancelledAt })), ...auditLogs.filter((l) => l.action === "Cancelled Reservation")];
  const last = cancelled.filter((l) => l.guestUsername === user.username).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
  if (!last) return;
  const future = last.checkIn >= getLocalDateStr(0);
  const from = future ? last.checkIn : getLocalDateStr(0);
  const to = future ? last.checkOut : getLocalDateStr(1);
  const free = rooms.filter((r) => isRoomAvailableForDates(r, bookings, from, to));
  const old = rooms.find((r) => r.id === last.roomId);
  const same = free.find((r) => r.id === last.roomId);
  const picks = same ? [same] : free.sort((a, b) => Math.abs(a.rate - (old?.rate || 0)) - Math.abs(b.rate - (old?.rate || 0))).slice(0, 3);
  const note = same ? `Room ${last.roomNumber} is free for ${from} to ${to}.` : picks.length ? `Room ${last.roomNumber} is taken for ${from} to ${to}. Similar rooms:` : `No rooms are free for ${from} to ${to}.`;
  container.insertAdjacentHTML("afterbegin", `<div class="mb-4 p-4 rounded-xl border border-slate-700 text-sm"><b>Rebook your cancelled stay</b><p class="my-1">${note}</p>${picks.map((r) => `<button type="button" data-rebook="${r.id}" class="mr-2 px-3 py-1 rounded-lg bg-sky-600 text-white text-xs">Room ${r.roomNumber} · ₱${Number(r.rate).toLocaleString()}/night</button>`).join("")}</div>`);
  container.querySelectorAll("[data-rebook]").forEach((btn) => (btn.onclick = () => {
    for (const [id, v] of [["gb-in", from], ["gb-out", to]]) {
      const el = document.getElementById(id);
      el.value = v;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
    for (const tier of container.querySelectorAll("[data-tier-value]")) {
      tier.click();
      const option = container.querySelector(`[data-room-value="${btn.dataset.rebook}"]`);
      if (option) { option.click(); break; }
    }
    document.getElementById("gb-submit-btn").scrollIntoView({ block: "center" });
  }));
}

export function renderGuestPortal(container, state, helpers) {
  renderGuestPortalBase(container, state, helpers);
  addRebookPanel(container, state);
}

function renderGuestPortalBase(container, state, helpers) {
  const { user, rooms, bookings, folioItems, settings } = state;
  const currency = settings[0]?.currency || "₱";
  const taxRate = Number(settings[0]?.taxRate ?? 12);

  const today = getLocalDateStr(0);
  const tomorrow = getLocalDateStr(1);

  const initialAvailableRooms = [...rooms]
    .filter((r) => isRoomAvailableForDates(r, bookings, today, tomorrow))
    .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber));

  const initialTiers = groupRoomsByTier(initialAvailableRooms);

  const myBookings = bookings.filter(
    (b) =>
      String(b.status || "").toLowerCase() !== "checked_out" &&
      (b.guestUsername === user.username ||
        (!b.guestUsername &&
          String(b.guestName || "").trim().toLowerCase() ===
            String(user.name || "").trim().toLowerCase()))
  );

  container.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div class="lg:col-span-5 bg-panel border border-slate-800 rounded-2xl p-6 h-fit shadow-xl">
        <div class="flex items-center justify-between mb-3">
          <span class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30">
            30% Online Deposit
          </span>
          <span id="gb-avail-count" class="text-xs text-slate-400">${initialAvailableRooms.length} rooms available</span>
        </div>

        <h3 class="text-lg font-bold text-white">Reserve a Room</h3>
        <p class="text-xs text-slate-400 mt-0.5 mb-5">Pay a 30% deposit online to lock your reservation. PWD/Senior discount can still be applied at check-in.</p>

        <form id="guest-book-form" class="space-y-4">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-sky-400 mb-1">1. Check-In Date</label>
              <input id="gb-in" type="date" value="${today}" min="${today}" required
                class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-400" />
            </div>
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-sky-400 mb-1">Check-Out Date</label>
              <input id="gb-out" type="date" value="${tomorrow}" min="${tomorrow}" required
                class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-400" />
            </div>
          </div>

          <div class="relative" id="gb-tier-wrapper">
            <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">2. Select Tier</label>
            <input type="hidden" id="gb-tier" value="" />
            <button
              type="button"
              id="gb-tier-trigger"
              ${initialTiers.length === 0 ? "disabled" : ""}
              class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 disabled:opacity-50 text-sm text-left text-white focus:outline-none focus:border-sky-400 flex items-center justify-between gap-2 cursor-pointer"
            >
              <span id="gb-tier-label" class="truncate text-slate-400">
                ${initialTiers.length === 0 ? "No room tiers available for selected dates" : "-- Choose a room tier first --"}
              </span>
              <span class="text-[10px] text-slate-400 shrink-0">▼</span>
            </button>

            <div
              id="gb-tier-menu"
              class="hidden absolute left-0 right-0 mt-1.5 max-h-64 overflow-y-auto rounded-xl bg-panel border border-slate-700 shadow-2xl z-30"
            >
              ${buildTierDropdownItemsHtml(initialTiers, "", currency, state)}
            </div>
          </div>

          <div class="relative" id="gb-room-wrapper">
            <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">3. Select Room</label>
            <input type="hidden" id="gb-room" value="" />
            <button
              type="button"
              id="gb-room-trigger"
              disabled
              class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm text-left text-white focus:outline-none focus:border-sky-400 flex items-center justify-between gap-2 cursor-pointer"
            >
              <span id="gb-room-label" class="truncate text-slate-400">
                Select a tier first to view available rooms
              </span>
              <span class="text-[10px] text-slate-400 shrink-0">▼</span>
            </button>

            <div
              id="gb-room-menu"
              class="hidden absolute left-0 right-0 mt-1.5 max-h-60 overflow-y-auto rounded-xl bg-panel border border-slate-700 shadow-2xl z-30"
            >
              <div class="px-3.5 py-2.5 text-xs text-slate-400">Select a tier first to view available rooms</div>
            </div>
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

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Online Deposit Method</label>
              <select id="gb-pay-method" required
                class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-400">
                <option value="GCash / E-Wallet">GCash / E-Wallet</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Reference No. (Optional)</label>
              <input id="gb-ref" type="text" placeholder="e.g. GCASH-984312"
                class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-400" />
            </div>
          </div>

          <div class="p-3 rounded-xl bg-obsidian border border-slate-800 space-y-1.5 text-xs">
            <div class="flex justify-between text-slate-400">
              <span id="dp-nights-label">Room Rate (1 night)</span>
              <span id="dp-subtotal" class="font-mono text-slate-200">${currency}0.00</span>
            </div>
            <div class="flex justify-between text-slate-400">
              <span>VAT included (${taxRate}%)</span>
              <span id="dp-tax" class="font-mono text-slate-200">${currency}0.00</span>
            </div>
            <div class="flex justify-between text-slate-300 pt-1 border-t border-slate-800">
              <span>Estimated Stay Total</span>
              <span id="dp-total" class="font-mono text-white font-semibold">${currency}0.00</span>
            </div>
            <div class="flex justify-between text-sm font-bold text-emerald-400 pt-1">
              <span>Deposit Due Now (30% Online)</span>
              <span id="dp-deposit" class="font-mono">${currency}0.00</span>
            </div>
            <div class="flex justify-between text-[11px] text-amber-300">
              <span>Estimated Remaining Balance</span>
              <span id="dp-balance" class="font-mono">${currency}0.00</span>
            </div>
            <p class="text-[11px] text-slate-400 pt-1">
              Front desk verifies valid IDs for PWD / Senior Citizen discounts (20% off + 0% VAT) upon check-in.
            </p>
          </div>

          <div>
            <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Special Requests (Optional)</label>
            <button type="button" onclick="window.openTermsModal()" class="underline text-xs text-slate-300 mb-2">Terms &amp; Refund Policy (free cancellation up to 48h before check-in)</button>
            <input id="gb-qty" type="number" min="1" max="10" value="1" aria-label="Number of rooms" title="Number of rooms (same rate; price shown is per room)" class="w-full mb-2 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white" />
            <input id="gb-notes" type="text" placeholder="Extra pillows, late arrival, etc."
              class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-sm text-white focus:outline-none focus:border-sky-400" />
          </div>

          <button type="submit" id="gb-submit-btn" disabled
            class="w-full py-2.5 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-semibold text-sm shadow-lg shadow-sky-500/20 transition cursor-pointer">
            Proceed to 30% Online Deposit
          </button>
        </form>
      </div>

      <div class="lg:col-span-7 space-y-5">
        <div id="right-room-preview">
          ${buildRightPreviewCardHtml(null, "", 0, currency, state)}
        </div>

        <div class="bg-panel border border-slate-800 rounded-2xl p-6 shadow-xl">
          <h3 class="text-lg font-bold text-white">My Reservations & Stay Charges</h3>
          <p class="text-xs text-slate-400 mt-0.5 mb-5">Track your booking status, 30% deposit, and remaining stay balance</p>

          ${
            myBookings.length === 0
              ? `<div class="py-10 px-4 rounded-xl bg-obsidian/60 border border-dashed border-slate-800 text-center">
                  <p class="text-sm font-medium text-slate-300">No active reservations yet</p>
                  <p class="text-xs text-slate-500 mt-1">Select your dates, tier, and room on the left to reserve your stay with a 30% online deposit.</p>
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
                    const isCancelled = ["cancelled", "canceled"].includes(String(b.status || "").toLowerCase());
                    const paidAmount = Math.round(Number(b.amountPaid ?? b.depositPaid ?? b.downpaymentPaid ?? 0) * 100) / 100;

                    const {
                      pwdSeniorDiscount,
                      totalBill: total,
                      balanceDue
                    } = calculateBillBreakdown({
                      grossSubtotal: grossSub,
                      taxRate,
                      isPwdSenior,
                      amountPaid: paidAmount
                    });

                    return `
                      <div class="p-5 rounded-xl bg-obsidian/80 border border-slate-800 mb-4">
                        <div class="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-800">
                          <div>
                            <div class="flex items-center gap-2 flex-wrap">
                              <span class="text-base font-bold text-white">Room ${b.roomNumber}</span>
                              <span class="text-[11px] font-medium px-2.5 py-0.5 rounded-full ${
                                isCancelled
                                  ? "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                                  : "bg-sky-500/15 text-sky-300 border border-sky-500/30"
                              } capitalize">
                                ${b.status.replace("_", " ")}
                              </span>
                              <span class="text-[11px] font-medium px-2.5 py-0.5 rounded-full ${
                                isCancelled
                                  ? Number(b.refundAmount || 0) > 0
                                    ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                                    : "bg-slate-500/15 text-slate-300 border border-slate-500/30"
                                  : balanceDue <= 0
                                  ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                                  : paidAmount > 0
                                  ? "bg-sky-500/15 text-sky-300 border border-sky-500/30"
                                  : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                              }">
                                ${isCancelled ? (Number(b.refundAmount || 0) > 0 ? (b.refundStatus === "paid" ? "Refunded" : "Refund Due") : paidAmount > 0 ? "Deposit Forfeited" : "Cancelled") : balanceDue <= 0 ? "Paid" : paidAmount > 0 ? "30% Deposit Paid" : "Payment Upon Check-In"}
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
                            <p class="text-[11px] text-slate-400">Total Bill: <strong class="text-white font-mono">${fmtMoney(currency, total)}</strong></p>
                            <p class="text-[11px] text-emerald-400">Deposit Paid: <strong class="font-mono">-${fmtMoney(currency, paidAmount)}</strong></p>
                            ${
                              isCancelled
                                ? `<p class="text-sm font-bold ${Number(b.refundAmount || 0) > 0 ? "text-amber-300" : "text-slate-400"} pt-1">${Number(b.refundAmount || 0) > 0 ? (b.refundStatus === "paid" ? "Refunded" : "Refund Due") : paidAmount > 0 ? "Deposit Forfeited" : "No Refund"}: ${fmtMoney(currency, Number(b.refundAmount || 0))}</p>`
                                : `<p class="text-sm font-bold text-amber-300 pt-1">Balance Due: ${fmtMoney(currency, balanceDue)}</p>`
                            }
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

                        <div class="mt-3 pt-2.5 border-t border-slate-800/80">
                          <p class="text-[11px] text-slate-400">
                            ${
                              b.status === "reserved"
                                ? "Note: Need to adjust your check-in/check-out dates or room? Contact the front desk before check-in."
                                : "Note: For stay extensions or date adjustments, please contact the front desk."
                            }
                          </p>
                          ${
                            String(b.status || "").toLowerCase() === "reserved"
                              ? `<div class="pt-2">
                                  <button type="button" data-guest-cancel-b="${b.id}" class="px-3.5 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-semibold cursor-pointer">Cancel Reservation</button>
                                </div>`
                              : isCancelled
                              ? `<p class="text-[11px] text-rose-300 mt-2">Cancelled on ${b.cancelledAt ? new Date(b.cancelledAt).toLocaleString() : "recorded date"}.</p>`
                              : ""
                          }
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

  const tierWrapper = document.getElementById("gb-tier-wrapper");
  const tierInput = document.getElementById("gb-tier");
  const tierTrigger = document.getElementById("gb-tier-trigger");
  const tierLabel = document.getElementById("gb-tier-label");
  const tierMenu = document.getElementById("gb-tier-menu");

  const roomWrapper = document.getElementById("gb-room-wrapper");
  const roomInput = document.getElementById("gb-room");
  const roomTrigger = document.getElementById("gb-room-trigger");
  const roomLabel = document.getElementById("gb-room-label");
  const roomMenu = document.getElementById("gb-room-menu");

  const rightPreview = document.getElementById("right-room-preview");
  const availCountEl = document.getElementById("gb-avail-count");
  const inInput = document.getElementById("gb-in");
  const outInput = document.getElementById("gb-out");
  const submitBtn = document.getElementById("gb-submit-btn");

  let currentAvailableRooms = [...initialAvailableRooms];
  let currentTiers = [...initialTiers];
  let currentTierRooms = [];
  let isSubmittingForm = false;

  function getSelectedRoom() {
    if (!tierInput?.value || roomTrigger?.disabled || !roomInput?.value) return null;
    return currentTierRooms.find((r) => r.id === roomInput.value) || null;
  }

  function closeTierMenu() {
    if (tierMenu) tierMenu.classList.add("hidden");
  }

  function closeRoomMenu() {
    if (roomMenu) roomMenu.classList.add("hidden");
  }

  function bindTierMenuButtons() {
    if (!tierMenu) return;
    tierMenu.querySelectorAll("[data-tier-value]").forEach((btn) => {
      btn.onclick = () => {
        const chosenTier = btn.dataset.tierValue || "";
        if (tierInput) tierInput.value = chosenTier;
        closeTierMenu();
        rebuildRoomOptionsForTier("");
      };
    });
  }

  function bindRoomMenuButtons() {
    if (!roomMenu) return;
    roomMenu.querySelectorAll("[data-room-value]").forEach((btn) => {
      btn.onclick = () => {
        const chosenRoomId = btn.dataset.roomValue || "";
        if (roomInput) roomInput.value = chosenRoomId;
        closeRoomMenu();
        syncRoomTriggerDisplay();
        const selected = getSelectedRoom();
        if (rightPreview) {
          rightPreview.innerHTML = buildRightPreviewCardHtml(
            selected,
            tierInput?.value || "",
            currentTierRooms.length,
            currency,
            state
          );
        }
        updateSummary();
      };
    });
  }

  function syncTierTriggerDisplay() {
    const selectedTier = String(tierInput?.value || "").trim();
    if (tierTrigger) {
      tierTrigger.disabled = currentTiers.length === 0;
    }
    if (tierLabel) {
      if (currentTiers.length === 0) {
        tierLabel.textContent = "No room tiers available for selected dates";
        tierLabel.className = "truncate text-slate-400";
      } else if (!selectedTier) {
        tierLabel.textContent = "-- Choose a room tier first --";
        tierLabel.className = "truncate text-slate-400";
      } else {
        const match = currentTiers.find((t) => t.tier === selectedTier);
        tierLabel.textContent = match
          ? `${match.tier} (${match.rooms.length} avail • from ${currency}${Number(match.minRate).toLocaleString()}/night)`
          : selectedTier;
        tierLabel.className = "truncate text-white";
      }
    }
    if (tierMenu) {
      tierMenu.innerHTML = buildTierDropdownItemsHtml(currentTiers, selectedTier, currency, state);
      bindTierMenuButtons();
    }
  }

  function syncRoomTriggerDisplay() {
    const selectedTier = String(tierInput?.value || "").trim();
    const selectedRoomId = String(roomInput?.value || "").trim();
    const isEnabled = Boolean(selectedTier) && currentTierRooms.length > 0;

    if (roomTrigger) {
      roomTrigger.disabled = !isEnabled;
    }

    if (roomLabel) {
      if (!selectedTier) {
        roomLabel.textContent = "Select a tier first to view available rooms";
        roomLabel.className = "truncate text-slate-400";
      } else if (currentTierRooms.length === 0) {
        roomLabel.textContent = `No rooms available in ${selectedTier} tier`;
        roomLabel.className = "truncate text-slate-400";
      } else if (!selectedRoomId) {
        roomLabel.textContent = "-- Choose an available room --";
        roomLabel.className = "truncate text-slate-400";
      } else {
        const match = currentTierRooms.find((r) => r.id === selectedRoomId);
        roomLabel.textContent = match
          ? `Room ${match.roomNumber} (${currency}${Number(match.rate || 0).toLocaleString()} / night)`
          : "-- Choose an available room --";
        roomLabel.className = match ? "truncate text-white" : "truncate text-slate-400";
      }
    }

    if (roomMenu) {
      roomMenu.innerHTML = buildRoomDropdownItemsHtml(
        currentTierRooms,
        selectedRoomId,
        selectedTier,
        currency
      );
      bindRoomMenuButtons();
    }
  }

  function updateSummary() {
    const selected = getSelectedRoom();
    const nights = computeStayNights(inInput?.value, outInput?.value);
    const grossSubtotal = selected ? Number(selected.rate || 0) * nights : 0;

    const calc = calculateBillBreakdown({
      grossSubtotal,
      taxRate,
      isPwdSenior: false,
      amountPaid: 0
    });

    const depositAmount = Math.round(calc.totalBill * 0.3 * 100) / 100;
    const estBalance = Math.max(0, Math.round((calc.totalBill - depositAmount) * 100) / 100);

    const nightsLabel = document.getElementById("dp-nights-label");
    const subEl = document.getElementById("dp-subtotal");
    const taxEl = document.getElementById("dp-tax");
    const totalEl = document.getElementById("dp-total");
    const depositEl = document.getElementById("dp-deposit");
    const balanceEl = document.getElementById("dp-balance");

    if (nightsLabel) nightsLabel.textContent = `Room Rate (${nights} night(s))`;
    if (subEl) subEl.textContent = fmtMoney(currency, grossSubtotal);
    if (taxEl) taxEl.textContent = fmtMoney(currency, calc.tax);
    if (totalEl) totalEl.textContent = fmtMoney(currency, calc.totalBill);
    if (depositEl) depositEl.textContent = fmtMoney(currency, depositAmount);
    if (balanceEl) balanceEl.textContent = fmtMoney(currency, estBalance);
    if (submitBtn) submitBtn.disabled = isSubmittingForm || !selected;
  }

  function rebuildRoomOptionsForTier(preferredRoomId = "") {
    const selectedTier = String(tierInput?.value || "").trim();
    closeRoomMenu();
    syncTierTriggerDisplay();

    if (!selectedTier) {
      currentTierRooms = [];
      if (roomInput) roomInput.value = "";
      syncRoomTriggerDisplay();
      if (rightPreview) {
        rightPreview.innerHTML = buildRightPreviewCardHtml(null, "", 0, currency, state);
      }
      updateSummary();
      return;
    }

    currentTierRooms = currentAvailableRooms.filter((r) => getRoomTierName(r) === selectedTier);

    if (roomInput) {
      if (preferredRoomId && currentTierRooms.some((r) => r.id === preferredRoomId)) {
        roomInput.value = preferredRoomId;
      } else {
        roomInput.value = "";
      }
    }

    syncRoomTriggerDisplay();

    const activeRoom = getSelectedRoom();
    if (rightPreview) {
      rightPreview.innerHTML = buildRightPreviewCardHtml(
        activeRoom,
        selectedTier,
        currentTierRooms.length,
        currency,
        state
      );
    }
    updateSummary();
  }

  function refreshAvailableRoomsForDates() {
    const minToday = getLocalDateStr(0);
    if (inInput?.value && inInput.value < minToday) {
      inInput.value = minToday;
    }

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

    const previousTier = tierInput?.value || "";
    const previousRoomId = roomInput?.value || "";

    currentAvailableRooms = [...rooms]
      .filter((r) => isRoomAvailableForDates(r, bookings, inInput?.value, outInput?.value))
      .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber));

    if (availCountEl) {
      availCountEl.textContent = `${currentAvailableRooms.length} rooms available`;
    }

    currentTiers = groupRoomsByTier(currentAvailableRooms);

    if (tierInput) {
      if (previousTier && currentTiers.some((t) => t.tier === previousTier)) {
        tierInput.value = previousTier;
      } else {
        tierInput.value = "";
      }
    }

    rebuildRoomOptionsForTier(previousRoomId);
  }

  bindTierMenuButtons();

  if (tierTrigger) {
    tierTrigger.onclick = () => {
      if (tierTrigger.disabled || !tierMenu) return;
      closeRoomMenu();
      tierMenu.classList.toggle("hidden");
    };
  }

  if (roomTrigger) {
    roomTrigger.onclick = () => {
      if (roomTrigger.disabled || !roomMenu) return;
      closeTierMenu();
      roomMenu.classList.toggle("hidden");
    };
  }

  document.addEventListener("click", (e) => {
    if (tierWrapper && !tierWrapper.contains(e.target)) {
      closeTierMenu();
    }
    if (roomWrapper && !roomWrapper.contains(e.target)) {
      closeRoomMenu();
    }
  });

  if (inInput) inInput.onchange = refreshAvailableRoomsForDates;
  if (outInput) outInput.onchange = refreshAvailableRoomsForDates;
  updateSummary();

  document.getElementById("guest-book-form").onsubmit = async (e) => {
    e.preventDefault();
    if (isSubmittingForm) return;
    isSubmittingForm = true;
    if (submitBtn) submitBtn.disabled = true;

    try {
      const checkIn = document.getElementById("gb-in").value;
      const checkOut = document.getElementById("gb-out").value;
      const selectedTier = document.getElementById("gb-tier")?.value || "";
      const roomId = document.getElementById("gb-room")?.value || "";

      if (!selectedTier) {
        alert("Please select a room tier first.");
        isSubmittingForm = false;
        updateSummary();
        return;
      }

      const room = currentTierRooms.find((r) => r.id === roomId) || rooms.find((r) => r.id === roomId);
      if (!room) {
        alert("Please select an available room from your chosen tier.");
        isSubmittingForm = false;
        updateSummary();
        return;
      }

      const currentToday = getLocalDateStr(0);
      if (!checkIn || !checkOut || checkIn < currentToday || checkOut <= checkIn) {
        alert("Please select a valid check-in date (today or later) and a check-out date after check-in.");
        refreshAvailableRoomsForDates();
        isSubmittingForm = false;
        updateSummary();
        return;
      }

      if (!isRoomAvailableForDates(room, bookings, checkIn, checkOut)) {
        alert(`Sorry, Room ${room.roomNumber} is no longer available for ${checkIn} → ${checkOut}. Please pick another room or date.`);
        refreshAvailableRoomsForDates();
        isSubmittingForm = false;
        updateSummary();
        return;
      }

      const nights = computeStayNights(checkIn, checkOut);
      const roomSubtotal = Math.round(Number(room.rate || 0) * nights * 100) / 100;
      const guestName = document.getElementById("gb-name").value.trim();
      const guestPhone = document.getElementById("gb-phone").value.trim();
      const guestEmail = document.getElementById("gb-email").value.trim();
      const notes = document.getElementById("gb-notes").value.trim();
      const method = document.getElementById("gb-pay-method")?.value || "GCash / E-Wallet";
      const initialRef = document.getElementById("gb-ref")?.value.trim() || "";

      const calc = calculateBillBreakdown({
        grossSubtotal: roomSubtotal,
        taxRate,
        isPwdSenior: false,
        amountPaid: 0
      });

      const depositPaid = Math.round(calc.totalBill * 0.3 * 100) / 100;
      const qty = Math.max(1, Math.floor(Number(document.getElementById("gb-qty")?.value) || 1));
      const others = currentTierRooms.filter((r) => r.id !== room.id && Number(r.rate) === Number(room.rate) && isRoomAvailableForDates(r, bookings, checkIn, checkOut));
      if (qty > others.length + 1) {
        alert(`Only ${others.length + 1} room(s) of this type are free for those dates.`);
        isSubmittingForm = false;
        updateSummary();
        return;
      }
      const picked = [room, ...others.slice(0, qty - 1)];
      const dummyAcct = DUMMY_PAYMENT_ACCOUNTS[method] || DUMMY_PAYMENT_ACCOUNTS["GCash / E-Wallet"];

      helpers.openModal(`
        <div class="space-y-4">
          <div class="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <span class="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                Test Payment Sandbox
              </span>
              <h3 class="text-base font-bold text-white mt-1">Simulated ${dummyAcct.providerLabel} Deposit</h3>
            </div>
            <button type="button" id="close-test-pay-modal" class="text-xs text-slate-400 hover:text-white cursor-pointer">✕</button>
          </div>

          <div class="p-4 rounded-xl bg-obsidian border border-slate-800 space-y-2.5 text-xs">
            <div class="flex items-center justify-between">
              <span class="text-slate-400">Account Name</span>
              <span class="font-semibold text-white">${dummyAcct.accountName}</span>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-slate-400">${method === "Bank Transfer" ? "Account Number" : "GCash Number"}</span>
              <span class="font-mono font-semibold text-sky-300">${dummyAcct.accountNumber}</span>
            </div>
            <div class="flex items-center justify-between pt-2 border-t border-slate-800">
              <span class="text-slate-400">Room &amp; Stay</span>
              <span class="text-slate-200">Room ${room.roomNumber} (${checkIn} → ${checkOut}, ${nights}n)</span>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-slate-400">30% Deposit to Pay</span>
              <span class="font-mono text-sm font-bold text-emerald-400">${fmtMoney(currency, depositPaid * picked.length)}</span>
            </div>
          </div>

          <form id="test-pay-confirm-form" class="space-y-3">
            <div>
              <label class="block text-[11px] font-semibold text-slate-400 mb-1">Test Reference Number (Optional)</label>
              <input id="tp-ref" type="text" value="${initialRef || `TEST-REF-${Date.now().toString().slice(-6)}`}"
                class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs font-mono text-white focus:outline-none focus:border-sky-400" />
            </div>
            <p class="text-[11px] text-slate-400">
              Simulation only: no real money is transferred. Click <strong class="text-slate-200">Pay &amp; Confirm</strong> to record the 30% deposit and lock your reservation.
            </p>
            <div class="flex justify-end gap-2 pt-1">
              <button type="button" id="cancel-test-pay-modal" class="px-3.5 py-2 rounded-lg bg-slate-800 text-xs font-semibold text-slate-300 cursor-pointer">Cancel</button>
              <button type="submit" id="confirm-test-pay-btn" class="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs font-semibold cursor-pointer">
                Pay ${fmtMoney(currency, depositPaid * picked.length)} &amp; Confirm
              </button>
            </div>
          </form>
        </div>
      `);

      const closeModalAndUnlock = () => {
        isSubmittingForm = false;
        updateSummary();
        helpers.closeModal();
      };

      document.getElementById("close-test-pay-modal").onclick = closeModalAndUnlock;
      document.getElementById("cancel-test-pay-modal").onclick = closeModalAndUnlock;

      let isConfirmingPayment = false;

      document.getElementById("test-pay-confirm-form").onsubmit = async (ev) => {
        ev.preventDefault();
        if (isConfirmingPayment) return;
        isConfirmingPayment = true;

        const confirmBtn = document.getElementById("confirm-test-pay-btn");
        const cancelBtn = document.getElementById("cancel-test-pay-modal");
        if (confirmBtn) {
          confirmBtn.disabled = true;
          confirmBtn.textContent = "Confirming...";
        }
        if (cancelBtn) cancelBtn.disabled = true;

        try {
          if (!isRoomAvailableForDates(room, bookings, checkIn, checkOut)) {
            closeModalAndUnlock();
            alert(`Sorry, Room ${room.roomNumber} is no longer available for ${checkIn} → ${checkOut}. Please pick another room or date.`);
            refreshAvailableRoomsForDates();
            return;
          }

          const nowMs = Date.now();
          const lastBookMs = Number(sessionStorage.getItem("last_guest_booking_ms") || 0);
          if (nowMs - lastBookMs < BOOKING_COOLDOWN_MS) {
            const waitSec = Math.ceil((BOOKING_COOLDOWN_MS - (nowMs - lastBookMs)) / 1000);
            alert(`Please wait ${waitSec}s before making another reservation.`);
            isConfirmingPayment = false;
            if (confirmBtn) {
              confirmBtn.disabled = false;
              confirmBtn.textContent = `Pay ${fmtMoney(currency, depositPaid * picked.length)} & Confirm`;
            }
            if (cancelBtn) cancelBtn.disabled = false;
            return;
          }
          sessionStorage.setItem("last_guest_booking_ms", String(nowMs));

          const finalRef = document.getElementById("tp-ref")?.value.trim() || `TEST-${Date.now().toString().slice(-6)}`;
          const nowIso = new Date().toISOString();
          const receiptNo = "DEP-" + Math.floor(100000 + Math.random() * 900000);

          for (const room of picked) {
          const createdBooking = await createRecord("bookings", {
            roomId: room.id,
            roomNumber: room.roomNumber,
            roomType: room.subTier || room.type,
            guestName,
            guestUsername: user.username,
            guestPhone,
            guestEmail,
            notes,
            isPwdSenior: false,
            pwdSeniorDiscount: 0,
            checkIn,
            checkOut,
            nights,
            roomSubtotal,
            totalAmount: calc.totalBill,
            depositPaid,
            amountPaid: depositPaid,
            depositMethod: method,
            depositReference: finalRef,
            paymentStatus: "deposit_paid",
            status: "reserved"
          });

          if (createdBooking && !bookings.some((b) => b.id === createdBooking.id)) {
            bookings.push(createdBooking);
          }
          refreshAvailableRoomsForDates();

          await createRecord("payments", {
            receiptNo,
            bookingId: createdBooking?.id || "",
            roomNumber: room.roomNumber,
            guestName,
            paymentType: "30% Online Deposit (Test)",
            subtotal: calc.discountedSubtotal,
            tax: calc.tax,
            totalPaid: depositPaid,
            method,
            referenceNo: finalRef,
            dummyAccountName: dummyAcct.accountName,
            dummyAccountNumber: dummyAcct.accountNumber,
            processedBy: guestName,
            processedUsername: user.username,
            processedRole: "Hotel Guest",
            paidAt: nowIso
          });

          await createRecord("audit_logs", {
            action: "Paid 30% Online Deposit (Test)",
            target: `Room ${room.roomNumber} (${guestName})`,
            details: `${receiptNo} • ${fmtMoney(currency, depositPaid)} via ${method} (${dummyAcct.accountName} / ${dummyAcct.accountNumber}, Ref: ${finalRef}) • ${checkIn} → ${checkOut}`,
            actorName: guestName,
            actorUsername: user.username,
            actorRole: "Hotel Guest",
            createdAt: nowIso
          });

          if (checkIn <= today && room.status === "available") {
            if ((room.status || "available") === "available") await updateRecord("rooms", room.id, { status: "reserved" });
          }
          }

          closeModalAndUnlock();
          alert(`Test deposit of ${fmtMoney(currency, depositPaid * picked.length)} recorded for Room ${picked.map((r) => r.roomNumber).join(", ")} (${checkIn} → ${checkOut}).`);
        } catch (err) {
          console.error("Booking error:", err);
          isConfirmingPayment = false;
          if (confirmBtn) {
            confirmBtn.disabled = false;
            confirmBtn.textContent = `Pay ${fmtMoney(currency, depositPaid * picked.length)} & Confirm`;
          }
          if (cancelBtn) cancelBtn.disabled = false;
          alert(err?.message || "Failed to record reservation. Please try again.");
        }
      };
    } catch (outerErr) {
      isSubmittingForm = false;
      updateSummary();
      console.error(outerErr);
    }
  };

  container.querySelectorAll("[data-guest-cancel-b]").forEach((btn) => {
    btn.onclick = async () => {
      const bookingId = btn.dataset.guestCancelB;
      const booking = bookings.find((item) => item.id === bookingId);
      if (!booking) {
        alert("This reservation could not be found. Please refresh and try again.");
        return;
      }

      const ownsBooking =
        booking.guestUsername === user.username ||
        (!booking.guestUsername &&
          String(booking.guestName || "").trim().toLowerCase() ===
            String(user.name || "").trim().toLowerCase());

      if (!ownsBooking) {
        alert("You can only cancel a reservation under your own account.");
        return;
      }

      if (String(booking.status || "").toLowerCase() !== "reserved") {
        alert("Only reservations that have not been checked in can be cancelled online.");
        return;
      }

      const paidAmount = Math.max(
        0,
        Math.round(Number(booking.amountPaid ?? booking.depositPaid ?? booking.downpaymentPaid ?? 0) * 100) / 100
      );
      const checkInTime = new Date(`${booking.checkIn}T14:00:00`).getTime();
      const refundEligible = Number.isFinite(checkInTime) && checkInTime - Date.now() >= 48 * 60 * 60 * 1000;
      const refundAmount = refundEligible ? paidAmount : 0;
      const policyMessage = refundAmount > 0
        ? `You are cancelling more than 48 hours before check-in. Your full payment of ${fmtMoney(currency, refundAmount)} will be marked as REFUND DUE.`
        : paidAmount > 0
        ? `This cancellation is within 48 hours of check-in or after the check-in time. The paid deposit of ${fmtMoney(currency, paidAmount)} will be forfeited under the refund policy.`
        : "No payment has been recorded, so no refund is due.";

      if (!confirm(`Cancel Room ${booking.roomNumber} (${booking.checkIn} → ${booking.checkOut})?\n\n${policyMessage}\n\nThis action cannot be undone.`)) {
        return;
      }

      btn.disabled = true;
      btn.textContent = "Cancelling...";

      try {
        const nowIso = new Date().toISOString();
        const refundStatus = refundAmount > 0
          ? "due"
          : paidAmount > 0
          ? "forfeited"
          : "not_applicable";

        const cancellationUpdates = {
          status: "cancelled",
          cancelledAt: nowIso,
          cancelledByUsername: user.username,
          cancelledByRole: "guest",
          refundAmount,
          refundStatus
        };

        await updateRecord("bookings", booking.id, cancellationUpdates);
        Object.assign(booking, cancellationUpdates);

        // Audit logging is secondary: a logging failure must not misreport cancellation.
        try {
          await createRecord("audit_logs", {
            action: "Guest Cancelled Reservation",
            target: `Room ${booking.roomNumber} (${booking.guestName})`,
            details: `Guest cancellation • ${booking.checkIn} → ${booking.checkOut} • Paid: ${fmtMoney(currency, paidAmount)} • Refund ${refundStatus}: ${fmtMoney(currency, refundAmount)}`,
            guestName: booking.guestName,
            guestUsername: user.username,
            refundAmount,
            refundStatus,
            actorName: user.name || user.username,
            actorUsername: user.username,
            actorRole: "Hotel Guest",
            createdAt: nowIso
          });
        } catch (auditErr) {
          console.error("Guest cancellation audit log failed:", auditErr);
        }

        // Cancelled bookings are ignored by date-based availability checks.
        // Free the room only if no other active stay holds it.
        if (booking.roomId && !bookings.some((x) => x.id !== booking.id && x.roomId === booking.roomId && ["reserved", "checked_in"].includes(x.status))) {
          if (rooms.find((r) => r.id === booking.roomId)?.status === "reserved") await updateRecord("rooms", booking.roomId, { status: "available", rush: false });
        }
        renderGuestPortal(container, state, helpers);

        alert(
          refundAmount > 0
            ? `Reservation cancelled. ${fmtMoney(currency, refundAmount)} is marked as refund due. The hotel must process the refund.`
            : "Reservation cancelled. The deposit is forfeited under the 48-hour refund policy."
        );
      } catch (err) {
        console.error("Guest cancellation error:", err);
        alert(err?.message || "Unable to cancel this reservation. Please try again.");
        btn.disabled = false;
        btn.textContent = "Cancel Reservation";
      }
    };
  });
}
