import { createRecord, updateRecord, deleteRecord, hashPassword } from "../services/db.js";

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
            <p class="text-[11px] text-slate-400">Manage usernames, passwords, and roles (${staffUsers.length} total)</p>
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
                            Username: <span class="font-mono text-slate-300">${u.username}</span>${u.phone ? ` • ${u.phone}` : ""}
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
    const nextTax = Number(document.getElementById("cfg-tax").value);
    if (!confirm(`Confirm updating tax rate to ${nextTax}%?`)) return;
    await updateRecord("settings", cfg.id, { taxRate: nextTax });
    alert(`Tax rate updated to ${nextTax}%.`);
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
            <div class="relative">
              <input id="au-pass" type="password" required placeholder="Enter password"
                class="w-full pl-3 pr-14 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
              <button type="button" onclick="window.togglePassField && window.togglePassField('au-pass', this)"
                class="absolute inset-y-0 right-1.5 my-auto h-6 px-2 rounded bg-slate-800 text-[10px] text-slate-300 cursor-pointer">
                Show
              </button>
            </div>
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
      const name = document.getElementById("au-name").value.trim();
      const username = document.getElementById("au-user").value.trim().toLowerCase();
      const rawPass = document.getElementById("au-pass").value.trim();
      const role = document.getElementById("au-role").value;
      const phone = document.getElementById("au-phone").value.trim();

      if (!confirm(`Confirm creating ${ROLE_LABELS[role] || role} account for "${name}" (${username})?`)) {
        return;
      }

      const hashedPassword = await hashPassword(rawPass);
      await createRecord("staff_users", {
        name,
        username,
        password: hashedPassword,
        role,
        phone
      });
      helpers.closeModal();
      alert(`Account "${name}" created.`);
    };
  };

  // Edit Existing User Modal (Two-Step Confirmation + Password Hashing)
  container.querySelectorAll("[data-edit-user]").forEach((btn) => {
    btn.onclick = () => {
      const target = staffUsers.find((u) => u.id === btn.dataset.editUser);
      if (!target) return;

      helpers.openModal(`
        <h3 class="text-lg font-bold text-white mb-1">Edit Account — ${target.name}</h3>
        <p class="text-xs text-slate-400 mb-4">Leave New Password blank to keep the existing password</p>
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
              <label class="block text-xs text-slate-400 mb-1">New Password (Optional)</label>
              <div class="relative">
                <input id="eu-pass" type="password" placeholder="Leave blank to keep current"
                  class="w-full pl-3 pr-14 py-2 rounded-lg bg-obsidian border border-slate-700 text-sm text-white" />
                <button type="button" onclick="window.togglePassField && window.togglePassField('eu-pass', this)"
                  class="absolute inset-y-0 right-1.5 my-auto h-6 px-2 rounded bg-slate-800 text-[10px] text-slate-300 cursor-pointer">
                  Show
                </button>
              </div>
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

          <!-- Built-in Confirmation Box -->
          <div id="edit-user-confirm-box" class="hidden p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs space-y-2">
            <p class="font-semibold text-amber-300">Confirm Account Changes?</p>
            <p id="edit-user-confirm-summary" class="text-slate-300 leading-relaxed"></p>
            <div class="flex justify-end gap-2 pt-1">
              <button type="button" id="back-edit-user" class="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 cursor-pointer">Go Back</button>
              <button type="button" id="confirm-save-user" class="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold cursor-pointer">Yes, Save Changes</button>
            </div>
          </div>

          <div id="edit-user-actions" class="flex justify-end gap-2 pt-2">
            <button type="button" id="cancel-edit-user" class="px-4 py-2 rounded-lg bg-slate-800 text-xs text-slate-300 cursor-pointer">Cancel</button>
            <button type="submit" class="px-4 py-2 rounded-lg bg-sky-500 text-slate-950 font-semibold text-xs cursor-pointer">Review & Save</button>
          </div>
        </form>
      `);

      document.getElementById("cancel-edit-user").onclick = () => helpers.closeModal();

      // Step 1: Show Confirmation Summary
      document.getElementById("modal-edit-user").onsubmit = (e) => {
        e.preventDefault();
        const nextName = document.getElementById("eu-name").value.trim();
        const nextUser = document.getElementById("eu-user").value.trim().toLowerCase();
        const nextPass = document.getElementById("eu-pass").value.trim();
        const nextRole = document.getElementById("eu-role").value;

        document.getElementById("edit-user-confirm-summary").innerHTML = `
          Name: <strong>${nextName}</strong><br/>
          Username: <strong class="font-mono">${nextUser}</strong><br/>
          Role: <strong>${ROLE_LABELS[nextRole] || nextRole}</strong><br/>
          Password: <strong>${nextPass ? "Will be updated" : "Unchanged"}</strong>
        `;
        document.getElementById("edit-user-actions").classList.add("hidden");
        document.getElementById("edit-user-confirm-box").classList.remove("hidden");
      };

      document.getElementById("back-edit-user").onclick = () => {
        document.getElementById("edit-user-confirm-box").classList.add("hidden");
        document.getElementById("edit-user-actions").classList.remove("hidden");
      };

      // Step 2: Commit Changes After Confirmation
      document.getElementById("confirm-save-user").onclick = async () => {
        const nextName = document.getElementById("eu-name").value.trim();
        const nextUser = document.getElementById("eu-user").value.trim().toLowerCase();
        const rawPass = document.getElementById("eu-pass").value.trim();
        const nextRole = document.getElementById("eu-role").value;
        const nextPhone = document.getElementById("eu-phone").value.trim();

        const patch = {
          name: nextName,
          username: nextUser,
          role: nextRole,
          phone: nextPhone
        };

        if (rawPass) {
          patch.password = await hashPassword(rawPass);
        }

        await updateRecord("staff_users", target.id, patch);
        helpers.closeModal();
        alert(`Saved changes for "${nextName}".`);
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

  // Edit Room Nightly Rate Only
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
