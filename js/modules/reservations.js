import { createRecord, updateRecord, deleteRecord } from "../services/db.js";

export function renderReservations(container, state, helpers) {
  const { user, rooms, bookings, settings } = state;
  const currency = settings[0]?.currency || "₱";

  const activeBookedRoomIds = new Set(
    bookings
      .filter((b) => b.status === "reserved" || b.status === "checked_in")
      .map((b) => b.roomId)
  );

  const availableRooms = [...rooms]
    .filter((r) => r.status === "available" && !activeBookedRoomIds.has(r.id))
    .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber));

  const today = new Date().toISOString().split("T")[0];
  const tomorrow = new Date(Date.now() + 86400000).toISOString().split("T")[0];

  container.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="bg-panel border border-slate-800 rounded-2xl p-5 h-fit">
        <h3 class="text-base font-bold text-white mb-1">New Reservation</h3>
        <p class="text-xs text-slate-400 mb-4">Book a room or pre-assign an arrival</p>

        <form id="res-form" class="space-y-3.5">
          <div>
            <label class="block text-xs text-slate-400 mb-1">Guest Full Name</label>
            <input id="res-guest" required placeholder="Full Name" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
          </div>
          <div>
            <label class="block text-xs text-slate-400 mb-1">Contact Number</label>
            <input id="res-phone" required placeholder="0917-000-0000" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
          </div>
          <div>
            <label class="block text-xs text-slate-400 mb-1">Assign Room (${availableRooms.length} available)</label>
            <select id="res-room" required class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white">
              ${
                availableRooms.length === 0
                  ? `<option value="">No available rooms</option>`
                  : availableRooms
                      .map(
                        (r) =>
                          `<option value="${r.id}">Room ${r.roomNumber} — ${r.subTier || r.type} (${currency}${Number(r.rate).toLocaleString()}/night)</option>`
                      )
                      .join("")
              }
            </select>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-xs text-slate-400 mb-1">Check-In</label>
              <input id="res-in" type="date" value="${today}" required class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white" />
            </div>
            <div>
              <label class="block text-xs text-slate-400 mb-1">Check-Out</label>
              <input id="res-out" type="date" value="${tomorrow}" required class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white" />
            </div>
          </div>
          <button type="submit" ${availableRooms.length === 0 ? "disabled" : ""}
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
                <th class="pb-3">Stay Dates</th>
                <th class="pb-3">Status</th>
                <th class="pb-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/70">
              ${
                bookings.filter((b) => b.status !== "checked_out").length === 0
                  ? `<tr><td colspan="5" class="py-8 text-center text-slate-500">No active or upcoming bookings right now.</td></tr>`
                  : bookings
                      .filter((b) => b.status !== "checked_out")
                      .map(
                        (b) => `
                        <tr>
                          <td class="py-3 font-bold text-white">Room ${b.roomNumber}</td>
                          <td class="py-3">
                            <p class="text-slate-200 font-medium">${b.guestName}</p>
                            <p class="text-slate-500">${b.guestPhone || ""}</p>
                          </td>
                          <td class="py-3 text-slate-300">${b.checkIn} → ${b.checkOut}</td>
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

  document.getElementById("res-form").onsubmit = async (e) => {
    e.preventDefault();
    const room = rooms.find((r) => r.id === document.getElementById("res-room").value);
    if (!room) return;

    const alreadyTaken = bookings.some(
      (b) => b.roomId === room.id && (b.status === "reserved" || b.status === "checked_in")
    );
    if (alreadyTaken || room.status !== "available") {
      alert(`Room ${room.roomNumber} is already reserved or occupied.`);
      return;
    }

    const checkIn = document.getElementById("res-in").value;
    const checkOut = document.getElementById("res-out").value;
    const nights = Math.max(1, Math.round((new Date(checkOut) - new Date(checkIn)) / 86400000));

    await createRecord("bookings", {
      roomId: room.id,
      roomNumber: room.roomNumber,
      guestName: document.getElementById("res-guest").value.trim(),
      guestPhone: document.getElementById("res-phone").value.trim(),
      checkIn,
      checkOut,
      nights,
      status: "reserved"
    });

    await updateRecord("rooms", room.id, { status: "reserved" });
  };

  container.querySelectorAll("[data-checkin-b]").forEach((btn) => {
    btn.onclick = async () => {
      const b = bookings.find((x) => x.id === btn.dataset.checkinB);
      if (!b) return;
      const room = rooms.find((r) => r.id === b.roomId);
      await updateRecord("bookings", b.id, { status: "checked_in" });
      if (room) {
        await updateRecord("rooms", room.id, { status: "occupied", rush: false });
        await createRecord("folio_items", {
          bookingId: b.id,
          roomNumber: b.roomNumber,
          description: `Room Charge (${b.nights} Night(s) @ ${currency}${Number(room.rate).toLocaleString()})`,
          amount: b.nights * Number(room.rate),
          category: "room_charge",
          addedBy: user.name,
          voided: false,
          createdAt: new Date().toISOString()
        });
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
