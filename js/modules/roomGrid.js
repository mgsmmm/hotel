import { createRecord, updateRecord } from "../services/db.js";

export function renderRoomGrid(container, state, helpers) {
  const { user, rooms, bookings, settings } = state;
  const currency = settings[0]?.currency || "₱";
  const canCheckInOut = ["admin", "front_desk"].includes(user.role);
  const canClean = ["admin", "housekeeping"].includes(user.role);

  const badge = {
    available: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    occupied: "bg-sky-500/15 text-sky-300 border-sky-500/30",
    dirty: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    maintenance: "bg-rose-500/15 text-rose-300 border-rose-500/30"
  };

  const counts = {
    available: rooms.filter((r) => r.status === "available").length,
    occupied: rooms.filter((r) => r.status === "occupied").length,
    dirty: rooms.filter((r) => r.status === "dirty").length,
    maintenance: rooms.filter((r) => r.status === "maintenance").length
  };

  container.innerHTML = `
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      <div class="bg-panel border border-slate-800 rounded-xl p-4">
        <p class="text-xs text-slate-400">Available</p>
        <p class="text-2xl font-bold text-emerald-400 mt-1">${counts.available}</p>
      </div>
      <div class="bg-panel border border-slate-800 rounded-xl p-4">
        <p class="text-xs text-slate-400">Occupied</p>
        <p class="text-2xl font-bold text-sky-400 mt-1">${counts.occupied}</p>
      </div>
      <div class="bg-panel border border-slate-800 rounded-xl p-4">
        <p class="text-xs text-slate-400">Dirty / Needs Clean</p>
        <p class="text-2xl font-bold text-amber-400 mt-1">${counts.dirty}</p>
      </div>
      <div class="bg-panel border border-slate-800 rounded-xl p-4">
        <p class="text-xs text-slate-400">Maintenance</p>
        <p class="text-2xl font-bold text-rose-400 mt-1">${counts.maintenance}</p>
      </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      ${[...rooms]
        .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber))
        .map((room) => {
          const activeBooking = bookings.find(
            (b) => b.roomId === room.id && b.status === "checked_in"
          );
          return `
            <div class="bg-panel border ${room.rush ? "border-rose-500/60" : "border-slate-800"} rounded-2xl p-5 flex flex-col justify-between">
              <div>
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <span class="text-xl font-bold text-white">Room ${room.roomNumber}</span>
                    <span class="ml-2 text-xs text-slate-400">${room.type}</span>
                  </div>
                  <span class="text-[11px] font-medium px-2.5 py-0.5 rounded-full border capitalize ${badge[room.status] || ""}">
                    ${room.status}
                  </span>
                </div>
                <p class="text-xs text-slate-400 mt-1">${currency}${Number(room.rate).toLocaleString()} / night</p>
                ${room.rush ? `<span class="inline-block mt-2 text-[10px] font-semibold px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40">RUSH PRIORITY</span>` : ""}
                <div class="mt-4 pt-3 border-t border-slate-800/80 text-xs">
                  ${
                    activeBooking
                      ? `<p class="text-slate-200 font-medium">Guest: ${activeBooking.guestName}</p>
                         <p class="text-slate-400 mt-0.5">Check-out: ${activeBooking.checkOut}</p>`
                      : `<p class="text-slate-500">No active guest checked in</p>`
                  }
                </div>
              </div>

              <div class="mt-5 pt-3 border-t border-slate-800 flex flex-wrap gap-2">
                ${
                  canCheckInOut && room.status === "available"
                    ? `<button data-checkin="${room.id}" class="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs cursor-pointer">Walk-In Check-In</button>`
                    : ""
                }
                ${
                  canCheckInOut && room.status === "occupied" && activeBooking
                    ? `<button data-folio="${activeBooking.id}" class="px-3 py-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/40 text-indigo-300 font-medium text-xs cursor-pointer">Open Folio / Check-Out</button>`
                    : ""
                }
                ${
                  canClean && (room.status === "dirty" || room.status === "maintenance")
                    ? `<button data-clean="${room.id}" class="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 font-medium text-xs cursor-pointer">Mark Clean & Available</button>`
                    : ""
                }
                ${
                  canCheckInOut && room.status === "dirty" && !room.rush
                    ? `<button data-rush="${room.id}" class="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs cursor-pointer">Request Rush</button>`
                    : ""
                }
              </div>
            </div>
          `;
        })
        .join("")}
    </div>
  `;

  container.querySelectorAll("[data-checkin]").forEach((btn) => {
    btn.onclick = () => {
      const room = rooms.find((r) => r.id === btn.dataset.checkin);
      const today = new Date().toISOString().split("T")[0];
      const tomorrow = new Date(Date.now() + 86400000).toISOString().split("T")[0];

      helpers.openModal(`
        <h3 class="text-lg font-bold text-white mb-1">Walk-In Check-In — Room ${room.roomNumber}</h3>
        <p class="text-xs text-slate-400 mb-4">${room.type} • ${currency}${Number(room.rate).toLocaleString()}/night</p>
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
              <input id="wi-out" type="date" value="${tomorrow}" required class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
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
    btn.onclick = () => updateRecord("rooms", btn.dataset.clean, { status: "available", rush: false });
  });

  container.querySelectorAll("[data-rush]").forEach((btn) => {
    btn.onclick = () => updateRecord("rooms", btn.dataset.rush, { rush: true });
  });
}
