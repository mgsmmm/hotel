import { createRecord, updateRecord, deleteRecord } from "../services/db.js";

export function renderAdminSettings(container, state, helpers) {
  const { rooms, staffUsers, settings, user } = state;
  const activeSetting = settings[0] || { id: null, hotelName: "Hotel MS", currency: "₱", taxRate: 12 };
  const currency = activeSetting.currency || "₱";

  const sortedRooms = [...rooms].sort((a, b) =>
    String(a.roomNumber).localeCompare(String(b.roomNumber), undefined, { numeric: true })
  );

  container.innerHTML = `
    <div class="space-y-6">
      <!-- Hotel & Tax Settings -->
      <div class="bg-panel border border-slate-800 rounded-2xl p-6">
        <h3 class="text-base font-bold text-white mb-1">Hotel & Tax Configuration</h3>
        <p class="text-xs text-slate-400 mb-4">Configure currency symbol and VAT / service tax applied at billing</p>

        <form id="settings-form" class="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label class="block text-xs text-slate-400 mb-1">Hotel Name</label>
            <input id="set-hotel-name" value="${activeSetting.hotelName || "Hotel MS"}" required
              class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
          </div>
          <div>
            <label class="block text-xs text-slate-400 mb-1">Currency Symbol</label>
            <input id="set-currency" value="${currency}" required
              class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
          </div>
          <div>
            <label class="block text-xs text-slate-400 mb-1">Tax / VAT Rate (%)</label>
            <input id="set-tax" type="number" min="0" max="50" step="0.1" value="${activeSetting.taxRate ?? 12}" required
              class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
          </div>
          <button type="submit"
            class="py-2.5 px-4 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs cursor-pointer">
            Save Settings
          </button>
        </form>
      </div>

      <!-- Room Rates & Inventory -->
      <div class="bg-panel border border-slate-800 rounded-2xl p-6">
        <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 class="text-base font-bold text-white">Room Inventory & Nightly Rates</h3>
            <p class="text-xs text-slate-400">Update nightly rates or add new rooms</p>
          </div>
          <button id="add-room-btn" type="button"
            class="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs cursor-pointer">
            + Add Room
          </button>
        </div>

        <div class="overflow-x-auto max-h-72 overflow-y-auto">
          <table class="w-full text-left text-xs">
            <thead class="sticky top-0 bg-panel">
              <tr class="border-b border-slate-800 text-slate-400">
                <th class="pb-2.5">Room #</th>
                <th class="pb-2.5">Category / Type</th>
                <th class="pb-2.5">Floor</th>
                <th class="pb-2.5">Status</th>
                <th class="pb-2.5">Nightly Rate (${currency})</th>
                <th class="pb-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/70">
              ${sortedRooms
                .map(
                  (r) => `
                  <tr>
                    <td class="py-2.5 font-bold text-white">Room ${r.roomNumber}</td>
                    <td class="py-2.5 text-slate-300">${r.type || "Standard"}</td>
                    <td class="py-2.5 text-slate-400">${r.floor || 1}</td>
                    <td class="py-2.5 uppercase text-[11px] font-semibold text-sky-400">${r.status}</td>
                    <td class="py-2.5">
                      <input type="number" min="1" value="${r.rate || 1500}" data-rate-input="${r.id}"
                        class="w-28 px-2.5 py-1 rounded bg-obsidian border border-slate-700 text-xs text-white" />
                    </td>
                    <td class="py-2.5 text-right space-x-2">
                      <button type="button" data-save-rate="${r.id}"
                        class="px-2.5 py-1 rounded bg-sky-500/20 text-sky-300 hover:bg-sky-500/30 text-[11px] font-medium cursor-pointer">
                        Save
                      </button>
                      <button type="button" data-del-room="${r.id}"
                        class="px-2.5 py-1 rounded bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 text-[11px] font-medium cursor-pointer">
                        Delete
                      </button>
                    </td>
                  </tr>
                `
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>

      <!-- User Accounts & Role Management -->
      <div class="bg-panel border border-slate-800 rounded-2xl p-6">
        <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 class="text-base font-bold text-white">Staff & Guest Accounts</h3>
            <p class="text-xs text-slate-400">Manage administrator, front desk, housekeeping, and guest accounts</p>
          </div>
          <button id="add-user-btn" type="button"
            class="px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs cursor-pointer">
            + Create Staff / Admin User
          </button>
        </div>

        <div class="overflow-x-auto max-h-72 overflow-y-auto">
          <table class="w-full text-left text-xs">
            <thead class="sticky top-0 bg-panel">
              <tr class="border-b border-slate-800 text-slate-400">
                <th class="pb-2.5">Name</th>
                <th class="pb-2.5">Username</th>
                <th class="pb-2.5">Role</th>
                <th class="pb-2.5">Status</th>
                <th class="pb-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/70">
              ${staffUsers
                .map(
                  (u) => `
                  <tr>
                    <td class="py-2.5 font-semibold text-white">${u.name || u.username}</td>
                    <td class="py-2.5 font-mono text-slate-300">${u.username}</td>
                    <td class="py-2.5 uppercase text-[11px] font-semibold text-sky-400">${u.role}</td>
                    <td class="py-2.5">
                      <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        u.active === false
                          ? "bg-rose-500/15 text-rose-300"
                          : "bg-emerald-500/15 text-emerald-300"
                      }">
                        ${u.active === false ? "Disabled" : "Active"}
                      </span>
                    </td>
                    <td class="py-2.5 text-right space-x-2">
                      ${
                        u.id && u.username !== user.username
                          ? `
                            <button type="button" data-toggle-user="${u.id}" data-active="${u.active !== false}"
                              class="px-2.5 py-1 rounded bg-slate-800 text-slate-200 hover:bg-slate-700 text-[11px] cursor-pointer">
                              ${u.active === false ? "Enable" : "Disable"}
                            </button>
                            <button type="button" data-del-user="${u.id}"
                              class="px-2.5 py-1 rounded bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 text-[11px] cursor-pointer">
                              Remove
                            </button>
                          `
                          : `<span class="text-[11px] text-slate-500">Current / Built-in</span>`
                      }
                    </td>
                  </tr>
                `
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>

      <!-- CLEAR & RESET DATA SECTION (BELOW ADMIN PANEL) -->
      <div class="bg-panel border border-rose-500/30 rounded-2xl p-6">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span class="text-[11px] uppercase tracking-wider font-bold text-rose-400">Danger Zone</span>
            <h3 class="text-base font-bold text-white mt-0.5">Clear & Reset System Data</h3>
            <p class="text-xs text-slate-400 mt-1">
              Wipe test bookings, payments, folio charges, and audit logs, or perform a full factory reset including all custom accounts.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-3">
            <button id="btn-clear-transactions" type="button"
              class="px-4 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 font-semibold text-xs transition cursor-pointer">
              Clear Bookings, Payments & Logs
            </button>

            <button id="btn-reset-all-data" type="button"
              class="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs shadow-lg shadow-rose-600/20 transition cursor-pointer">
              Reset All Data & Accounts
            </button>
          </div>
        </div>
      </div>
    </div>
  `;

  // Save Settings
  document.getElementById("settings-form").onsubmit = async (e) => {
    e.preventDefault();
    const payload = {
      hotelName: document.getElementById("set-hotel-name").value.trim(),
      currency: document.getElementById("set-currency").value.trim(),
      taxRate: Number(document.getElementById("set-tax").value)
    };
    if (activeSetting.id) {
      await updateRecord("settings", activeSetting.id, payload);
    } else {
      await createRecord("settings", payload);
    }
    if (helpers.logActivity) {
      await helpers.logActivity("Updated Hotel Settings", payload.hotelName, `Tax: ${payload.taxRate}%, Currency: ${payload.currency}`);
    }
    alert("Hotel settings saved.");
  };

  // Save Room Rate
  container.querySelectorAll("[data-save-rate]").forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.dataset.saveRate;
      const input = container.querySelector(`[data-rate-input="${id}"]`);
      const rate = Number(input?.value || 0);
      const room = rooms.find((r) => r.id === id);
      await updateRecord("rooms", id, { rate });
      if (helpers.logActivity && room) {
        await helpers.logActivity("Updated Room Rate", `Room ${room.roomNumber}`, `New Rate: ${currency}${rate}`);
      }
      btn.textContent = "Saved!";
      setTimeout(() => (btn.textContent = "Save"), 1200);
    };
  });

  // Delete Room
  container.querySelectorAll("[data-del-room]").forEach((btn) => {
    btn.onclick = async () => {
      if (!confirm("Delete this room?")) return;
      await deleteRecord("rooms", btn.dataset.delRoom);
    };
  });

  // Add Room Modal
  document.getElementById("add-room-btn").onclick = () => {
    helpers.openModal(`
      <h3 class="text-base font-bold text-white mb-4">Add New Room</h3>
      <form id="new-room-form" class="space-y-3 text-xs">
        <div>
          <label class="block text-slate-400 mb-1">Room Number</label>
          <input id="nr-num" required placeholder="e.g. 305" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-white" />
        </div>
        <div>
          <label class="block text-slate-400 mb-1">Room Type</label>
          <select id="nr-type" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-white">
            <option value="Standard">Standard</option>
            <option value="Deluxe">Deluxe</option>
            <option value="Suite">Suite</option>
            <option value="Family">Family</option>
          </select>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-slate-400 mb-1">Floor</label>
            <input id="nr-floor" type="number" min="1" value="1" required class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-white" />
          </div>
          <div>
            <label class="block text-slate-400 mb-1">Nightly Rate (${currency})</label>
            <input id="nr-rate" type="number" min="1" value="2000" required class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-white" />
          </div>
        </div>
        <div class="flex justify-end gap-2 pt-2">
          <button type="button" id="nr-cancel" class="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 cursor-pointer">Cancel</button>
          <button type="submit" class="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-semibold cursor-pointer">Create Room</button>
        </div>
      </form>
    `);
    document.getElementById("nr-cancel").onclick = helpers.closeModal;
    document.getElementById("new-room-form").onsubmit = async (e) => {
      e.preventDefault();
      const roomNumber = document.getElementById("nr-num").value.trim();
      const type = document.getElementById("nr-type").value;
      const floor = Number(document.getElementById("nr-floor").value);
      const rate = Number(document.getElementById("nr-rate").value);
      await createRecord("rooms", { roomNumber, type, floor, rate, status: "available", rush: false });
      if (helpers.logActivity) {
        await helpers.logActivity("Added Room", `Room ${roomNumber}`, `${type} — ${currency}${rate}/night`);
      }
      helpers.closeModal();
    };
  };

  // Add User Modal
  document.getElementById("add-user-btn").onclick = () => {
    helpers.openModal(`
      <h3 class="text-base font-bold text-white mb-4">Create Staff / Admin Account</h3>
      <form id="new-user-form" class="space-y-3 text-xs">
        <div>
          <label class="block text-slate-400 mb-1">Full Name</label>
          <input id="nu-name" required placeholder="e.g. Maria Santos" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-white" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-slate-400 mb-1">Username</label>
            <input id="nu-user" required placeholder="maria_fd" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-white" />
          </div>
          <div>
            <label class="block text-slate-400 mb-1">Password</label>
            <input id="nu-pass" required placeholder="Password" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-white" />
          </div>
        </div>
        <div>
          <label class="block text-slate-400 mb-1">Role</label>
          <select id="nu-role" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-white">
            <option value="front_desk">Front Desk Staff</option>
            <option value="housekeeping">Housekeeping Staff</option>
            <option value="admin">Administrator</option>
            <option value="guest">Hotel Guest</option>
          </select>
        </div>
        <div class="flex justify-end gap-2 pt-2">
          <button type="button" id="nu-cancel" class="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 cursor-pointer">Cancel</button>
          <button type="submit" class="px-4 py-2 rounded-lg bg-sky-500 text-slate-950 font-semibold cursor-pointer">Create Account</button>
        </div>
      </form>
    `);
    document.getElementById("nu-cancel").onclick = helpers.closeModal;
    document.getElementById("new-user-form").onsubmit = async (e) => {
      e.preventDefault();
      const name = document.getElementById("nu-name").value.trim();
      const username = document.getElementById("nu-user").value.trim();
      const password = document.getElementById("nu-pass").value.trim();
      const role = document.getElementById("nu-role").value;
      await createRecord("staff_users", { name, username, password, role, active: true, createdAt: new Date().toISOString() });
      if (helpers.logActivity) {
        await helpers.logActivity("Created User Account", `${name} (${username})`, `Role: ${role}`);
      }
      helpers.closeModal();
    };
  };

  // Toggle / Delete User
  container.querySelectorAll("[data-toggle-user]").forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.dataset.toggleUser;
      const currentlyActive = btn.dataset.active === "true";
      await updateRecord("staff_users", id, { active: !currentlyActive });
    };
  });

  container.querySelectorAll("[data-del-user]").forEach((btn) => {
    btn.onclick = async () => {
      if (!confirm("Remove this user account?")) return;
      await deleteRecord("staff_users", btn.dataset.delUser);
    };
  });

  // Clear Bookings, Payments & Logs Only
  document.getElementById("btn-clear-transactions").onclick = async () => {
    if (!confirm("Clear all bookings, payments, folio items, and activity logs? All rooms will be reset to Available.")) {
      return;
    }
    if (helpers.resetAllData) {
      await helpers.resetAllData({ includeAccounts: false });
    }
  };

  // Reset All Data & Accounts
  document.getElementById("btn-reset-all-data").onclick = async () => {
    if (!confirm("WARNING: This will delete ALL bookings, payments, logs, AND custom staff/guest accounts, then sign you out. Continue?")) {
      return;
    }
    if (helpers.resetAllData) {
      await helpers.resetAllData({ includeAccounts: true });
    }
  };
}
