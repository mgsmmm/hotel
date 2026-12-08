import { canPerformAction } from "../config/permissions.js";
import { updateRecord, createRecord } from "../services/db.js";

const STATUS_STYLES = {
  available: {
    badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    border: "border-slate-800 hover:border-emerald-500/40",
    label: "Available"
  },
  occupied: {
    badge: "bg-sky-500/15 text-sky-300 border-sky-500/30",
    border: "border-sky-500/30 hover:border-sky-400/50",
    label: "Occupied"
  },
  dirty: {
    badge: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    border: "border-amber-500/30 hover:border-amber-400/50",
    label: "Dirty / Turnover"
  },
  maintenance: {
    badge: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    border: "border-rose-500/30 hover:border-rose-400/50",
    label: "Maintenance"
  }
};

export function renderRoomGrid(container, state, helpers) {
  const { user, rooms, bookings, folioItems, settings } = state;
  const currency = settings[0]?.currency || "₱";
  const canCheckInOut = canPerformAction(user.role, "roomGrid", "checkInOut");
  const canUpdateClean = canPerformAction(user.role, "roomGrid", "updateCleanStatus");
  const canSeeBilling = canPerformAction(user.role, "billingPos", "settleBill");

  const counts = {
    total: rooms.length,
    available: rooms.filter((r) => r.status === "available").length,
    occupied: rooms.filter((r) => r.status === "occupied").length,
    dirty: rooms.filter((r) => r.status === "dirty").length,
    maintenance: rooms.filter((r) => r.status === "maintenance").length
  };

  const sortedRooms = [...rooms].sort((a, b) =>
    String(a.roomNumber).localeCompare(String(b.roomNumber), undefined, { numeric: true })
  );

  container.innerHTML = `
    <div class="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-6">
      <div class="bg-panel border border-slate-800 rounded-xl p-3.5">
        <p class="text-xs text-slate-400">Total Rooms</p>
        <p class="text-2xl font-bold text-white mt-0.5">${counts.total}</p>
      </div>
      <div class="bg-panel border border-emerald-500/20 rounded-xl p-3.5">
        <p class="text-xs text-emerald-400">Available</p>
        <p class="text-2xl font-bold text-emerald-300 mt-0.5">${counts.available}</p>
      </div>
      <div class="bg-panel border border-sky-500/20 rounded-xl p-3.5">
        <p class="text-xs text-sky-400">Occupied</p>
        <p class="text-2xl font-bold text-sky-300 mt-0.5">${counts.occupied}</p>
      </div>
      <div class="bg-panel border border-amber-500/20 rounded-xl p-3.5">
        <p class="text-xs text-amber-400">Dirty / Needs Clean</p>
        <p class="text-2xl font-bold text-amber-300 mt-0.5">${counts.dirty}</p>
      </div>
      <div class="bg-panel border border-rose-500/20 rounded-xl p-3.5 col-span-2 sm:col-span-1">
        <p class="text-xs text-rose-400">Maintenance</p>
        <p class="text-2xl font-bold text-rose-300 mt-0.5">${counts.maintenance}</p>
      </div>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      ${sortedRooms
        .map((room) => {
          const style = STATUS_STYLES[room.status] || STATUS_STYLES.available;
          const activeBooking = bookings.find(
            (b) => b.roomId === room.id && b.status === "checked_in"
          );

          const roomTotal = activeBooking
            ? folioItems
                .filter((f) => f.bookingId === activeBooking.id && !f.voided)
                .reduce((sum, f) => sum + Number(f.amount || 0), 0)
            : 0;

          return `
            <div class="bg-panel border ${style.border} rounded-2xl p-5 flex flex-col justify-between transition shadow-lg">
              <div>
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <div class="flex items-center gap-2">
                      <span class="text-xl font-bold text-white">Room ${room.roomNumber}</span>
                      ${
                        room.rush
                          ? `<span class="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40">Rush</span>`
                          : ""
                      }
                    </div>
                    <p class="text-xs text-slate-400 mt-0.5">${room.type} • ${currency}${Number(room.rate).toLocaleString()}/night</p>
                  </div>
                  <span class="text-xs font-medium px-2.5 py-1 rounded-lg border ${style.badge}">
                    ${style.label}
                  </span>
                </div>

                <div class="mt-4 pt-3.5 border-t border-slate-800/80 min-h-[64px]">
                  ${
                    activeBooking
                      ? `
                        <p class="text-sm font-medium text-slate-200">${activeBooking.guestName}</p>
                        <p class="text-xs text-slate-400 mt-0.5">Out: ${activeBooking.checkOut} (${activeBooking.nights}n)</p>
                        ${
                          canSeeBilling
                            ? `<p class="text-xs font-semibold text-sky-400 mt-1.5">Current Folio: ${currency}${roomTotal.toLocaleString()}</p>`
                            : ""
                        }
                      `
                      : `
                        <p class="text-xs text-slate-500 italic">No active guest checked in</p>
                        ${
                          room.assignedTo
                            ? `<p class="text-xs text-slate-400 mt-1">Assigned HK: <span class="text-slate-200">${room.assignedTo}</span></p>`
                            : ""
                        }
                      `
                  }
                </div>
              </div>

              <div class="mt-4 pt-3 border-t border-slate-800 flex flex-wrap gap-2">
                ${
                  canCheckInOut && room.status === "available"
                    ? `<button data-action="quick-checkin" data-room-id="${room.id}"
                        class="flex-1 py-2 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition">
                        Quick Check-In
                      </button>`
                    : ""
                }

                ${
                  canCheckInOut && room.status === "occupied" && activeBooking
                    ? `<button data-action="open-folio" data-booking-id="${activeBooking.id}"
                        class="flex-1 py-2 px-3 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/40 text-indigo-200 text-xs font-semibold transition">
                        Open Folio / Checkout
                      </button>`
                    : ""
                }

                ${
                  canUpdateClean && (room.status === "dirty" || room.status === "maintenance")
                    ? `<button data-action="mark-clean" data-room-id="${room.id}"
                        class="flex-1 py-2 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition">
                        Mark Clean (Available)
                      </button>`
                    : ""
                }

                ${
                  canUpdateClean && room.status === "available"
                    ? `<button data-action="mark-dirty" data-room-id="${room.id}"
                        class="py-2 px-3 rounded-lg bg-slate-800 hover:bg-amber-500/20 hover:text-amber-300 text-slate-300 text-xs font-medium transition">
                        Flag Dirty
                      </button>`
                    : ""
                }

                ${
                  room.status === "occupied" && activeBooking
                    ? `<button data-action="log-incident" data-booking-id="${activeBooking.id}" data-room-number="${room.roomNumber}"
                        class="py-2 px-3 rounded-lg bg-slate-800 hover:bg-amber-500/20 hover:text-amber-300 text-slate-300 text-xs font-medium transition">
                        + Minibar/Damage
                      </button>`
                    : ""
                }
              </div>
            </div>
          `;
        })
        .join("")}
    </div>
  `;

  container.onclick = async (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;

    const action = btn.dataset.action;
    const roomId = btn.dataset.roomId;
    const bookingId = btn.dataset.bookingId;

    if (action === "quick-checkin") {
      helpers.navigateTo("reservations", { preselectRoomId: roomId });
    } else if (action === "open-folio") {
      helpers.navigateTo("billingPos", { selectedBookingId: bookingId });
    } else if (action === "mark-clean") {
      await updateRecord("rooms", roomId, { status: "available", rush: false });
    } else if (action === "mark-dirty") {
      await updateRecord("rooms", roomId, { status: "dirty" });
    } else if (action === "log-incident") {
      openQuickIncidentModal(helpers, user, bookingId, btn.dataset.roomNumber, currency);
    }
  };
}

