import { createRecord, updateRecord, deleteRecord } from "../services/db.js";

export function renderReservations(container, state, helpers, params = {}) {
  const { user, rooms, bookings, settings } = state;
  const currency = settings[0]?.currency || "₱";
  const availableRooms = rooms.filter((r) => r.status === "available");

  const today = new Date().toISOString().split("T")[0];
  const tomorrow = new Date(Date.now() + 86400000).toISOString().split("T")[0];

  const activeBookings = [...bookings].filter((b) => b.status !== "checked_out");

  container.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="bg-panel border border-slate-800 rounded-2xl p-5 h-fit">
        <h3 class="text-base font-bold text-white mb-1">New Booking / Check-In</h3>
        <p class="text-xs text-slate-400 mb-4">Checking in automatically creates the guest's room folio.</p>

        <form id="new-booking-form" class="space-y-3.5">
          <div>
            <label class="block text-xs text-slate-400 mb-1">Guest Full Name</label>
            <input id="bk-guest" type="text" required placeholder="Juan Dela Cruz"
              class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
          </div>

          <div>
            <label class="block text-xs text-slate-400 mb-1">Contact Number</label>
            <input id="bk-phone" type="text" required placeholder="0917-000-0000"
              class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
          </div>

          <div>
            <label class="block text-xs text-slate-400 mb-1">Select Clean Room</label>
            <select id="bk-room" required class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white">
              ${
                availableRooms.length === 0
                  ? `<option value="">No clean rooms available</option>`
                  : availableRooms
                      .map(
                        (r) =>
                          `<option value="${r.id}" ${
                            params.preselectRoomId === r.id ? "selected" : ""
                          }>Room ${r.roomNumber} — ${r.type} (${currency}${Number(r.rate).toLocaleString()}/night)</option>`
                      )
                      .join("")
              }
            </select>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-xs text-slate-400 mb-1">Check-In</label>
              <input id="bk-checkin" type="date" value="${today}" required
                class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white" />
            </div>
            <div>
              <label class="block text-xs text-slate-400 mb-1">Check-Out</label>
              <input id="bk-checkout" type="date" value="${tomorrow}" required
                class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white" />
            </div>
          </div>

          <div>
            <label class="block text-xs text-slate-400 mb-1">Booking Action</label>
            <select id="bk-status" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white">
              <option value="checked_in">Immediate Walk-In Check-In</option>
              <option value="reserved">Advance Reservation (Hold)</option>
            </select>
          </div>

          <button type="submit" ${availableRooms.length === 0 ? "disabled" : ""}
            class="w-full py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-semibold text-sm transition">
            Confirm Booking
          </button>
        </form>
      </div>

      <div class="lg:col-span-2 bg-panel border border-slate-800 rounded-2xl p-5">
        <div class="flex items-center justify-between mb-4">
          <div>
            <h3 class="text-base font-bold text-white">Active Bookings & In-House Guests</h3>
            <p class="text-xs text-slate-400">Manage arrivals, room transfers, or cancellations</p>
          </div>
          <span class="text-xs px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300">
            ${activeBookings.length} Active
          </span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                <th class="py-2.5 px-3">Room</th>
                <th class="py-2.5 px-3">Guest</th>
                <th class="py-2.5 px-3">Stay Dates</th>
                <th class="py-2.5 px-3">Status</th>
                <th class="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/70 text-sm">
              ${
                activeBookings.length === 0
                  ? `<tr><td colspan="5" class="py-8 text-center text-slate-500 text-xs">No active reservations or checked-in guests.</td></tr>`
                  : activeBookings
                      .map(
                        (b) => `
                        <tr class="hover:bg-slate-800/30">
                          <td class="py-3 px-3 font-bold text-white">Room ${b.roomNumber}</td>
                          <td class="py-3 px-3">
                            <div class="font-medium text-slate-200">${b.guestName}</div>
                            <div class="text-xs text-slate-400">${b.guestPhone || ""}</div>
                          </td>
                          <td class="py-3 px-3 text-xs text-slate-300">
                            ${b.checkIn} → ${b.checkOut} <span class="text-slate-400">(${b.nights}n)</span>
                          </td>
                          <td class="py-3 px-3">
                            <span class="text-xs px-2 py-0.5 rounded-md border ${
                              b.status === "checked_in"
                                ? "bg-sky-500/15 text-sky-300 border-sky-500/30"
                                : "bg-indigo-500/15 text-indigo-300 border-indigo-500/30"
                            }">
                              ${b.status === "checked_in" ? "Checked In" : "Reserved"}
                            </span>
                          </td>
                          <td class="py-3 px-3 text-right space-x-1.5">
                            ${
                              b.status === "reserved"
                                ? `<button data-bk-action="checkin" data-id="${b.id}"
                                    class="px-2.5 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-xs font-medium">
                                    Check In
                                  </button>`
                                : `<button data-bk-action="folio" data-id="${b.id}"
                                    class="px-2.5 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 text-xs font-medium">
                                    Billing Folio
                                  </button>`
                            }
                            <button data-bk-action="cancel" data-id="${b.id}"
                              class="px-2.5 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-medium">
                              Cancel
                            </button>
                          </td>
                        </tr>
                      `
                      )
                      .join("")
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const form = document.getElementById("new-booking-form");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const guestName = document.getElementById("bk-guest").value.trim();
    const guestPhone = document.getElementById("bk-phone").value.trim();
    const roomId = document.getElementById("bk-room").value;
    const checkIn = document.getElementById("bk-checkin").value;
    const checkOut = document.getElementById("bk-checkout").value;
    const status = document.getElementById("bk-status").value;

    const room = rooms.find((r) => r.id === roomId);
    if (!room) return;

    const diffMs = new Date(checkOut) - new Date(checkIn);
    const nights = Math.max(1, Math.round(diffMs / 86400000));

    const booking = await createRecord("bookings", {
      roomId: room.id,
      roomNumber: room.roomNumber,
      guestName,
      guestPhone,
      checkIn,
      checkOut,
      nights,
      status
    });

    if (status === "checked_in") {
      await updateRecord("rooms", room.id, { status: "occupied" });
      await createRecord("folio_items", {
        bookingId: booking.id,
        roomNumber: room.roomNumber,
        description: `${room.type} Room (${nights} Night${nights > 1 ? "s" : ""} @ ${currency}${Number(room.rate).toLocaleString()})`,
        amount: nights * Number(room.rate),
        category: "room_charge",
        addedBy: user.name,
        voided: false,
        createdAt: new Date().toISOString()
      });
    }

    form.reset();
  };

  container.onclick = async (e) => {
    const btn = e.target.closest("button[data-bk-action]");
    if (!btn) return;

    const action = btn.dataset.bkAction;
    const booking = bookings.find((b) => b.id === btn.dataset.id);
    if (!booking) return;

    if (action === "checkin") {
      const room = rooms.find((r) => r.id === booking.roomId);
      await updateRecord("bookings", booking.id, { status: "checked_in" });
      if (room) {
        await updateRecord("rooms", room.id, { status: "occupied" });
        await createRecord("folio_items", {
          bookingId: booking.id,
          roomNumber: room.roomNumber,
          description: `${room.type} Room (${booking.nights} Night${booking.nights > 1 ? "s" : ""} @ ${currency}${Number(room.rate).toLocaleString()})`,
          amount: booking.nights * Number(room.rate),
          category: "room_charge",
          addedBy: user.name,
          voided: false,
          createdAt: new Date().toISOString()
        });
      }
    } else if (action === "folio") {
      helpers.navigateTo("billingPos", { selectedBookingId: booking.id });
    } else if (action === "cancel") {
      if (booking.status === "checked_in") {
        await updateRecord("rooms", booking.roomId, { status: "dirty" });
      }
      await deleteRecord("bookings", booking.id);
    }
  };
}
