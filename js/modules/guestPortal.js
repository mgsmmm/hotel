import { createRecord, updateRecord } from "../services/db.js";

const BUILDING_FLOORS = [
  {
    floor: 8,
    label: "F8 • Suites (1-Bed, Exec & Presidential)",
    tierKey: "Suite",
    widthClass: "w-full",
    heightClass: "h-11",
    accentClass: "from-amber-400/35 via-yellow-500/25 to-amber-300/35 border-amber-300/70 text-amber-200",
    baseRate: 9500,
    rateRange: "₱9,500 – ₱18,000 / night",
    areaLabel: "68 – 130 sqm • Top-Floor Suites",
    image: "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80",
    amenities: ["Private Living & Dining", "Skyline Views", "VIP Butler / Lounge", "Luxury Bath"]
  },
  {
    floor: 7,
    label: "F7 • Junior Suite / Studio",
    tierKey: "Junior Suite / Studio",
    widthClass: "w-[94%]",
    heightClass: "h-10",
    accentClass: "from-amber-500/25 via-orange-500/15 to-amber-500/25 border-amber-400/50 text-amber-300",
    baseRate: 6800,
    rateRange: "₱6,800 / night",
    areaLabel: "54 sqm • Lounge + Kitchenette",
    image: "https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&w=1000&q=80",
    amenities: ["Sitting Lounge", "Compact Kitchenette", "Soaking Tub", "Smart Lighting"]
  },
  {
    floor: 6,
    label: "F6 • Family Room",
    tierKey: "Family Room",
    widthClass: "w-[88%]",
    heightClass: "h-9",
    accentClass: "from-teal-500/25 via-emerald-500/15 to-teal-500/25 border-teal-400/50 text-teal-200",
    baseRate: 5500,
    rateRange: "₱5,500 / night",
    areaLabel: "46 sqm • Multi-Bed Family Layout",
    image: "https://images.unsplash.com/photo-1596394516093-501ba68a0ba6?auto=format&fit=crop&w=1000&q=80",
    amenities: ["2 Queen Beds", "Up to 4 Guests", "Spacious Layout", "Mini Bar"]
  },
  {
    floor: 5,
    label: "F5 • Executive / Club Room",
    tierKey: "Executive / Club Room",
    widthClass: "w-[82%]",
    heightClass: "h-9",
    accentClass: "from-indigo-500/25 via-sky-500/15 to-indigo-500/25 border-indigo-400/50 text-indigo-200",
    baseRate: 4800,
    rateRange: "₱4,800 / night",
    areaLabel: "40 sqm • Club Lounge Access",
    image: "https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1000&q=80",
    amenities: ["Executive Lounge", "Free Breakfast", "Work Desk", "Evening Snacks"]
  },
  {
    floor: 4,
    label: "F4 • Deluxe Room",
    tierKey: "Deluxe Room",
    widthClass: "w-[76%]",
    heightClass: "h-8",
    accentClass: "from-cyan-500/25 via-sky-500/15 to-cyan-500/25 border-cyan-400/45 text-cyan-200",
    baseRate: 3800,
    rateRange: "₱3,800 / night",
    areaLabel: "34 sqm • Higher-Floor Views",
    image: "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1000&q=80",
    amenities: ["City / Garden View", "King Comfort", "Rain Shower", "Coffee Setup"]
  },
  {
    floor: 3,
    label: "F3 • Superior Room",
    tierKey: "Superior Room",
    widthClass: "w-[70%]",
    heightClass: "h-8",
    accentClass: "from-sky-500/20 via-blue-500/10 to-sky-500/20 border-sky-400/40 text-sky-200",
    baseRate: 3200,
    rateRange: "₱3,200 / night",
    areaLabel: "28 sqm • Upgraded Comfort",
    image: "https://images.unsplash.com/photo-1618773928121-c32242e63f39?auto=format&fit=crop&w=1000&q=80",
    amenities: ["Refined Interior", "Free Wi-Fi", "Smart TV", "Work Desk"]
  },
  {
    floor: 2,
    label: "F2 • Standard Room",
    tierKey: "Standard Room",
    widthClass: "w-[64%]",
    heightClass: "h-8",
    accentClass: "from-slate-700/45 via-slate-800/40 to-slate-700/45 border-slate-600 text-slate-200",
    baseRate: 2500,
    rateRange: "₱2,500 / night",
    areaLabel: "24 sqm • Essential Comfort",
    image: "https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=1000&q=80",
    amenities: ["Free Wi-Fi", "Air Conditioning", "Smart TV", "En-suite Bath"]
  },
  {
    floor: 1,
    label: "F1 • Standard Room",
    tierKey: "Standard Room",
    widthClass: "w-[60%]",
    heightClass: "h-8",
    accentClass: "from-slate-700/45 via-slate-800/40 to-slate-700/45 border-slate-600 text-slate-200",
    baseRate: 2500,
    rateRange: "₱2,500 / night",
    areaLabel: "24 sqm • Ground / Lower Tier",
    image: "https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=1000&q=80",
    amenities: ["Free Wi-Fi", "Air Conditioning", "Smart TV", "En-suite Bath"]
  }
];