function openQuickIncidentModal(helpers, user, bookingId, roomNumber, currency) {
  helpers.openModal(`
    <div class="flex items-center justify-between mb-4">
      <h3 class="text-lg font-bold text-white">Add Charge — Room ${roomNumber}</h3>
      <button id="close-modal-btn" class="text-slate-400 hover:text-white text-sm">✕</button>
    </div>
    <p class="text-xs text-slate-400 mb-4">
      This line item is posted directly to the guest's Front Desk billing folio.
    </p>
    <form id="quick-incident-form" class="space-y-4">
      <div>
        <label class="block text-xs text-slate-400 mb-1">Category</label>
        <select id="inc-category" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white">
          <option value="food_minibar">Minibar / Refreshments</option>
          <option value="damage_fee">Damage / Missing Item Fee</option>
        </select>
      </div>
      <div>
        <label class="block text-xs text-slate-400 mb-1">Item Description</label>
        <input id="inc-desc" type="text" required placeholder="e.g., 2x Soda, Broken Glassware"
          class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
      </div>
      <div>
        <label class="block text-xs text-slate-400 mb-1">Amount (${currency})</label>
        <input id="inc-amount" type="number" min="1" step="0.01" required placeholder="150"
          class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
      </div>
      <div class="flex justify-end gap-2 pt-2">
        <button type="button" id="cancel-modal-btn" class="px-4 py-2 rounded-lg bg-slate-800 text-xs text-slate-300">Cancel</button>
        <button type="submit" class="px-4 py-2 rounded-lg bg-sky-500 text-slate-950 font-semibold text-xs">Post to Folio</button>
      </div>
    </form>
  `);

  document.getElementById("close-modal-btn").onclick = helpers.closeModal;
  document.getElementById("cancel-modal-btn").onclick = helpers.closeModal;

  document.getElementById("quick-incident-form").onsubmit = async (e) => {
    e.preventDefault();
    const category = document.getElementById("inc-category").value;
    const description = document.getElementById("inc-desc").value.trim();
    const amount = parseFloat(document.getElementById("inc-amount").value);

    await createRecord("folio_items", {
      bookingId,
      roomNumber,
      description,
      amount,
      category,
      addedBy: `${user.name} (${user.role})`,
      voided: false,
      createdAt: new Date().toISOString()
    });

    helpers.closeModal();
  };
}
