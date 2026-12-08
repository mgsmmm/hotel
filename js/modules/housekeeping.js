import { canPerformAction } from "../config/permissions.js";
import { updateRecord, createRecord } from "../services/db.js";

export function renderHousekeeping(container, state, helpers) {
  const { user, rooms, bookings, staffUsers, settings } = state;
  const currency = settings[0]?.currency || "₱";

  const canAssign = canPerformAction(user.role, "housekeeping", "assignTasks");
  const canRush = canPerformAction(user.role, "housekeeping", "requestRush");
  const canMarkState = canPerformAction(user.role, "housekeeping", "markRoomState");

  const hkStaff = staffUsers.filter((u) => u.role === "housekeeping");

  const sortedRooms = [...rooms].sort((a, b) => {
    if (a.rush !== b.rush) return a.rush ? -1 : 1;
    const priority = { dirty: 1, maintenance: 2, occupied: 3, available: 4 };
    return (priority[a.status] || 5) - (priority[b.status] || 5);
  });

  container.innerHTML = `
    <div class="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h3 class="text-base font-bold text-white">Room Turnover & Housekeeping Queue</h3>
        <p class="text-xs text-slate-400">
          ${
            canAssign
              ? "Admin Mode: Assign staff, toggle rush priority, and update room states."
              : canMarkState
              ? "Tap a room status button to update availability for Front Desk in real time."
              : "Front Desk View: Monitor cleaning progress or flag priority rush rooms."
          }
        </p>
      </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      ${sortedRooms
        .map((room) => {
          const activeBooking = bookings.find(
            (b) => b.roomId === room.id && b.status === "checked_in"
          );

          const statusBadge = {
            dirty: "bg-amber-500/15 text-amber-300 border-amber-500/30",
            maintenance: "bg-rose-500/15 text-rose-300 border-rose-500/30",
            occupied: "bg-sky-500/15 text-sky-300 border-sky-500/30",
            available: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
          }[room.status];

          return `
            <div class="bg-panel border ${
              room.rush ? "border-rose-500/50" : "border-slate-800"
            } rounded-2xl p-5 flex flex-col justify-between">
              <div>
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <span class="text-lg font-bold text-white">Room ${room.roomNumber}</span>
                    ${
                      room.rush
                        ? `<span class="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 animate-pulse">RUSH</span>`
                        : ""
                    }
                  </div>
                  <span class="text-xs font-medium px-2.5 py-0.5 rounded-md border capitalize ${statusBadge}">
                    ${room.status}
                  </span>
                </div>

                <p class="text-xs text-slate-400 mt-1">${room.type}</p>

                <div class="mt-3 pt-3 border-t border-slate-800/80">
                  <label class="block text-[11px] text-slate-400 mb-1">Assigned Attendant</label>
                  ${
                    canAssign
                      ? `<select data-assign-room="${room.id}"
                          class="w-full px-2.5 py-1.5 rounded-lg bg-obsidian border border-slate-700 text-xs text-white">
                          <option value="">Unassigned</option>
                          ${hkStaff
                            .map(
                              (s) =>
                                `<option value="${s.name}" ${
                                  room.assignedTo === s.name ? "selected" : ""
                                }>${s.name}</option>`
                            )
                            .join("")}
                        </select>`
                      : `<p class="text-xs font-medium text-slate-200">${room.assignedTo || "Unassigned"}</p>`
                  }
                </div>
              </div>

              <div class="mt-4 pt-3 border-t border-slate-800 space-y-2">
                ${
                  canMarkState
                    ? `
                    <div class="grid grid-cols-3 gap-1.5">
                      <button data-hk-status="available" data-room-id="${room.id}"
                        class="py-2 rounded-lg text-xs font-semibold transition ${
                          room.status === "available"
                            ? "bg-emerald-500 text-slate-950"
                            : "bg-slate-800 hover:bg-emerald-500/20 text-emerald-300"
                        }">
                        Clean
                      </button>
                      <button data-hk-status="dirty" data-room-id="${room.id}"
                        class="py-2 rounded-lg text-xs font-semibold transition ${
                          room.status === "dirty"
                            ? "bg-amber-500 text-slate-950"
                            : "bg-slate-800 hover:bg-amber-500/20 text-amber-300"
                        }">
                        Dirty
                      </button>
                      <button data-hk-status="maintenance" data-room-id="${room.id}"
                        class="py-2 rounded-lg text-xs font-semibold transition ${
                          room.status === "maintenance"
                            ? "bg-rose-500 text-slate-950"
                            : "bg-slate-800 hover:bg-rose-500/20 text-rose-300"
                        }">
                        Maint.
                      </button>
                    </div>
                  `
                    : ""
                }

                <div class="flex gap-2">
                  ${
                    canRush && room.status !== "available"
                      ? `<button data-toggle-rush="${room.id}" data-current-rush="${room.rush ? "1" : "0"}"
                          class="flex-1 py-1.5 px-2.5 rounded-lg border text-xs font-medium transition ${
                            room.rush
                              ? "bg-rose-500/20 border-rose-500/40 text-rose-200"
                              : "bg-slate-800 border-slate-700 text-slate-300 hover:border-rose-500/40"
                          }">
                          ${room.rush ? "Clear Rush" : "Request Rush"}
                        </button>`
                      : ""
                  }

                  ${
                    activeBooking
                      ? `<button data-hk-charge="${activeBooking.id}" data-room-number="${room.roomNumber}"
                          class="flex-1 py-1.5 px-2.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 text-xs font-medium transition">
                          + Minibar / Damage
                        </button>`
                      : ""
                  }
                </div>
              </div>
            </div>
          `;
        })
        .join("")}
    </div>
  `;

  container.onchange = async (e) => {
    const select = e.target.closest("select[data-assign-room]");
    if (select && canAssign) {
      await updateRecord("rooms", select.dataset.assignRoom, {
        assignedTo: select.value
      });
    }
  };

  container.onclick = async (e) => {
    const statusBtn = e.target.closest("button[data-hk-status]");
    if (statusBtn && canMarkState) {
      const newStatus = statusBtn.dataset.hkStatus;
      await updateRecord("rooms", statusBtn.dataset.roomId, {
        status: newStatus,
        ...(newStatus === "available" ? { rush: false } : {})
      });
      return;
    }

    const rushBtn = e.target.closest("button[data-toggle-rush]");
    if (rushBtn && canRush) {
      const isRush = rushBtn.dataset.currentRush === "1";
      await updateRecord("rooms", rushBtn.dataset.toggleRush, { rush: !isRush });
      return;
    }

    const chargeBtn = e.target.closest("button[data-hk-charge]");
    if (chargeBtn) {
      openHkChargeModal(
        helpers,
        user,
        chargeBtn.dataset.hkCharge,
        chargeBtn.dataset.roomNumber,
        currency
      );
    }
  };
}

