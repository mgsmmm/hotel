import { createRecord, updateRecord } from "../services/db.js";

const ROOM_PREVIEWS = {
  "Standard Room": {
    tierLevel: 1,
    image: "https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=1000&q=80",
    gradientFallback: "from-slate-800 via-slate-900 to-zinc-950",
    frameClass: "ring-1 ring-slate-700/80",
    badge: "Tier 1 • Cozy Essentials",
    specs: "1 Queen Bed • Up to 2 Guests • 24 sqm",
    amenities: ["Free Wi-Fi", "Smart TV", "Air Conditioning", "En-suite Shower"]
  },
  "Superior Room": {
    tierLevel: 2,
    image: "https://images.unsplash.com/photo-1618773928121-c32242e63f39?auto=format&fit=crop&w=1000&q=80",
    gradientFallback: "from-sky-950 via-slate-900 to-slate-950",
    frameClass: "ring-1 ring-sky-500/25",
    badge: "Tier 2 • Refined Comfort",
    specs: "1 King or 2 Twin Beds • Up to 2 Guests • 28 sqm",
    amenities: ["City View", "Mini Fridge", "Coffee & Tea Set", "Work Desk"]
  },
  "Deluxe Room": {
    tierLevel: 3,
    image: "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1000&q=80",
    gradientFallback: "from-cyan-950 via-slate-900 to-indigo-950",
    frameClass: "ring-1 ring-cyan-400/35 shadow-lg shadow-cyan-950/40",
    badge: "Tier 3 • Elevated Views",
    specs: "1 King Bed • Up to 2 Guests • 34 sqm",
    amenities: ["Panoramic Window", "Rain Shower", "Plush Bathrobes", "Espresso Machine"]
  },
  "Executive / Club Room": {
    tierLevel: 4,
    image: "https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1000&q=80",
    gradientFallback: "from-indigo-950 via-slate-900 to-amber-950/60",
    frameClass: "ring-1 ring-indigo-400/40 shadow-lg shadow-indigo-950/50",
    badge: "Tier 4 • Club Lounge Privileges",
    specs: "1 King Bed • Up to 2 Guests • 40 sqm",
    amenities: ["Executive Lounge", "Free Breakfast", "Evening Cocktails", "Dedicated Workspace"]
  },
  "Family Room": {
    tierLevel: 5,
    image: "https://images.unsplash.com/photo-1596394516093-501ba68a0ba6?auto=format&fit=crop&w=1000&q=80",
    gradientFallback: "from-teal-950 via-slate-900 to-sky-950",
    frameClass: "ring-1 ring-teal-400/45 shadow-xl shadow-teal-950/40",
    badge: "Tier 5 • Generous Family Space",
    specs: "2 Queen Beds • Up to 4 Guests • 46 sqm",
    amenities: ["2 Queen Beds", "Kid-Friendly Space", "Large Smart TV", "Mini Bar"]
  },
  "Junior Suite / Studio": {
    tierLevel: 6,
    image: "https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&w=1000&q=80",
    gradientFallback: "from-amber-950/80 via-slate-900 to-stone-950",
    frameClass: "ring-1 ring-amber-400/45 shadow-xl shadow-amber-950/40",
    badge: "Tier 6 • Lounge & Kitchenette",
    specs: "1 King Bed + Sofa Lounge • Up to 3 Guests • 54 sqm",
    amenities: ["Sitting Lounge", "Compact Kitchenette", "Soaking Tub", "Smart Lighting"]
  },
  "One-Bedroom Suite": {
    tierLevel: 7,
    image: "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1100&q=80",
    gradientFallback: "from-amber-900/70 via-neutral-900 to-sky-950",
    frameClass: "ring-1 ring-amber-300/55 shadow-xl shadow-amber-900/40",
    badge: "Tier 7 • Private Living & Bedroom",
    specs: "1 King Bedroom + Living Area • Up to 3 Guests • 68 sqm",
    amenities: ["Private Living Room", "Dining Nook", "Walk-In Closet", "Bathtub & Rain Shower"]
  },
  "Executive Suite": {
    tierLevel: 8,
    image: "https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1200&q=80",
    gradientFallback: "from-yellow-900/60 via-slate-900 to-amber-950",
    frameClass: "ring-2 ring-amber-400/60 shadow-2xl shadow-amber-900/50",
    badge: "Tier 8 • Signature Corner Suite",
    specs: "1 King Bedroom + Conference Lounge • Up to 4 Guests • 85 sqm",
    amenities: ["Corner Skyline View", "Club Lounge Access", "Guest Powder Room", "Bar Counter"]
  },
  "Presidential Suite": {
    tierLevel: 9,
    image: "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=80",
    gradientFallback: "from-amber-700/50 via-stone-900 to-amber-950",
    frameClass: "ring-2 ring-amber-300/80 shadow-2xl shadow-amber-500/20",
    badge: "Tier 9 • Flagship Presidential Residence",
    specs: "Master King + Private Dining & Lounge • Up to 4 Guests • 130 sqm",
    amenities: ["360° City Panorama", "Private Dining Room", "Jacuzzi Tub", "24/7 Butler Service"]
  }
};

