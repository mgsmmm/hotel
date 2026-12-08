import { createRecord, updateRecord, deleteRecord } from "../services/db.js";

const ROLE_LABELS = {
  admin: "Administrator",
  front_desk: "Front Desk Staff",
  housekeeping: "Housekeeping Staff",
  guest: "Hotel Guest"
};

let userSearch = "";
let roomSearch = "";
let roomTierFilter = "ALL";

export function renderAdminSettings(container, state, helpers) {
  const { rooms, staffUsers, settings } = state;
  const cfg = settings[0] || { id: "general", taxRate: 12, currency: "₱", hotelName: "GrandStay Hotel" };

  const filteredUsers = [...staffUsers].filter((u) =>
    userSearch
      ? (u.name || "").toLowerCase().includes(userSearch.toLowerCase()) ||
        (u.username || "").toLowerCase().includes(userSearch.toLowerCase()) ||
        (ROLE_LABELS[u.role] || u.role || "").toLowerCase().includes(userSearch.toLowerCase())
      : true
  );

  const filteredRooms = [...rooms]
    .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber))
    .filter((r) => (roomTierFilter === "ALL" ? true : r.type === roomTierFilter))
    .filter((r) =>
      roomSearch
        ? r.roomNumber.toLowerCase().includes(roomSearch.toLowerCase()) ||
          (r.type || "").toLowerCase().includes(roomSearch.toLowerCase()) ||
          (r.subTier || "").toLowerCase().includes(roomSearch.toLowerCase())
        : true
    );

  const tierOptions = [
    "Standard Room",
    "Superior Room",
    "Deluxe Room",
    "Executive / Club Room",
    "Family Room",
    "Junior Suite / Studio",
    "Suite"
  ];

  container.innerHTML = `
    <div class="h-full min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-6">
      <!-- LEFT COLUMN: INDEPENDENTLY SCROLLABLE STAFF & GUEST ACCOUNTS -->
      <div class="bg-panel border border-slate-800 rounded-2xl p-5 flex flex-col min-h-[460px] lg:h-full lg:min-h-0">
        <div class="flex items-center justify-between gap-2 pb-3 border-b border-slate-800 shrink-0">
          <div>
            <h3 class="text-base font-bold text-white">Staff & Guest Accounts</h3>
            <p class="text-[11px] text-slate-400">Edit usernames, passwords, roles, or add accounts (${staffUsers.length} total)</p>
          </div>
          <button type="button" id="open-add-user-btn"
            class="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs cursor-pointer shrink-0">
            + Add User
          </button>
        </div>

        <div class="py-3 shrink-0">
          <input id="admin-user-search" type="text" value="${userSearch}" placeholder="Search name, username, or role..."
            class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-400" />
        </div>

        <!-- Independent Scrollable User List -->
        <div class="flex-1 min-h-0 overflow-y-auto pr-1.5 space-y-2 rounded-xl bg-obsidian/50 border border-slate-800/80 p-3">
          ${
            filteredUsers.length === 0
              ? `<p class="text-center text-xs text-slate-500 py-8">No matching accounts found.</p>`
              : filteredUsers
                  .map(
                    (u) => `
                    <div class="flex items-center justify-between gap-3 p-3 rounded-xl bg-panel border border-slate-800 hover:border-slate-700 transition text-xs">
                      <div class="min-w-0">
                        <div class="flex items-center gap-2">
                          <p class="font-semibold text-white truncate">${u.name}</p>
                          <span class="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 text-[10px] font-medium shrink-0">
                            ${ROLE_LABELS[u.role] || u.role}
                          </span>
                        </div>
                        <p class="text-slate-400 mt-0.5 truncate">
                          User: <span class="font-mono text-slate-300">${u.username}</span> • Pass: <span class="font-mono text-slate-300">${u.password || "mercado0919"}</span>
                        </p>
                      </div>

                      <div class="flex items-center gap-1.5 shrink-0">
                        <button type="button" data-edit-user="${u.id}"
                          class="px-2.5 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-300 font-medium text-[11px] cursor-pointer">
                          Edit
                        </button>
                        <button type="button" data-del-user="${u.id}"
                          class="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 font-medium text-[11px] cursor-pointer">
                          Delete
                        </button>
                      </div>
                    </div>
                  `
                  )
                  .join("")
          }
        </div>
      </div>

      <!-- RIGHT COLUMN: INDEPENDENTLY SCROLLABLE ROOM RATES & TAX -->
      <div class="bg-panel border border-slate-800 rounded-2xl p-5 flex flex-col min-h-[460px] lg:h-full lg:min-h-0">
        <div class="pb-3 border-b border-slate-800 shrink-0">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 class="text-base font-bold text-white">Room Rates & Tax</h3>
              <p class="text-[11px] text-slate-400">Edit room nightly rates and VAT/tax percentage</p>
            </div>
            <form id="tax-form" class="flex items-center gap-1.5">
              <label class="text-xs text-slate-400">Tax %:</label>
              <input id="cfg-tax" type="number" min="0" max="100" step="0.5" value="${cfg.taxRate}"
                class="w-16 px-2.5 py-1.5 rounded-lg bg-obsidian border border-slate-700 text-xs text-white text-center" />
              <button type="submit"
                class="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs cursor-pointer">
                Save Tax
              </button>
            </form>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select id="admin-room-tier" class="px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white">
              <option value="ALL" ${roomTierFilter === "ALL" ? "selected" : ""}>All Room Tiers (${rooms.length})</option>
              ${tierOptions
                .map((t) => `<option value="${t}" ${roomTierFilter === t ? "selected" : ""}>${t}</option>`)
                .join("")}
            </select>
            <input id="admin-room-search" type="text" value="${roomSearch}" placeholder="Search room #..."
              class="px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-400" />
          </div>
        </div>

        <!-- Independent Scrollable Room Rates List -->
        <div class="flex-1 min-h-0 overflow-y-auto pr-1.5 mt-3 space-y-2 rounded-xl bg-obsidian/50 border border-slate-800/80 p-3">
          ${
            filteredRooms.length === 0
              ? `<p class="text-center text-xs text-slate-500 py-8">No rooms match your search.</p>`
              : filteredRooms
                  .map(
                    (r) => `
                    <div class="flex items-center justify-between gap-3 p-3 rounded-xl bg-panel border border-slate-800 hover:border-slate-700 transition text-xs">
                      <div class="min-w-0">
                        <div class="flex items-center gap-2">
                          <span class="text-white font-bold">Room ${r.roomNumber}</span>
                          <span class="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                            ${r.subTier || r.type}
                          </span>
                        </div>
                        <p class="text-sky-400 font-semibold mt-1">
                          ${cfg.currency}${Number(r.rate).toLocaleString()} <span class="text-slate-400 font-normal">/ night</span>
                        </p>
                      </div>

                      <button type="button" data-edit-rate="${r.id}"
                        class="px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 font-medium text-[11px] cursor-pointer shrink-0">
                        Edit Rate
                      </button>
                    </div>
                  `
                  )
                  .join("")
          }
        </div>
      </div>
    </div>
  `;

  // Search & Filter Listeners
  const userSearchInput = document.getElementById("admin-user-search");
  if (userSearchInput) {
    userSearchInput.oninput = (e) => {
      userSearch = e.target.value;
      renderAdminSettings(container, state, helpers);
      const el = document.getElementById("admin-user-search");
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    };
  }

  const roomSearchInput = document.getElementById("admin-room-search");
  if (roomSearchInput) {
    roomSearchInput.oninput = (e) => {
      roomSearch = e.target.value;
      renderAdminSettings(container, state, helpers);
      const el = document.getElementById("admin-room-search");
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    };
  }

  const roomTierSelect = document.getElementById("admin-room-tier");
  if (roomTierSelect) {
    roomTierSelect.onchange = (e) => {
      roomTierFilter = e.target.value;
      renderAdminSettings(container, state, helpers);
    };
  }

  // Update Tax Rate
  document.getElementById("tax-form").onsubmit = async (e) => {
    e.preventDefault();
    await updateRecord("settings", cfg.id, { taxRate: Number(document.getElementById("cfg-tax").value) });
    alert("Tax rate updated!");
  };

  // Add New User Modal
  document.getElementById("open-add-user-btn").onclick = () => {
    helpers.openModal(`
      <h3 class="text-lg font-bold text-white mb-1">Add New Account</h3>
      <p class="text-xs text-slate-400 mb-4">Create a Staff, Housekeeping, Admin, or Guest login</p>
      <form id="modal-add-user" class="space-y-3.5">
        <div>
          <label class="block text-xs text-slate-400 mb-1">Full Name</label>
          <input id="au-name" required placeholder="Juan Dela Cruz" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs text-slate-400 mb-1">Username</label>
            <input id="au-user" required placeholder="juan123staff" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
          </div>
          <div>
            <label class="block text-xs text-slate-400 mb-1">Password</label>
            <input id="au-pass" required value="mercado0919" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs text-slate-400 mb-1">Role</label>
            <select id="au-role" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white">
              <option value="front_desk">Front Desk Staff</option>
              <option value="housekeeping">Housekeeping Staff</option>
              <option value="admin">Administrator</option>
              <option value="guest">Hotel Guest</option>
            </select>
          </div>
          <div>
            <label class="block text-xs text-slate-400 mb-1">Contact Phone (Optional)</label>
            <input id="au-phone" placeholder="0917-000-0000" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
          </div>
        </div>
        <div class="flex justify-end gap-2 pt-2">
          <button type="button" id="cancel-user-modal" class="px-4 py-2 rounded-lg bg-slate-800 text-xs text-slate-300 cursor-pointer">Cancel</button>
          <button type="submit" class="px-4 py-2 rounded-lg bg-sky-500 text-slate-950 font-semibold text-xs cursor-pointer">Create Account</button>
        </div>
      </form>
    `);

    document.getElementById("cancel-user-modal").onclick = () => helpers.closeModal();
    document.getElementById("modal-add-user").onsubmit = async (e) => {
      e.preventDefault();
      await createRecord("staff_users", {
        name: document.getElementById("au-name").value.trim(),
        username: document.getElementById("au-user").value.trim().toLowerCase(),
        password: document.getElementById("au-pass").value.trim(),
        role: document.getElementById("au-role").value,
        phone: document.getElementById("au-phone").value.trim()
      });
      helpers.closeModal();
    };
  };

  // Edit Existing User Modal (Name, Username, Password, Role, Phone)
  container.querySelectorAll("[data-edit-user]").forEach((btn) => {
    btn.onclick = () => {
      const target = staffUsers.find((u) => u.id === btn.dataset.editUser);
      if (!target) return;

      helpers.openModal(`
        <h3 class="text-lg font-bold text-white mb-1">Edit Account — ${target.name}</h3>
        <p class="text-xs text-slate-400 mb-4">Modify name, username, password, or access role</p>
        <form id="modal-edit-user" class="space-y-3.5">
          <div>
            <label class="block text-xs text-slate-400 mb-1">Full Name</label>
            <input id="eu-name" required value="${target.name || ""}" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs text-slate-400 mb-1">Username</label>
              <input id="eu-user" required value="${target.username || ""}" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
            </div>
            <div>
              <label class="block text-xs text-slate-400 mb-1">Password</label>
              <input id="eu-pass" required value="${target.password || "mercado0919"}" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs text-slate-400 mb-1">Role</label>
              <select id="eu-role" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white">
                <option value="admin" ${target.role === "admin" ? "selected" : ""}>Administrator</option>
                <option value="front_desk" ${target.role === "front_desk" ? "selected" : ""}>Front Desk Staff</option>
                <option value="housekeeping" ${target.role === "housekeeping" ? "selected" : ""}>Housekeeping Staff</option>
                <option value="guest" ${target.role === "guest" ? "selected" : ""}>Hotel Guest</option>
              </select>
            </div>
            <div>
              <label class="block text-xs text-slate-400 mb-1">Contact Phone</label>
              <input id="eu-phone" value="${target.phone || ""}" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
            </div>
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" id="cancel-edit-user" class="px-4 py-2 rounded-lg bg-slate-800 text-xs text-slate-300 cursor-pointer">Cancel</button>
            <button type="submit" class="px-4 py-2 rounded-lg bg-sky-500 text-slate-950 font-semibold text-xs cursor-pointer">Save Changes</button>
          </div>
        </form>
      `);

      document.getElementById("cancel-edit-user").onclick = () => helpers.closeModal();
      document.getElementById("modal-edit-user").onsubmit = async (e) => {
        e.preventDefault();
        await updateRecord("staff_users", target.id, {
          name: document.getElementById("eu-name").value.trim(),
          username: document.getElementById("eu-user").value.trim().toLowerCase(),
          password: document.getElementById("eu-pass").value.trim(),
          role: document.getElementById("eu-role").value,
          phone: document.getElementById("eu-phone").value.trim()
        });
        helpers.closeModal();
      };
    };
  });

  // Delete User Account
  container.querySelectorAll("[data-del-user]").forEach((btn) => {
    btn.onclick = async () => {
      const target = staffUsers.find((u) => u.id === btn.dataset.delUser);
      if (!target) return;
      if (target.id === state.user?.id) {
        alert("You cannot delete the account you are currently logged into.");
        return;
      }
      if (confirm(`Delete account "${target.name}" (${target.username})?`)) {
        await deleteRecord("staff_users", target.id);
      }
    };
  });

  // Edit Room Nightly Rate Only (With Optional Apply-to-All-in-Tier Checkbox)
  container.querySelectorAll("[data-edit-rate]").forEach((btn) => {
    btn.onclick = () => {
      const room = rooms.find((r) => r.id === btn.dataset.editRate);
      if (!room) return;
      const tierLabel = room.subTier || room.type;
      const sameTierCount = rooms.filter((r) => (r.subTier || r.type) === tierLabel).length;

      helpers.openModal(`
        <h3 class="text-lg font-bold text-white mb-1">Edit Rate — Room ${room.roomNumber}</h3>
        <p class="text-xs text-slate-400 mb-4">${tierLabel} • Current Rate: ${cfg.currency}${Number(room.rate).toLocaleString()} / night</p>
        <form id="modal-edit-rate" class="space-y-4">
          <div>
            <label class="block text-xs text-slate-400 mb-1">New Nightly Rate (${cfg.currency})</label>
            <input id="er-rate" type="number" min="1" step="1" required value="${room.rate}"
              class="w-full px-3.5 py-2.5 rounded-lg bg-obsidian border border-slate-700 text-sm text-white focus:outline-none focus:border-sky-400" />
          </div>

          ${
            sameTierCount > 1
              ? `<label class="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                  <input id="er-apply-tier" type="checkbox" class="rounded border-slate-600 bg-obsidian text-sky-500" />
                  <span>Apply this rate to all <strong>${sameTierCount}</strong> ${tierLabel} rooms</span>
                </label>`
              : ""
          }

          <div class="flex justify-end gap-2 pt-2">
            <button type="button" id="cancel-edit-rate" class="px-4 py-2 rounded-lg bg-slate-800 text-xs text-slate-300 cursor-pointer">Cancel</button>
            <button type="submit" class="px-4 py-2 rounded-lg bg-sky-500 text-slate-950 font-semibold text-xs cursor-pointer">Save Rate</button>
          </div>
        </form>
      `);

      document.getElementById("cancel-edit-rate").onclick = () => helpers.closeModal();
      document.getElementById("modal-edit-rate").onsubmit = async (e) => {
        e.preventDefault();
        const newRate = Number(document.getElementById("er-rate").value);
        const applyAll = document.getElementById("er-apply-tier")?.checked;

        if (applyAll) {
          const targets = rooms.filter((r) => (r.subTier || r.type) === tierLabel);
          await Promise.all(targets.map((r) => updateRecord("rooms", r.id, { rate: newRate })));
        } else {
          await updateRecord("rooms", room.id, { rate: newRate });
        }

        helpers.closeModal();
      };
    };
  });
}