function openHkChargeModal(helpers, user, bookingId, roomNumber, currency) {
  helpers.openModal(`
    <div class="flex items-center justify-between mb-4">
      <h3 class="text-lg font-bold text-white">Report Minibar / Damage — Room ${roomNumber}</h3>
      <button id="close-hk-modal" class="text-slate-400 hover:text-white text-sm">✕</button>
    </div>
    <form id="hk-modal-form" class="space-y-4">
      <div>
        <label class="block text-xs text-slate-400 mb-1">Type</label>
        <select id="hkm-cat" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white">
          <option value="food_minibar">Minibar Item</option>
          <option value="damage_fee">Damage / Missing Linen</option>
        </select>
      </div>
      <div>
        <label class="block text-xs text-slate-400 mb-1">Details</label>
        <input id="hkm-desc" type="text" required placeholder="e.g., 2x Canned Juice"
          class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
      </div>
      <div>
        <label class="block text-xs text-slate-400 mb-1">Charge (${currency})</label>
        <input id="hkm-amt" type="number" min="1" step="0.01" required placeholder="180"
          class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
      </div>
      <div class="flex justify-end gap-2">
        <button type="button" id="cancel-hk-modal" class="px-4 py-2 rounded-lg bg-slate-800 text-xs text-slate-300">Cancel</button>
        <button type="submit" class="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-xs">Send to Billing</button>
      </div>
    </form>
  `);

  document.getElementById("close-hk-modal").onclick = helpers.closeModal;
  document.getElementById("cancel-hk-modal").onclick = helpers.closeModal;

  document.getElementById("hk-modal-form").onsubmit = async (e) => {
    e.preventDefault();
    await createRecord("folio_items", {
      bookingId,
      roomNumber,
      description: document.getElementById("hkm-desc").value.trim(),
      amount: parseFloat(document.getElementById("hkm-amt").value),
      category: document.getElementById("hkm-cat").value,
      addedBy: `${user.name} (Housekeeping)`,
      voided: false,
      createdAt: new Date().toISOString()
    });
    helpers.closeModal();
  };
}