function getRoomPreview(room) {
  if (!room) {
    return {
      tierLevel: 1,
      image: ROOM_PREVIEWS["Standard Room"].image,
      gradientFallback: ROOM_PREVIEWS["Standard Room"].gradientFallback,
      frameClass: ROOM_PREVIEWS["Standard Room"].frameClass,
      badge: "Unavailable",
      specs: "No rooms currently open",
      amenities: []
    };
  }
  return (
    ROOM_PREVIEWS[room.subTier] ||
    ROOM_PREVIEWS[room.type] ||
    ROOM_PREVIEWS["Standard Room"]
  );
}

function renderTierStars(level) {
  const count = Math.min(5, Math.max(1, Math.ceil(level / 2)));
  return `<span class="text-amber-300 tracking-wider text-xs" title="Tier ${level} of 9">${"★".repeat(count)}${"☆".repeat(5 - count)}</span>`;
}

function buildRightPreviewCardHtml(room, currency) {
  if (!room) {
    return `
      <div class="bg-panel border border-slate-800 rounded-2xl p-5 shadow-xl">
        <h3 class="text-base font-bold text-white">Room Category Preview</h3>
        <p class="text-xs text-slate-400 mt-1">No rooms available to preview right now.</p>
      </div>
    `;
  }

  const preview = getRoomPreview(room);
  const title = room.subTier || room.type;
  const imgHeightClass =
    preview.tierLevel >= 8 ? "min-h-[250px]" : preview.tierLevel >= 6 ? "min-h-[225px]" : "min-h-[195px]";
  const zoomClass = `scale-[${(1 + (preview.tierLevel - 1) * 0.012).toFixed(3)}]`;

  return `
    <div class="bg-panel border border-slate-800 rounded-2xl overflow-hidden shadow-xl ${preview.frameClass} transition-all duration-300">
      <div class="grid grid-cols-1 md:grid-cols-12">
        <div class="md:col-span-6 relative ${imgHeightClass} overflow-hidden bg-slate-900 group">
          <img
            src="${preview.image}"
            alt="${title} interior"
            onerror="this.style.display='none'; this.nextElementSibling.classList.remove('hidden');"
            class="h-full w-full object-cover ${zoomClass} group-hover:scale-105 transition duration-500"
          />
          <div class="hidden h-full w-full bg-gradient-to-br ${preview.gradientFallback} flex items-center justify-center p-4 text-center">
            <div>
              <p class="text-sm font-bold text-white">${title}</p>
              <p class="text-[11px] text-sky-300 mt-0.5">${preview.specs}</p>
            </div>
          </div>

          <div class="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/15 to-transparent"></div>

          <span class="absolute top-3 left-3 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-950/80 text-amber-200 border border-amber-400/35 backdrop-blur-sm">
            ${preview.badge}
          </span>

          <div class="absolute bottom-2.5 left-3 right-3 flex items-center justify-between">
            ${renderTierStars(preview.tierLevel)}
            <span class="text-[10px] font-medium text-slate-200 bg-slate-950/75 px-2 py-0.5 rounded">
              Floor ${room.floor || String(room.roomNumber)[0]}
            </span>
          </div>
        </div>

        <div class="md:col-span-6 p-5 flex flex-col justify-between gap-3 bg-gradient-to-b from-panel to-obsidian/40">
          <div>
            <div class="flex items-start justify-between gap-2">
              <div>
                <p class="text-[11px] font-semibold uppercase tracking-wider text-sky-400">Room Showcase</p>
                <h3 class="text-base font-bold text-white mt-0.5">Room ${room.roomNumber} — ${title}</h3>
              </div>
              <span class="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/35 text-xs font-bold text-amber-300 shrink-0">
                ${currency}${Number(room.rate).toLocaleString()} / night
              </span>
            </div>

            <p class="text-xs text-slate-400 mt-1.5 font-medium">${preview.specs}</p>
            <p class="text-xs text-slate-300 mt-2 leading-relaxed">${room.description || ""}</p>
          </div>

          <div class="flex flex-wrap gap-1.5 pt-2 border-t border-slate-800/80">
            ${preview.amenities
              .map(
                (item) =>
                  `<span class="px-2.5 py-0.5 rounded-md bg-obsidian border border-slate-700/80 text-[10px] font-medium text-sky-200">${item}</span>`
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
        <p class="text-xs text-slate-400 mt-0.5 mb-5">Select your preferred room tier and enter your contact details.</p>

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

      <!-- Right Column: Tier-Escalating Room Showcase + Active Bookings & Billing -->
      <div class="lg:col-span-7 space-y-5">
        <div id="right-room-preview">
          ${buildRightPreviewCardHtml(availableRooms[0], currency)}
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

  const roomSelect = document.getElementById("gb-room");
  const descPreview = document.getElementById("selected-room-desc");
  const rightPreview = document.getElementById("right-room-preview");

  if (roomSelect) {
    roomSelect.onchange = () => {
      const selected = availableRooms.find((r) => r.id === roomSelect.value);
      if (descPreview) descPreview.textContent = selected?.description || "";
      if (rightPreview) rightPreview.innerHTML = buildRightPreviewCardHtml(selected, currency);
    };
  }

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