function getFloorMetaForRoom(room, rooms) {
  if (!room) return BUILDING_FLOORS[BUILDING_FLOORS.length - 1];
  const floorNum = Number(room.floor || String(room.roomNumber || "101")[0]);
  const exactFloor = BUILDING_FLOORS.find((f) => f.floor === floorNum);
  const tierRooms = rooms.filter((r) => r.type === room.type);
  const minRate = tierRooms.length ? Math.min(...tierRooms.map((r) => Number(r.rate))) : Number(room.rate);
  const maxRate = tierRooms.length ? Math.max(...tierRooms.map((r) => Number(r.rate))) : Number(room.rate);

  const meta = exactFloor || BUILDING_FLOORS.find((f) => f.tierKey === room.type) || BUILDING_FLOORS[BUILDING_FLOORS.length - 1];
  return {
    ...meta,
    rateRange:
      minRate === maxRate
        ? `₱${minRate.toLocaleString()} / night`
        : `₱${minRate.toLocaleString()} – ₱${maxRate.toLocaleString()} / night`
  };
}

function buildBuildingPreviewHtml(room, rooms, availableRooms, currency) {
  const activeMeta = getFloorMetaForRoom(room, rooms);
  const title = room ? room.subTier || room.type : "Select an Available Room";

  const buildingStackHtml = BUILDING_FLOORS.map((f) => {
    const isSelectedFloor = room && Number(room.floor || String(room.roomNumber)[0]) === f.floor;
    const floorAvailableCount = availableRooms.filter(
      (r) => Number(r.floor || String(r.roomNumber)[0]) === f.floor
    ).length;

    return `
      <div class="flex flex-col items-center">
        <button
          type="button"
          data-select-floor="${f.floor}"
          title="${f.label} • ${f.areaLabel} • ${f.rateRange}"
          class="${f.widthClass} ${f.heightClass} rounded-lg bg-gradient-to-r ${f.accentClass} border transition-all duration-200 px-2.5 flex items-center justify-between gap-2 cursor-pointer ${
            isSelectedFloor
              ? "ring-2 ring-white scale-[1.02] shadow-lg"
              : "opacity-80 hover:opacity-100"
          }"
        >
          <span class="text-[10px] font-bold truncate">F${f.floor} • ${f.tierKey}</span>
          <span class="text-[10px] font-mono shrink-0">${currency}${f.baseRate.toLocaleString()}</span>
        </button>
        <span class="text-[9px] text-slate-500 mt-0.5">${floorAvailableCount} open</span>
      </div>
    `;
  }).join("");

  return `
    <div class="bg-panel border border-slate-800 rounded-2xl p-5 shadow-xl">
      <div class="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-slate-800">
        <div>
          <span class="text-[10px] font-semibold uppercase tracking-wider text-sky-400">Building Tier Elevation</span>
          <h3 class="text-base font-bold text-white">Higher Floors = Larger Rooms & Higher Rates</h3>
        </div>
        <span class="text-xs font-semibold px-2.5 py-1 rounded-lg bg-obsidian border border-slate-700 text-amber-300">
          ${room ? `Floor ${room.floor || String(room.roomNumber)[0]} • ${title}` : "No Room Selected"}
        </span>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
        <!-- Left: Stepped Hotel Building Visual (Floor 8 at top down to Floor 1 at base) -->
        <div class="md:col-span-5 bg-obsidian/80 border border-slate-800 rounded-xl p-3.5">
          <div class="flex items-center justify-between text-[10px] text-slate-400 mb-2 px-1">
            <span>▲ Penthouse / Suites</span>
            <span>Click floor</span>
          </div>

          <!-- Roof Cap -->
          <div class="mx-auto w-[62%] h-2.5 rounded-t-md bg-gradient-to-r from-amber-500/40 via-sky-400/40 to-amber-500/40 border-x border-t border-slate-600 mb-1"></div>

          <!-- Stepped Floors -->
          <div class="space-y-1.5">
            ${buildingStackHtml}
          </div>

          <!-- Ground Foundation -->
          <div class="mt-2 h-2.5 w-full rounded bg-slate-800 border border-slate-700"></div>
        </div>

        <!-- Right: Selected Floor & Room Visual Preview -->
        <div class="md:col-span-7 space-y-3">
          <div class="relative h-44 w-full rounded-xl overflow-hidden bg-slate-900 border border-slate-800">
            <img
              src="${activeMeta.image}"
              alt="${title} interior"
              onerror="this.style.display='none'; this.nextElementSibling.classList.remove('hidden');"
              class="h-full w-full object-cover"
            />
            <div class="hidden h-full w-full bg-gradient-to-br from-sky-900/60 via-slate-900 to-indigo-950 flex items-center justify-center p-4 text-center">
              <div>
                <p class="text-sm font-bold text-white">${title}</p>
                <p class="text-[11px] text-sky-300 mt-0.5">${activeMeta.areaLabel}</p>
              </div>
            </div>
            <div class="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-transparent"></div>
            <div class="absolute bottom-2.5 left-3 right-3 flex items-end justify-between gap-2">
              <div>
                <p class="text-xs font-bold text-white">${room ? `Room ${room.roomNumber} — ${title}` : activeMeta.label}</p>
                <p class="text-[11px] text-sky-300">${activeMeta.areaLabel}</p>
              </div>
              <span class="px-2.5 py-1 rounded-lg bg-slate-950/85 border border-amber-400/40 text-xs font-bold text-amber-300 shrink-0">
                ${room ? `${currency}${Number(room.rate).toLocaleString()} / night` : activeMeta.rateRange}
              </span>
            </div>
          </div>

          <p class="text-xs text-slate-300 leading-relaxed">
            ${room?.description || "Select any floor on the building or room in the dropdown to inspect size, rate, and amenities."}
          </p>

          <div class="flex flex-wrap gap-1.5">
            ${activeMeta.amenities
              .map(
                (a) =>
                  `<span class="px-2.5 py-0.5 rounded-md bg-obsidian border border-slate-800 text-[10px] font-medium text-sky-200">${a}</span>`
              )
              .join("")}
          </div>
        </div>
      </div>
    </div>
  `;
}

