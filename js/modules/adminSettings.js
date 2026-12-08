import { ROLES, ROLE_LABELS } from "../config/permissions.js";
import { createRecord, updateRecord, deleteRecord } from "../services/db.js";

export function renderAdminSettings(container, state) {
  const { rooms, staffUsers, settings } = state;
  const general = settings[0] || { id: "general", taxRate: 12, currency: "₱", hotelName: "HotelOS Grand" };

  const sortedRooms = [...rooms].sort((a, b) =>
    String(a.roomNumber).localeCompare(String(b.roomNumber), undefined, { numeric: true })
  );

  container.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div class="space-y-6">
        <div class="bg-panel border border-slate-800 rounded-2xl p-5">
          <h3 class="text-base font-bold text-white mb-1">Hotel & Billing Configuration</h3>
          <p class="text-xs text-slate-400 mb-4">Set hotel name, currency symbol, and VAT/tax percentage</p>

          <form id="general-settings-form" class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label class="block text-xs text-slate-400 mb-1">Hotel Name</label>
              <input id="set-hotel-name" type="text" value="${general.hotelName}" required
                class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
            </div>
            <div>
              <label class="block text-xs text-slate-400 mb-1">Currency</label>
              <input id="set-currency" type="text" value="${general.currency}" required
                class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
            </div>
            <div>
              <label class="block text-xs text-slate-400 mb-1">Tax Rate (%)</label>
              <input id="set-tax" type="number" min="0" max="100" step="0.1" value="${general.taxRate}" required
                class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
            </div>
            <div class="sm:col-span-3 flex justify-end pt-1">
              <button type="submit" class="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs">
                Save Billing Settings
              </button>
            </div>
          </form>
        </div>

        <div class="bg-panel border border-slate-800 rounded-2xl p-5">
          <h3 class="text-base font-bold text-white mb-1">Room Inventory & Nightly Rates</h3>
          <p class="text-xs text-slate-400 mb-4">Add new rooms or adjust base room rates</p>

          <form id="add-room-form" class="grid grid-cols-3 gap-2 mb-4">
            <input id="new-room-num" type="text" required placeholder="Room # (e.g. 301)"
              class="px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white" />
            <select id="new-room-type" class="px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white">
              <option value="Standard">Standard</option>
              <option value="Deluxe">Deluxe</option>
              <option value="Suite">Suite</option>
            </select>
            <div class="flex gap-1.5">
              <input id="new-room-rate" type="number" min="1" required placeholder="Rate"
                class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white" />
              <button type="submit" class="px-3 py-2 rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs shrink-0">
                + Add
              </button>
            </div>
          </form>

          <div class="divide-y divide-slate-800 max-h-72 overflow-y-auto">
            ${sortedRooms
              .map(
                (r) => `
                <div class="py-2.5 flex items-center justify-between gap-2 text-sm">
                  <div>
                    <span class="font-semibold text-white">Room ${r.roomNumber}</span>
                    <span class="text-xs text-slate-400 ml-2">${r.type}</span>
                  </div>
                  <div class="flex items-center gap-2">
                    <input type="number" data-rate-room="${r.id}" value="${r.rate}"
                      class="w-24 px-2 py-1 rounded bg-obsidian border border-slate-700 text-xs text-right text-white" />
                    <button data-del-room="${r.id}" class="text-xs text-rose-400 hover:underline">Delete</button>
                  </div>
                </div>
              `
              )
              .join("")}
          </div>
        </div>
      </div>

      <div class="bg-panel border border-slate-800 rounded-2xl p-5 h-fit">
        <h3 class="text-base font-bold text-white mb-1">Staff RBAC User Management</h3>
        <p class="text-xs text-slate-400 mb-4">Create accounts and assign Admin, Front Desk, or Housekeeping permissions</p>

        <form id="add-staff-form" class="space-y-3 mb-5 pb-5 border-b border-slate-800">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs text-slate-400 mb-1">Staff Full Name</label>
              <input id="st-name" type="text" required placeholder="Jane Doe"
                class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
            </div>
            <div>
              <label class="block text-xs text-slate-400 mb-1">Login Email</label>
              <input id="st-email" type="email" required placeholder="jane@hotel.com"
                class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
            </div>
          </div>
          <div class="flex items-end gap-3">
            <div class="flex-1">
              <label class="block text-xs text-slate-400 mb-1">Assigned RBAC Role</label>
              <select id="st-role" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white">
                <option value="${ROLES.FRONT_DESK}">${ROLE_LABELS[ROLES.FRONT_DESK]}</option>
                <option value="${ROLES.HOUSEKEEPING}">${ROLE_LABELS[ROLES.HOUSEKEEPING]}</option>
                <option value="${ROLES.ADMIN}">${ROLE_LABELS[ROLES.ADMIN]}</option>
              </select>
            </div>
            <button type="submit" class="px-4 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white font-semibold text-xs">
              + Add Staff
            </button>
          </div>
        </form>

        <div class="space-y-2.5">
          ${staffUsers
            .map(
              (u) => `
              <div class="p-3 rounded-xl bg-obsidian/70 border border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p class="text-sm font-semibold text-white">${u.name}</p>
                  <p class="text-xs text-slate-400">${u.email}</p>
                </div>
                <div class="flex items-center gap-2">
                  <select data-role-user="${u.id}" class="px-2.5 py-1 rounded-lg bg-panel border border-slate-700 text-xs text-white">
                    <option value="${ROLES.ADMIN}" ${u.role === ROLES.ADMIN ? "selected" : ""}>Admin</option>
                    <option value="${ROLES.FRONT_DESK}" ${u.role === ROLES.FRONT_DESK ? "selected" : ""}>Front Desk</option>
                    <option value="${ROLES.HOUSEKEEPING}" ${u.role === ROLES.HOUSEKEEPING ? "selected" : ""}>Housekeeping</option>
                  </select>
                  <button data-del-user="${u.id}" class="text-xs text-rose-400 hover:underline px-1">Remove</button>
                </div>
              </div>
            `
            )
            .join("")}
        </div>
      </div>
    </div>
  `;

  document.getElementById("general-settings-form").onsubmit = async (e) => {
    e.preventDefault();
    await updateRecord("settings", general.id, {
      hotelName: document.getElementById("set-hotel-name").value.trim(),
      currency: document.getElementById("set-currency").value.trim(),
      taxRate: parseFloat(document.getElementById("set-tax").value)
    });
    alert("Billing settings updated.");
  };

  document.getElementById("add-room-form").onsubmit = async (e) => {
    e.preventDefault();
    await createRecord("rooms", {
      roomNumber: document.getElementById("new-room-num").value.trim(),
      type: document.getElementById("new-room-type").value,
      rate: parseFloat(document.getElementById("new-room-rate").value),
      status: "available",
      rush: false,
      assignedTo: ""
    });
    e.target.reset();
  };

  document.getElementById("add-staff-form").onsubmit = async (e) => {
    e.preventDefault();
    await createRecord("staff_users", {
      name: document.getElementById("st-name").value.trim(),
      email: document.getElementById("st-email").value.trim().toLowerCase(),
      role: document.getElementById("st-role").value
    });
    e.target.reset();
  };

  container.onchange = async (e) => {
    const rateInput = e.target.closest("input[data-rate-room]");
    if (rateInput) {
      await updateRecord("rooms", rateInput.dataset.rateRoom, {
        rate: parseFloat(rateInput.value) || 0
      });
      return;
    }

    const roleSelect = e.target.closest("select[data-role-user]");
    if (roleSelect) {
      await updateRecord("staff_users", roleSelect.dataset.roleUser, {
        role: roleSelect.value
      });
    }
  };

  container.onclick = async (e) => {
    const delRoom = e.target.closest("button[data-del-room]");
    if (delRoom) {
      await deleteRecord("rooms", delRoom.dataset.delRoom);
      return;
    }

    const delUser = e.target.closest("button[data-del-user]");
    if (delUser) {
      await deleteRecord("staff_users", delUser.dataset.delUser);
    }
  };
}
