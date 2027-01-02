import { createRecord, updateRecord } from "../services/db.js";
import { isRoomAvailableForDates } from "./guestPortal.js";

let activeTypeFilter = "ALL";
let activeStatusFilter = "ALL";
let searchRoomQuery = "";

export const FALLBACK_TIERS = [
  "Standard Room",
  "Superior Room",
  "Deluxe Room",
  "Executive / Club Room",
  "Family Room",
  "Junior Suite / Studio",
  "One-Bedroom Suite",
  "Executive Suite",
  "Presidential Suite"
];

export function escapeAttr(val) {
  return String(val ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function getTierKey(room) {
  return String(room?.subTier || room?.type || "Standard Room").trim();
}

export function getTierPreviewDocId(tierName) {
  return (
    String(tierName || "standard")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "") || "standard_room"
  );
}

export function findTierPreviewRecord(state, tierName) {
  const { roomPreviews = [], rooms = [], auditLogs = [] } = state || {};
  const target = String(tierName || "").trim().toLowerCase();
  const targetId = getTierPreviewDocId(target);

  // 1. Check latest saved tier preview in audit_logs (guaranteed persisted in Firebase)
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

  if (latestAudit?.previewData) {
    return latestAudit.previewData;
  }

  // 2. Check roomPreviews collection if present
  const fromPreviews =
    (Array.isArray(roomPreviews) ? roomPreviews : []).find(
      (p) =>
        String(p.id || "").toLowerCase() === targetId ||
        String(p.tier || p.subTier || p.type || "").trim().toLowerCase() === target
    ) || null;

  if (fromPreviews) return fromPreviews;

  // 3. Fallback to any room in this tier
  const sampleRoom = (Array.isArray(rooms) ? rooms : []).find(
    (r) => getTierKey(r).toLowerCase() === target
  );
  if (!sampleRoom) return null;

  return {
    tier: tierName,
    imageUrl: sampleRoom.imageUrl || sampleRoom.image || "",
    specs: sampleRoom.customSpecs || "",
    description: sampleRoom.description || "",
    amenities: sampleRoom.customAmenities || [],
    badge: sampleRoom.customBadge || ""
  };
}

export function compressImageFileToDataUrl(file, maxWidth = 900, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file."));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result || ""));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

export function renderRoomGrid(container, state, helpers) {
  const { user, rooms = [], bookings = [], settings = [] } = state;
  const currency = settings[0]?.currency || "₱";
  const canCheckInOut = ["admin", "front_desk"].includes(user.role);
  const canClean = ["admin", "housekeeping"].includes(user.role);
  const canManageRooms = ["admin", "front_desk", "housekeeping"].includes(user.role);

  const statusBadge = {
    available: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    reserved: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    occupied: "bg-sky-500/15 text-sky-300 border-sky-500/30",
    dirty: "bg-orange-500/15 text-orange-300 border-orange-500/30",
    maintenance: "bg-rose-500/15 text-rose-300 border-rose-500/30"
  };

  const typeBadge = {
    "Standard Room": "bg-slate-800 text-slate-300 border-slate-700",
    "Superior Room": "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
    "Deluxe Room": "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
    "Executive / Club Room": "bg-blue-500/15 text-blue-300 border-blue-500/30",
    "Family Room": "bg-teal-500/15 text-teal-300 border-teal-500/30",
    "Junior Suite / Studio": "bg-purple-500/15 text-purple-300 border-purple-500/30",
    "One-Bedroom Suite": "bg-amber-500/15 text-amber-300 border-amber-500/40",
    "Executive Suite": "bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/40",
    "Presidential Suite": "bg-rose-500/15 text-rose-300 border-rose-500/40"
  };

  const enrichedRooms = rooms.map((room) => {
    const checkedInBooking = bookings.find(
      (b) => b.roomId === room.id && b.status === "checked_in"
    );
    // The soonest booking that has not ended. Later bookings do not block today.
    const todayStr = new Date().toLocaleDateString("en-CA");
    const reservedBooking = bookings
      .filter((b) => b.roomId === room.id && b.status === "reserved" && b.checkOut > todayStr)
      .sort((a, b) => a.checkIn.localeCompare(b.checkIn))[0];

    let effectiveStatus = room.status === "reserved" ? "available" : room.status || "available";
    if (checkedInBooking) {
      effectiveStatus = "occupied";
    } else if (reservedBooking && reservedBooking.checkIn <= todayStr && effectiveStatus === "available") {
      effectiveStatus = "reserved";
    }

    const tierName = getTierKey(room);
    const tierPreview = findTierPreviewRecord(state, tierName);

    return {
      ...room,
      tierName,
      tierPreview,
      effectiveStatus,
      activeBooking: checkedInBooking || reservedBooking || null
    };
  });

  const counts = {
    total: enrichedRooms.length,
    available: enrichedRooms.filter((r) => r.effectiveStatus === "available").length,
    reserved: enrichedRooms.filter((r) => r.effectiveStatus === "reserved").length,
    occupied: enrichedRooms.filter((r) => r.effectiveStatus === "occupied").length,
    dirty: enrichedRooms.filter((r) => r.effectiveStatus === "dirty").length,
    maintenance: enrichedRooms.filter((r) => r.effectiveStatus === "maintenance").length
  };

  const filteredRooms = [...enrichedRooms]
    .sort((a, b) =>
      String(a.roomNumber || "").localeCompare(String(b.roomNumber || ""), undefined, {
        numeric: true
      })
    )
    .filter((r) => (activeTypeFilter === "ALL" ? true : r.tierName === activeTypeFilter))
    .filter((r) => (activeStatusFilter === "ALL" ? true : r.effectiveStatus === activeStatusFilter))
    .filter((r) =>
      searchRoomQuery
        ? r.roomNumber.toLowerCase().includes(searchRoomQuery.toLowerCase()) ||
          r.type.toLowerCase().includes(searchRoomQuery.toLowerCase()) ||
          (r.subTier || "").toLowerCase().includes(searchRoomQuery.toLowerCase()) ||
          (r.activeBooking?.guestName || "").toLowerCase().includes(searchRoomQuery.toLowerCase())
        : true
    );

  const categoryKeys = [
    "Standard Room",
    "Superior Room",
    "Deluxe Room",
    "Executive / Club Room",
    "Family Room",
    "Junior Suite / Studio",
    "One-Bedroom Suite",
    "Executive Suite",
    "Presidential Suite"
  ];

  const types = [
    { key: "ALL", label: `All (${enrichedRooms.length})` },
    ...categoryKeys.map((k) => ({
      key: k,
      label: `${k.replace(" Room", "")} (${enrichedRooms.filter((r) => r.tierName === k).length})`
    }))
  ];

  container.innerHTML = `
    <div class="w-full h-[calc(100vh-7.5rem)] h-[calc(100dvh-7.5rem)] min-h-0 flex flex-col space-y-3">
      <!-- KPI Summary Row -->
      <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 shrink-0">
        <div class="bg-panel border border-slate-800 rounded-xl p-3">
          <p class="text-xs text-slate-400">Total Inventory</p>
          <p class="text-xl font-bold text-white mt-0.5">${counts.total}</p>
        </div>
        <div class="bg-panel border border-slate-800 rounded-xl p-3">
          <p class="text-xs text-slate-400">Available</p>
          <p class="text-xl font-bold text-emerald-500 mt-0.5">${counts.available}</p>
        </div>
        <div class="bg-panel border border-slate-800 rounded-xl p-3">
          <p class="text-xs text-slate-400">Arriving Today</p>
          <p class="text-xl font-bold text-amber-500 mt-0.5">${counts.reserved}</p>
        </div>
        <div class="bg-panel border border-slate-800 rounded-xl p-3">
          <p class="text-xs text-slate-400">Occupied</p>
          <p class="text-xl font-bold text-sky-500 mt-0.5">${counts.occupied}</p>
        </div>
        <div class="bg-panel border border-slate-800 rounded-xl p-3">
          <p class="text-xs text-slate-400">Dirty / Turnover</p>
          <p class="text-xl font-bold text-orange-500 mt-0.5">${counts.dirty}</p>
        </div>
        <div class="bg-panel border border-slate-800 rounded-xl p-3">
          <p class="text-xs text-slate-400">Maintenance</p>
          <p class="text-xl font-bold text-rose-500 mt-0.5">${counts.maintenance}</p>
        </div>
      </div>

      <!-- Main Container Box -->
      <div class="bg-panel border border-slate-800 rounded-2xl p-3.5 flex-1 min-h-0 flex flex-col">
        <!-- Category Tabs -->
        <div class="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800 shrink-0">
          <div class="flex flex-wrap gap-1.5">
            ${types
              .map(
                (t) => `
                <button type="button" data-filter-type="${t.key}"
                  class="px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                    activeTypeFilter === t.key
                      ? "bg-sky-500/20 text-sky-300 border-sky-500/40"
                      : "bg-obsidian text-slate-400 border-slate-800 hover:text-slate-200"
                  }">
                  ${t.label}
                </button>
              `
              )
              .join("")}
          </div>
        </div>

        <!-- Status & Search Bar -->
        <div class="flex flex-wrap items-center justify-between gap-2 py-2.5 shrink-0">
          <span class="text-xs text-slate-400">Showing <strong class="text-white">${filteredRooms.length}</strong> rooms</span>
          <div class="flex flex-wrap items-center gap-2">
            <select id="status-filter-select" class="px-3 py-1.5 rounded-lg bg-obsidian border border-slate-700 text-xs text-white">
              <option value="ALL" ${activeStatusFilter === "ALL" ? "selected" : ""}>All Statuses</option>
              <option value="available" ${activeStatusFilter === "available" ? "selected" : ""}>Available Only</option>
              <option value="reserved" ${activeStatusFilter === "reserved" ? "selected" : ""}>Reserved Only</option>
              <option value="occupied" ${activeStatusFilter === "occupied" ? "selected" : ""}>Occupied Only</option>
              <option value="dirty" ${activeStatusFilter === "dirty" ? "selected" : ""}>Dirty Only</option>
              <option value="maintenance" ${activeStatusFilter === "maintenance" ? "selected" : ""}>Maintenance Only</option>
            </select>

            <input id="room-search-input" type="text" value="${escapeAttr(searchRoomQuery)}" placeholder="Search room # or guest..."
              class="w-48 px-3 py-1.5 rounded-lg bg-obsidian border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-400" />
          </div>
        </div>

        <!-- Scrollable Room Selection Grid -->
        <div class="flex-1 min-h-0 overflow-y-auto pr-1.5 rounded-xl bg-obsidian/50 border border-slate-800/80 p-3">
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            ${
              filteredRooms.length === 0
                ? `<div class="col-span-full py-12 text-center text-xs text-slate-400">No rooms match your current filter.</div>`
                : filteredRooms
                    .map((room) => {
                      const tierLabel = room.tierName;
                      const prev = room.tierPreview || {};
                      const descText = prev.description || room.description || "";
                      const b = room.activeBooking;
                      const canSetMaintenance =
                        canManageRooms &&
                        room.effectiveStatus !== "occupied" &&
                        room.effectiveStatus !== "reserved" &&
                        room.effectiveStatus !== "maintenance";

                      return `
                        <div class="bg-panel border ${room.rush ? "border-rose-500/60" : "border-slate-800"} rounded-xl p-4 flex flex-col justify-between hover:border-slate-700 transition">
                          <div>
                            <div class="flex items-start justify-between gap-2">
                              <div>
                                <span class="text-base font-bold text-white">Room ${room.roomNumber}</span>
                                <span class="block mt-1 w-fit text-[10px] font-semibold px-2 py-0.5 rounded border ${typeBadge[tierLabel] || typeBadge[room.type] || typeBadge["Standard Room"]}">
                                  ${escapeAttr(tierLabel)}
                                </span>
                              </div>
                              <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full border capitalize ${statusBadge[room.effectiveStatus] || ""}">
                                ${room.effectiveStatus}
                              </span>
                            </div>

                            <p class="text-xs font-semibold text-sky-500 mt-2">
                              ${currency}${Number(room.rate).toLocaleString()} <span class="text-slate-400 font-normal">/ night • Flr ${room.floor || room.roomNumber[0]}</span>
                            </p>

                            ${descText ? `<p class="text-[11px] text-slate-400 mt-1.5 line-clamp-2 leading-relaxed">${escapeAttr(descText)}</p>` : ""}

                            ${room.rush ? `<span class="inline-block mt-2 text-[10px] font-semibold px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40">RUSH PRIORITY</span>` : ""}

                            <div class="mt-2.5 pt-2 border-t border-slate-800/80 text-xs">
                              ${
                                b && b.status === "checked_in"
                                  ? `<p class="text-slate-200 font-medium truncate">Guest: ${escapeAttr(b.guestName)}</p>
                                     <p class="text-[11px] text-slate-400 mt-0.5">Checked In • Out: ${b.checkOut}</p>`
                                  : b && b.status === "reserved" && room.effectiveStatus === "available"
                                  ? `<p class="text-[11px] text-slate-500">Available until ${b.checkIn}</p><p class="text-[11px] text-amber-600">Next booking: ${escapeAttr(b.guestName)}</p>`
                                  : b && b.status === "reserved"
                                  ? `<p class="text-amber-300 font-medium truncate">Reserved: ${escapeAttr(b.guestName)}</p>
                                     <p class="text-[11px] text-slate-400 mt-0.5">Arrival: ${b.checkIn} → ${b.checkOut}</p>`
                                  : `<p class="text-[11px] text-slate-500">${room.effectiveStatus === "maintenance" ? "Under maintenance" : "Available for booking"}</p>`
                              }
                            </div>
                          </div>

                          <div class="mt-3 pt-2.5 border-t border-slate-800 flex flex-wrap gap-1.5">
                            ${
                              canCheckInOut && room.effectiveStatus === "available"
                                ? `<button data-checkin="${room.id}" class="px-2.5 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-[11px] cursor-pointer">Walk-In</button>`
                                : ""
                            }
                            ${
                              canCheckInOut && b?.status === "reserved"
                                ? `<button data-goto-res="1" class="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 font-medium text-[11px] cursor-pointer">View Booking</button>`
                                : ""
                            }
                            ${
                              canCheckInOut && room.effectiveStatus === "occupied" && b
                                ? `<button data-folio="${b.id}" class="px-2.5 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/40 text-indigo-300 font-medium text-[11px] cursor-pointer">Folio / Out</button>`
                                : ""
                            }
                            ${
                              canClean && (room.effectiveStatus === "dirty" || room.effectiveStatus === "maintenance")
                                ? `<button data-clean="${room.id}" class="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 font-medium text-[11px] cursor-pointer">Set Available</button>`
                                : ""
                            }
                            ${
                              canSetMaintenance
                                ? `<button data-maint="${room.id}" class="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 font-medium text-[11px] cursor-pointer">Maintenance</button>`
                                : ""
                            }
                            ${
                              canCheckInOut && room.effectiveStatus === "dirty" && !room.rush
                                ? `<button data-rush="${room.id}" class="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-[11px] cursor-pointer">Rush</button>`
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
    </div>
  `;

  container.querySelectorAll("[data-filter-type]").forEach((btn) => {
    btn.onclick = () => {
      activeTypeFilter = btn.dataset.filterType;
      renderRoomGrid(container, state, helpers);
    };
  });

  const statusSelect = document.getElementById("status-filter-select");
  if (statusSelect) {
    statusSelect.onchange = (e) => {
      activeStatusFilter = e.target.value;
      renderRoomGrid(container, state, helpers);
    };
  }

  const searchInput = document.getElementById("room-search-input");
  if (searchInput) {
    searchInput.oninput = (e) => {
      searchRoomQuery = e.target.value;
      renderRoomGrid(container, state, helpers);
      const refocused = document.getElementById("room-search-input");
      if (refocused) {
        refocused.focus();
        refocused.setSelectionRange(refocused.value.length, refocused.value.length);
      }
    };
  }

  container.querySelectorAll("[data-goto-res]").forEach((btn) => {
    btn.onclick = () => helpers.navigateTo("reservations");
  });

  container.querySelectorAll("[data-checkin]").forEach((btn) => {
    btn.onclick = () => {
      const room = rooms.find((r) => r.id === btn.dataset.checkin);
      if (!room) return;
      const today = new Date().toLocaleDateString("en-CA");
      const tomorrow = new Date(Date.now() + 86400000).toLocaleDateString("en-CA");

      helpers.openModal(`
        <h3 class="text-lg font-bold text-white mb-1">Walk-In Check-In — Room ${room.roomNumber}</h3>
        <p class="text-xs text-slate-400 mb-4">${room.subTier || room.type} • ${currency}${Number(room.rate).toLocaleString()}/night</p>
        <form id="walkin-form" class="space-y-4">
          <div>
            <label class="block text-xs text-slate-400 mb-1">Guest Full Name</label>
            <input id="wi-name" required placeholder="Juan Dela Cruz" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
          </div>
          <div>
            <label class="block text-xs text-slate-400 mb-1">Contact Number</label>
            <input id="wi-phone" required placeholder="0917-000-0000" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs text-slate-400 mb-1">Check-In</label>
              <input id="wi-in" type="date" value="${today}" required class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
            </div>
            <div>
              <label class="block text-xs text-slate-400 mb-1">Check-Out</label>
              <input id="wi-out" type="date" value="${tomorrow}" min="${tomorrow}" max="${bookings.filter((x) => x.roomId === room.id && x.status === "reserved" && x.checkOut > today).map((x) => x.checkIn).sort()[0] || ""}" required class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
            </div>
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" id="cancel-modal" class="px-4 py-2 rounded-lg bg-slate-800 text-xs text-slate-300">Cancel</button>
            <button type="submit" class="px-4 py-2 rounded-lg bg-sky-500 text-slate-950 font-semibold text-xs">Confirm Check-In</button>
          </div>
        </form>
      `);

      document.getElementById("cancel-modal").onclick = () => helpers.closeModal();
      document.getElementById("walkin-form").onsubmit = async (e) => {
        e.preventDefault();
        const checkIn = document.getElementById("wi-in").value;
        const checkOut = document.getElementById("wi-out").value;
        if (checkOut <= checkIn) {
          alert("Check-out must be after check-in.");
          return;
        }
        if (["dirty", "maintenance", "out_of_service"].includes(room.status)) {
          alert(`Room ${room.roomNumber} is ${room.status}. Housekeeping must mark it clean first.`);
          return;
        }
        if (checkIn !== today || !isRoomAvailableForDates(room, bookings, checkIn, checkOut)) {
          alert(checkIn !== today ? "Walk-in check-in must be dated today." : "This room is booked by someone else for those dates.");
          return;
        }

        const nights = Math.max(1, Math.round((new Date(checkOut) - new Date(checkIn)) / 86400000));

        const booking = await createRecord("bookings", {
          roomId: room.id,
          roomNumber: room.roomNumber,
          guestName: document.getElementById("wi-name").value.trim(),
          guestPhone: document.getElementById("wi-phone").value.trim(),
          checkIn,
          checkOut,
          nights,
          status: "checked_in"
        });

        await createRecord("folio_items", {
          bookingId: booking.id,
          roomNumber: room.roomNumber,
          description: `Room Charge (${nights} Night(s) @ ${currency}${Number(room.rate).toLocaleString()})`,
          amount: nights * Number(room.rate),
          category: "room_charge",
          addedBy: user.name,
          voided: false,
          createdAt: new Date().toISOString()
        });

        await updateRecord("rooms", room.id, { status: "occupied", rush: false });
        helpers.closeModal();
      };
    };
  });

  container.querySelectorAll("[data-folio]").forEach((btn) => {
    btn.onclick = () => helpers.navigateTo("billingPos", { bookingId: btn.dataset.folio });
  });

  container.querySelectorAll("[data-clean]").forEach((btn) => {
    btn.onclick = async () => {
      const roomId = btn.dataset.clean;
      const room = rooms.find((r) => r.id === roomId);
      const nowIso = new Date().toISOString();
      await updateRecord("rooms", roomId, { status: "available", rush: false, updatedAt: nowIso });
      if (room) {
        await createRecord("audit_logs", {
          action: "Set Room Available",
          target: `Room ${room.roomNumber}`,
          details: "Cleared dirty/maintenance status and set room to available",
          actorName: user.name,
          actorUsername: user.username,
          actorRole: user.role,
          createdAt: nowIso
        });
      }
    };
  });

  container.querySelectorAll("[data-maint]").forEach((btn) => {
    btn.onclick = async () => {
      const room = rooms.find((r) => r.id === btn.dataset.maint);
      if (!room) return;
      const active = enrichedRooms.find((r) => r.id === room.id);
      if (active?.effectiveStatus === "occupied" || active?.activeBooking) {
        alert(`Room ${room.roomNumber} is currently ${active.effectiveStatus} and cannot be set to maintenance.`);
        return;
      }
      const nowIso = new Date().toISOString();
      await updateRecord("rooms", room.id, { status: "maintenance", rush: false, updatedAt: nowIso });
      await createRecord("audit_logs", {
        action: "Set Room to Maintenance",
        target: `Room ${room.roomNumber}`,
        details: "Room placed under maintenance",
        actorName: user.name,
        actorUsername: user.username,
        actorRole: user.role,
        createdAt: nowIso
      });
    };
  });

  container.querySelectorAll("[data-rush]").forEach((btn) => {
    btn.onclick = () => updateRecord("rooms", btn.dataset.rush, { rush: true });
  });
}
