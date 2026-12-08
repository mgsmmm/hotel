import { createRecord } from "../services/db.js";

export function renderGuestPortal(container, state) {
  const { user, rooms, bookings, folioItems, settings } = state;
  const currency = settings[0]?.currency || "₱";
  const taxRate = Number(settings[0]?.taxRate ?? 12);

  const availableRooms = rooms.filter((r) => r.status === "available");
  const myBookings = bookings.filter(
    (b) =>
      b.status !== "checked_out" &&
      (b.guestUsername === user.username || b.guestName.toLowerCase().includes(user.name.toLowerCase()))
  );

  const today = new Date().toISOString().split("T")[0];
  const tomorrow = new Date(Date.now() + 86400000).toISOString().split("T")[0];

  container.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <!-- Self-Service Room Reservation -->
      <div class="bg-panel border border-slate-800 rounded-2xl p-5 h-fit">
        <span class="text-[11px] px-2.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
          Guest Self-Service
        </span>
        <h3 class="text-base font-bold text-white mt-2 mb-1">Book a Room</h3>
        <p class="text-xs text-slate-400 mb-4">Reserve an available room directly with Front Desk.</p>

        <form id="guest-book-form" class="space-y-3.5">
          <div>
            <label class="block text-xs text-slate-400 mb-1">Guest Full Name</label>
            <input id="gb-name" type="text" required value="${user.name}"
              class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
          </div>

          <div>
            <label class="block text-xs text-slate-400 mb-1">Contact Number</label>
            <input id="gb-phone" type="text" required placeholder="0917-000-0000"
              class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
          </div>

          <div>
            <label class="block text-xs text-slate-400 mb-1">Choose Room</label>
            <select id="gb-room" required class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white">
              ${
                availableRooms.length === 0
                  ? `<option value="">No rooms available right now</option>`
                  : availableRooms
                      .map(
                        (r) =>
                          `<option value="${r.id}">Room ${r.roomNumber} — ${r.type} (${currency}${Number(r.rate).toLocaleString()}/night)</option>`
                      )
                      .join("")
              }
            </select>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-xs text-slate-400 mb-1">Check-In</label>
              <input id="gb-in" type="date" value="${today}" required
                class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white" />
            </div>
            <div>
              <label class="block text-xs text-slate-400 mb-1">Check-Out</label>
              <input id="gb-out" type="date" value="${tomorrow}" required
                class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white" />
            </div>
          </div>

          <button type="submit" ${availableRooms.length === 0 ? "disabled" : ""}
            class="w-full py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-semibold text-sm transition">
            Submit Reservation
          </button>
        </form>
      </div>

      <!-- My Bookings & Current Folio -->
      <div class="lg:col-span-2 space-y-5">
        <div class="bg-panel border border-slate-800 rounded-2xl p-5">
          <h3 class="text-base font-bold text-white mb-1">My Active Reservations & Stay</h3>
          <p class="text-xs text-slate-400 mb-4">View your room assignment and live running charges</p>

          ${
            myBookings.length === 0
              ? `<div class="py-10 text-center text-xs text-slate-500">You have no active bookings yet. Use the form on the left to reserve a room.</div>`
              : myBookings
                  .map((b) => {
                    const items = folioItems.filter((f) => f.bookingId === b.id && !f.voided);
                    const sub = items.reduce((s, f) => s + Number(f.amount || 0), 0);
                    const total = sub + sub * (taxRate / 100);
                    return `
                      <div class="p-4 rounded-xl bg-obsidian/70 border border-slate-800 mb-3">
                        <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
                          <div>
                            <span class="text-base font-bold text-white">Room ${b.roomNumber}</span>
                            <span class="ml-2 text-xs px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 capitalize">
                              ${b.status.replace("_", " ")}
                            </span>
                            <p class="text-xs text-slate-400 mt-1">${b.checkIn} → ${b.checkOut} (${b.nights} night(s))</p>
                          </div>
                          <div class="text-right">
                            <p class="text-[11px] text-slate-400">Estimated Total (incl. ${taxRate}% tax)</p>
                            <p class="text-lg font-bold text-sky-400">${currency}${total.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
                          </div>
                        </div>
                        <div class="mt-3 space-y-1">
                          ${
                            items.length === 0
                              ? `<p class="text-xs text-slate-500">Room charges will post upon Front Desk check-in.</p>`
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

  document.getElementById("guest-book-form").onsubmit = async (e) => {
    e.preventDefault();
    const roomId = document.getElementById("gb-room").value;
    const room = rooms.find((r) => r.id === roomId);
    if (!room) return;

    const checkIn = document.getElementById("gb-in").value;
    const checkOut = document.getElementById("gb-out").value;
    const nights = Math.max(1, Math.round((new Date(checkOut) - new Date(checkIn)) / 86400000));

    await createRecord("bookings", {
      roomId: room.id,
      roomNumber: room.roomNumber,
      guestName: document.getElementById("gb-name").value.trim(),
      guestUsername: user.username,
      guestPhone: document.getElementById("gb-phone").value.trim(),
      checkIn,
      checkOut,
      nights,
      status: "reserved"
    });

    alert(`Reservation submitted for Room ${room.roomNumber}! Front Desk will check you in upon arrival.`);
  };
}