export function renderGuestPortal(container, state) {
  const { user, rooms, bookings, folioItems, settings } = state;
  const currency = settings[0]?.currency || "₱";
  const taxRate = Number(settings[0]?.taxRate ?? 12);

  const activeBookedRoomIds = new Set(
    bookings
      .filter((b) => b.status === "reserved" || b.status === "checked_in")
      .map((b) => b.roomId)
  );

  const availableRooms = [...rooms]
    .filter((r) => r.status === "available" && !activeBookedRoomIds.has(r.id))
    .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber));

  const myBookings = bookings.filter(
    (b) =>
      b.status !== "checked_out" &&
      (b.guestUsername === user.username ||
        b.guestName.toLowerCase().includes(user.name.toLowerCase()))
  );

  const today = new Date().toISOString().split("T")[0];
  const tomorrow = new Date(Date.now() + 86400000).toISOString().split("T")[0];

  container.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <!-- Left Column: Guest Room Reservation Form -->
      <div class="lg:col-span-5 bg-panel border border-slate-800 rounded-2xl p-6 h-fit shadow-xl">
        <div class="flex items-center justify-between mb-3">
          <span class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
            Online Reservation
          </span>
          <span class="text-xs text-slate-400">${availableRooms.length} rooms available</span>
        </div>

        <h3 class="text-lg font-bold text-white">Reserve a Room</h3>
        <p class="text-xs text-slate-400 mt-0.5 mb-5">Select a floor or room to see how tiers scale up in size and price.</p>

        <form id="guest-book-form" class="space-y-4">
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

          <div>
            <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Select Room & Tier</label>
            <select id="gb-room" required
              class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-sm text-white focus:outline-none focus:border-sky-400">
              ${
                availableRooms.length === 0
                  ? `<option value="">No rooms available right now</option>`
                  : availableRooms
                      .map(
                        (r) =>
                          `<option value="${r.id}">Room ${r.roomNumber} — ${r.subTier || r.type} (${currency}${Number(r.rate).toLocaleString()} / night)</option>`
                      )
                      .join("")
              }
            </select>
            <p id="selected-room-desc" class="text-[11px] text-sky-300/90 bg-sky-500/10 border border-sky-500/20 rounded-lg p-2.5 mt-2">
              ${availableRooms[0]?.description || ""}
            </p>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Check-In Date</label>
              <input id="gb-in" type="date" value="${today}" required
                class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-400" />
            </div>
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Check-Out Date</label>
              <input id="gb-out" type="date" value="${tomorrow}" required
                class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-400" />
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Special Requests (Optional)</label>
            <input id="gb-notes" type="text" placeholder="Extra pillows, late arrival, etc."
              class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-sm text-white focus:outline-none focus:border-sky-400" />
          </div>

          <button type="submit" ${availableRooms.length === 0 ? "disabled" : ""}
            class="w-full py-2.5 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-semibold text-sm shadow-lg shadow-sky-500/20 transition cursor-pointer">
            Confirm Room Reservation
          </button>
        </form>
      </div>

      <!-- Right Column: Building Elevation + Active Bookings & Billing -->
      <div class="lg:col-span-7 space-y-5">
        <div id="right-building-preview">
          ${buildBuildingPreviewHtml(availableRooms[0], rooms, availableRooms, currency)}
        </div>

        <div class="bg-panel border border-slate-800 rounded-2xl p-6 shadow-xl">
          <h3 class="text-lg font-bold text-white">My Reservations & Billing</h3>
          <p class="text-xs text-slate-400 mt-0.5 mb-5">Track your booking status, contact details on file, and stay charges</p>

          ${
            myBookings.length === 0
              ? `<div class="py-10 px-4 rounded-xl bg-obsidian/60 border border-dashed border-slate-800 text-center">
                  <p class="text-sm font-medium text-slate-300">No active reservations yet</p>
                  <p class="text-xs text-slate-500 mt-1">Fill out the reservation form on the left to book your room.</p>
                </div>`
              : myBookings
                  .map((b) => {
                    const items = folioItems.filter((f) => f.bookingId === b.id && !f.voided);
                    const sub = items.reduce((s, f) => s + Number(f.amount || 0), 0);
                    const total = sub + sub * (taxRate / 100);
                    return `
                      <div class="p-5 rounded-xl bg-obsidian/80 border border-slate-800 mb-4">
                        <div class="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-800">
                          <div>
                            <div class="flex items-center gap-2">
                              <span class="text-base font-bold text-white">Room ${b.roomNumber}</span>
                              <span class="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30 capitalize">
                                ${b.status.replace("_", " ")}
                              </span>
                            </div>
                            <p class="text-xs text-slate-300 mt-1.5">${b.guestName} • ${b.guestPhone || "No phone"} ${b.guestEmail ? `• ${b.guestEmail}` : ""}</p>
                            <p class="text-xs text-slate-400 mt-0.5">Stay: ${b.checkIn} → ${b.checkOut} (${b.nights} night(s))</p>
                            ${b.notes ? `<p class="text-[11px] text-amber-300/90 mt-1">Note: ${b.notes}</p>` : ""}
                          </div>
                          <div class="text-right">
                            <p class="text-[11px] text-slate-400">Estimated Total (incl. ${taxRate}% tax)</p>
                            <p class="text-lg font-bold text-sky-400">${currency}${total.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
                          </div>
                        </div>
                        <div class="mt-3 space-y-1.5">
                          ${
                            items.length === 0
                              ? `<p class="text-xs text-slate-500">Room charges will appear once Front Desk checks you in.</p>`
                              : items
                                  .map(
                                    (i) => `
                                    <div class="flex justify-between text-xs text-slate-300">
                                      <span>${i.description}</span>
                                      <span class="font-mono">${currency}${Number(i.amount).toLocaleString()}</span>
                                    </div>
                                  `
                                  )
                                  .join("")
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

  function bindBuildingEvents() {
    const roomSelect = document.getElementById("gb-room");
    const descPreview = document.getElementById("selected-room-desc");
    const rightPreview = document.getElementById("right-building-preview");

    const updateForRoomId = (id) => {
      const selected = availableRooms.find((r) => r.id === id) || null;
      if (roomSelect && selected) roomSelect.value = selected.id;
      if (descPreview) descPreview.textContent = selected?.description || "";
      if (rightPreview) {
        rightPreview.innerHTML = buildBuildingPreviewHtml(selected, rooms, availableRooms, currency);
        bindBuildingEvents();
      }
    };

    if (roomSelect) {
      roomSelect.onchange = (e) => updateForRoomId(e.target.value);
    }

    rightPreview?.querySelectorAll("[data-select-floor]").forEach((btn) => {
      btn.onclick = () => {
        const floorNum = Number(btn.dataset.selectFloor);
        const match = availableRooms.find(
          (r) => Number(r.floor || String(r.roomNumber)[0]) === floorNum
        );
        if (match) {
          updateForRoomId(match.id);
        } else {
          alert(`All available rooms on Floor ${floorNum} are currently booked or check another floor.`);
        }
      };
    });
  }

  bindBuildingEvents();

  document.getElementById("guest-book-form").onsubmit = async (e) => {
    e.preventDefault();
    const roomId = document.getElementById("gb-room").value;
    const room = rooms.find((r) => r.id === roomId);
    if (!room) return;

    const alreadyTaken = bookings.some(
      (b) => b.roomId === room.id && (b.status === "reserved" || b.status === "checked_in")
    );
    if (alreadyTaken || room.status !== "available") {
      alert(`Sorry, Room ${room.roomNumber} was just booked by another guest. Please select another room.`);
      return;
    }

    const checkIn = document.getElementById("gb-in").value;
    const checkOut = document.getElementById("gb-out").value;
    const nights = Math.max(1, Math.round((new Date(checkOut) - new Date(checkIn)) / 86400000));

    await createRecord("bookings", {
      roomId: room.id,
      roomNumber: room.roomNumber,
      guestName: document.getElementById("gb-name").value.trim(),
      guestUsername: user.username,
      guestPhone: document.getElementById("gb-phone").value.trim(),
      guestEmail: document.getElementById("gb-email").value.trim(),
      notes: document.getElementById("gb-notes").value.trim(),
      checkIn,
      checkOut,
      nights,
      status: "reserved"
    });

    await updateRecord("rooms", room.id, { status: "reserved" });

    alert(`Reservation confirmed for Room ${room.roomNumber} (${room.subTier || room.type})! Front Desk will process your check-in.`);
  };
}
