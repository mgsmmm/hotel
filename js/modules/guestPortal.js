import { createRecord, updateRecord } from "../services/db.js";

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
      <!-- Guest Room Reservation Form -->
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

      <!-- Guest Active Bookings & Billing -->
      <div class="lg:col-span-7 space-y-5">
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

  // Update description preview whenever the guest selects a different room
  const roomSelect = document.getElementById("gb-room");
  const descPreview = document.getElementById("selected-room-desc");
  if (roomSelect && descPreview) {
    roomSelect.onchange = () => {
      const selected = availableRooms.find((r) => r.id === roomSelect.value);
      descPreview.textContent = selected?.description || "";
    };
  }

  document.getElementById("guest-book-form").onsubmit = async (e) => {
    e.preventDefault();
    const roomId = document.getElementById("gb-room").value;
    const room = rooms.find((r) => r.id === roomId);
    if (!room) return;

    // Double-check against live state to prevent race-condition double bookings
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
