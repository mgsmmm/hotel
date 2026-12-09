import {
  createRecord,
  updateRecord,
  hashPassword,
  ROOM_CATEGORY_INFO
} from "../services/db.js";

const ROLE_LABELS = {
  admin: "Administrator",
  front_desk: "Front Desk Staff",
  housekeeping: "Housekeeping Staff"
};

const STAFF_ROLES = ["admin", "front_desk", "housekeeping"];

function getNextRoomNumber(rooms = []) {
  let maxNum = 100;
  for (const r of rooms) {
    const raw = String(r?.roomNumber ?? r?.id ?? "");
    const match = raw.match(/\d+/);
    if (match) {
      const parsed = parseInt(match[0], 10);
      if (!Number.isNaN(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  return String(maxNum + 1);
}

function getFloorForRoomNumber(roomNumberStr, fallbackFloor = 1) {
  const num = parseInt(String(roomNumberStr || ""), 10);
  if (Number.isNaN(num) || num < 100) return fallbackFloor;
  if (num >= 1000) return Math.floor(num / 100);
  return Math.floor(num / 100) || fallbackFloor;
}

export function renderAdminSettings(container, appState, helpers) {
  const settings = (appState.settings && appState.settings[0]) || {
    id: "general",
    hotelName: "Hotel MS",
    taxRate: 12,
    currency: "₱"
  };

  const currentYear = new Date().getFullYear();

  // Show staff & administrator accounts only (exclude guests)
  const staffAccounts = (appState.staffUsers || [])
    .filter((u) => STAFF_ROLES.includes(u.role))
    .sort((a, b) => String(a.role || "").localeCompare(String(b.role || "")));

  // Derive current category rates from live rooms or defaults
  const categoryList = Object.keys(ROOM_CATEGORY_INFO).map((type) => {
    const sampleRoom = (appState.rooms || []).find((r) => r.type === type);
    return {
      type,
      rate: sampleRoom ? Number(sampleRoom.rate) : ROOM_CATEGORY_INFO[type].rate,
      description: ROOM_CATEGORY_INFO[type].description,
      floor: sampleRoom?.floor ?? ROOM_CATEGORY_INFO[type].floor ?? 1,
      count: (appState.rooms || []).filter((r) => r.type === type).length
    };
  });

  container.innerHTML = `
    <div class="space-y-6 max-w-6xl">
      <!-- TOP ROW: CREATE STAFF ACCOUNT + HOTEL & TAX SETTINGS -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <!-- CREATE STAFF ACCOUNT (STAFF ROLES ONLY) -->
        <div class="bg-panel border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <div class="mb-4">
            <h3 class="text-base font-bold text-slate-900 dark:text-white">Create Staff Account</h3>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Add staff or administrator logins. Default password format: <span class="font-mono font-semibold">&lt;role&gt;${currentYear}</span>
            </p>
          </div>

          <form id="create-staff-form" class="space-y-3.5">
            <div>
              <label class="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Full Name</label>
              <input id="new-staff-name" type="text" required placeholder="e.g. Ana Reyes"
                class="w-full px-3.5 py-2 rounded-lg bg-obsidian border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500" />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Username</label>
                <input id="new-staff-username" type="text" required placeholder="e.g. anareyes"
                  class="w-full px-3.5 py-2 rounded-lg bg-obsidian border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500" />
              </div>

              <div>
                <label class="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Staff Role</label>
                <select id="new-staff-role"
                  class="w-full px-3.5 py-2 rounded-lg bg-obsidian border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500">
                  <option value="front_desk">Front Desk Staff</option>
                  <option value="housekeeping">Housekeeping Staff</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>
            </div>

            <div>
              <label class="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Initial Password <span class="text-slate-400">(leave blank for default <span id="default-pass-preview" class="font-mono">front_desk${currentYear}</span>)</span>
              </label>
              <input id="new-staff-password" type="text" placeholder="front_desk${currentYear}"
                class="w-full px-3.5 py-2 rounded-lg bg-obsidian border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500" />
            </div>

            <button type="submit"
              class="w-full py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition cursor-pointer">
              + Create Staff Account
            </button>
          </form>
        </div>

        <!-- HOTEL & TAX SETTINGS + DATA MANAGEMENT -->
        <div class="bg-panel border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between space-y-5">
          <div>
            <div class="mb-4">
              <h3 class="text-base font-bold text-slate-900 dark:text-white">Hotel &amp; Tax Settings</h3>
              <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Configure property display name, currency symbol, and VAT rate.</p>
            </div>

            <form id="hotel-settings-form" class="space-y-3.5">
              <div>
                <label class="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Hotel Name</label>
                <input id="setting-hotel-name" type="text" value="${settings.hotelName || "Hotel MS"}"
                  class="w-full px-3.5 py-2 rounded-lg bg-obsidian border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500" />
              </div>

              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Currency Symbol</label>
                  <input id="setting-currency" type="text" value="${settings.currency || "₱"}"
                    class="w-full px-3.5 py-2 rounded-lg bg-obsidian border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500" />
                </div>
                <div>
                  <label class="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Tax / VAT Rate (%)</label>
                  <input id="setting-tax" type="number" step="0.1" min="0" max="100" value="${Number(settings.taxRate ?? 12)}"
                    class="w-full px-3.5 py-2 rounded-lg bg-obsidian border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500" />
                </div>
              </div>

              <button type="submit"
                class="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition cursor-pointer">
                Update Hotel Settings
              </button>
            </form>
          </div>

          <div class="pt-4 border-t border-slate-200 dark:border-slate-800">
            <p class="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">Database Maintenance</p>
            <button type="button" id="btn-clear-operational-data"
              class="w-full py-2 px-3 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 border border-rose-500/30 text-xs font-semibold transition cursor-pointer">
              Clear Bookings, Payments &amp; Logs (Keep Accounts &amp; 120 Rooms)
            </button>
          </div>
        </div>
      </div>

      <!-- ROOM CATEGORY RATES (ABOVE STAFF ACCOUNTS) -->
      <div class="bg-panel border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h3 class="text-base font-bold text-slate-900 dark:text-white">Room Category Nightly Rates</h3>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Update nightly rates across all rooms in each category.</p>
          </div>
          <button type="button" id="btn-open-add-room-modal"
            class="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition cursor-pointer shrink-0">
            + Rooms
          </button>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          ${categoryList
            .map(
              (cat) => `
              <div class="p-4 rounded-xl bg-obsidian border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3">
                <div>
                  <div class="flex items-center justify-between gap-2">
                    <h4 class="text-sm font-bold text-slate-900 dark:text-white">${cat.type}</h4>
                    <span class="text-[11px] px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium">${cat.count} rooms</span>
                  </div>
                  <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">${cat.description}</p>
                </div>

                <div class="flex items-center gap-2 pt-2">
                  <input type="number" min="100" step="50" value="${cat.rate}"
                    data-rate-input="${cat.type}"
                    class="w-full px-3 py-1.5 rounded-lg bg-panel border border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-sky-500" />
                  <button type="button" data-apply-rate="${cat.type}"
                    class="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold shrink-0 transition cursor-pointer">
                    Apply
                  </button>
                </div>
              </div>
            `
            )
            .join("")}
        </div>
      </div>

      <!-- STAFF ACCOUNTS LIST (STAFF ONLY — RESET PASSWORD TO <ROLE><YEAR>) -->
      <div class="bg-panel border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h3 class="text-base font-bold text-slate-900 dark:text-white">Staff Accounts (${staffAccounts.length})</h3>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Resetting a staff account sets its password back to <span class="font-mono font-semibold">&lt;role&gt;${currentYear}</span>.
            </p>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th class="py-2.5 px-3">Name</th>
                <th class="py-2.5 px-3">Username</th>
                <th class="py-2.5 px-3">Role</th>
                <th class="py-2.5 px-3">Default Reset Value</th>
                <th class="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200 dark:divide-slate-800/70 text-xs">
              ${staffAccounts
                .map((u) => {
                  const roleKey = u.role;
                  const defaultPass = `${roleKey}${currentYear}`;
                  return `
                    <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                      <td class="py-3 px-3 font-semibold text-slate-900 dark:text-white">${u.name || u.username}</td>
                      <td class="py-3 px-3 font-mono text-slate-600 dark:text-slate-300">${u.username}</td>
                      <td class="py-3 px-3">
                        <span class="px-2 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 text-[11px] font-medium">
                          ${ROLE_LABELS[roleKey] || roleKey}
                        </span>
                      </td>
                      <td class="py-3 px-3 font-mono text-slate-500 dark:text-slate-400">${defaultPass}</td>
                      <td class="py-3 px-3 text-right">
                        <button type="button"
                          data-reset-user-id="${u.id}"
                          data-reset-username="${u.username}"
                          data-reset-role="${roleKey}"
                          class="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-xs font-semibold transition cursor-pointer">
                          Reset Password
                        </button>
                      </td>
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  // Open + Rooms Pop-up Modal
  const openAddRoomBtn = container.querySelector("#btn-open-add-room-modal");
  if (openAddRoomBtn && typeof helpers?.openModal === "function") {
    openAddRoomBtn.addEventListener("click", () => {
      const tierNames = Object.keys(ROOM_CATEGORY_INFO);
      const defaultTier = tierNames[0] || "Standard Room";
      const currSymbol = settings.currency || "₱";

      const getTierPreview = (tier) => {
        const currentRooms = Array.isArray(appState.rooms) ? appState.rooms : [];
        const nextNum = getNextRoomNumber(currentRooms);
        const sample = currentRooms.find((r) => r.type === tier);
        const info = ROOM_CATEGORY_INFO[tier] || { rate: 2500, floor: 1, description: "" };
        const rate = sample ? Number(sample.rate) : Number(info.rate);
        const floor = getFloorForRoomNumber(nextNum, sample?.floor ?? info.floor ?? 1);
        const desc = sample?.description || info.description || "";
        return { nextNum, rate, floor, desc };
      };

      const initial = getTierPreview(defaultTier);

      helpers.openModal(`
        <div class="space-y-4">
          <div class="flex items-center justify-between">
            <div>
              <h3 class="text-base font-bold text-slate-900 dark:text-white">Add New Room</h3>
              <p class="text-xs text-slate-500 dark:text-slate-400">
                Room number auto-increments from the latest room (e.g. 999 → 1000).
              </p>
            </div>
            <button type="button" id="close-add-room-modal"
              class="text-xs text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer">✕</button>
          </div>

          <form id="modal-add-room-form" class="space-y-3.5">
            <div>
              <label for="modal-room-tier" class="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Room Tier
              </label>
              <select id="modal-room-tier"
                class="w-full px-3.5 py-2 rounded-lg bg-obsidian border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500">
                ${tierNames
                  .map(
                    (t) => `<option value="${t}" ${t === defaultTier ? "selected" : ""}>${t}</option>`
                  )
                  .join("")}
              </select>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Auto Room Number
                </label>
                <input id="modal-room-number" type="text" readonly value="${initial.nextNum}"
                  class="w-full px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-800/70 border border-slate-300 dark:border-slate-700 text-sm font-mono font-bold text-sky-600 dark:text-sky-400" />
              </div>

              <div>
                <label class="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Nightly Rate (${currSymbol})
                </label>
                <input id="modal-room-rate" type="number" min="100" step="50" value="${initial.rate}"
                  class="w-full px-3.5 py-2 rounded-lg bg-obsidian border border-slate-300 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-sky-500" />
              </div>
            </div>

            <div class="text-xs text-slate-500 dark:text-slate-400 bg-obsidian border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-1">
              <div>Floor: <span id="modal-room-floor" class="font-mono font-semibold text-slate-800 dark:text-slate-200">${initial.floor}</span></div>
              <p id="modal-room-desc" class="text-[11px]">${initial.desc}</p>
            </div>

            <p id="modal-add-room-err" class="hidden text-xs text-rose-500 bg-rose-500/10 border border-rose-500/30 rounded-lg p-2"></p>

            <div class="flex justify-end gap-2 pt-1">
              <button type="button" id="cancel-add-room-modal"
                class="px-3.5 py-2 rounded-lg bg-slate-200 dark:bg-slate-800 text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" id="submit-modal-add-room"
                class="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer">
                Create Room
              </button>
            </div>
          </form>
        </div>
      `);

      const modalBackdrop = document.getElementById("modal-backdrop");
      const closeBtn = document.getElementById("close-add-room-modal");
      const cancelBtn = document.getElementById("cancel-add-room-modal");
      const tierEl = document.getElementById("modal-room-tier");
      const numEl = document.getElementById("modal-room-number");
      const rateEl = document.getElementById("modal-room-rate");
      const floorEl = document.getElementById("modal-room-floor");
      const descEl = document.getElementById("modal-room-desc");
      const errEl = document.getElementById("modal-add-room-err");
      const formEl = document.getElementById("modal-add-room-form");
      const submitEl = document.getElementById("submit-modal-add-room");

      const refreshModalPreview = () => {
        const preview = getTierPreview(tierEl.value);
        numEl.value = preview.nextNum;
        rateEl.value = preview.rate;
        floorEl.textContent = String(preview.floor);
        descEl.textContent = preview.desc;
      };

      tierEl.addEventListener("change", refreshModalPreview);

      if (closeBtn) closeBtn.onclick = () => helpers.closeModal();
      if (cancelBtn) cancelBtn.onclick = () => helpers.closeModal();

      formEl.addEventListener("submit", async (e) => {
        e.preventDefault();
        errEl.classList.add("hidden");

        const selectedTier = tierEl.value;
        const currentRooms = Array.isArray(appState.rooms) ? appState.rooms : [];
        const roomNumber = getNextRoomNumber(currentRooms);
        const rate = Number(rateEl.value);
        const info = ROOM_CATEGORY_INFO[selectedTier] || { floor: 1, description: "" };
        const sample = currentRooms.find((r) => r.type === selectedTier);
        const floor = getFloorForRoomNumber(roomNumber, sample?.floor ?? info.floor ?? 1);
        const description = sample?.description || info.description || "";

        if (!rate || rate <= 0) {
          errEl.textContent = "Please enter a valid nightly rate.";
          errEl.classList.remove("hidden");
          return;
        }

        submitEl.disabled = true;
        submitEl.textContent = "Creating...";

        try {
          const roomDoc = {
            id: `r${roomNumber}`,
            roomNumber,
            type: selectedTier,
            floor,
            rate,
            description,
            status: "available",
            rush: false,
            assignedTo: "",
            updatedBy: appState.user?.username || "admin"
          };

          await createRecord("rooms", roomDoc);

          if (!currentRooms.some((r) => String(r.roomNumber) === roomNumber || r.id === roomDoc.id)) {
            appState.rooms.push(roomDoc);
          }

          await helpers.logActivity?.(
            "Added Room",
            `Room ${roomNumber}`,
            `Tier: ${selectedTier}, Rate: ${currSymbol}${rate.toLocaleString()}`
          );

          helpers.closeModal();
          alert(`Added Room ${roomNumber} (${selectedTier}) at ${currSymbol}${rate.toLocaleString()}/night.`);
        } catch (err) {
          console.error("Add room error:", err);
          errEl.textContent = "Failed to add room: " + (err?.message || err);
          errEl.classList.remove("hidden");
          submitEl.disabled = false;
          submitEl.textContent = "Create Room";
        }
      });
    });
  }

  // Update default password preview when selected staff role changes
  const roleSelect = container.querySelector("#new-staff-role");
  const passInput = container.querySelector("#new-staff-password");
  const passPreview = container.querySelector("#default-pass-preview");
  if (roleSelect && passInput && passPreview) {
    roleSelect.addEventListener("change", () => {
      const def = `${roleSelect.value}${currentYear}`;
      passPreview.textContent = def;
      passInput.placeholder = def;
    });
  }

  // Create Staff Account (staff roles only)
  const createForm = container.querySelector("#create-staff-form");
  if (createForm) {
    createForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = container.querySelector("#new-staff-name").value.trim();
      const username = container.querySelector("#new-staff-username").value.trim().toLowerCase();
      const role = container.querySelector("#new-staff-role").value;
      const rawPass = container.querySelector("#new-staff-password").value.trim();

      if (!STAFF_ROLES.includes(role)) {
        alert("Only staff or administrator roles can be created here.");
        return;
      }

      if (!name || !username) {
        alert("Please enter both full name and username.");
        return;
      }

      const duplicate = (appState.staffUsers || []).some(
        (u) => String(u.username || "").trim().toLowerCase() === username
      );
      if (duplicate) {
        alert("That username already exists.");
        return;
      }

      const finalPlainPassword = rawPass || `${role}${currentYear}`;
      const hashedPassword = await hashPassword(finalPlainPassword);

      await createRecord("staff_users", {
        name,
        username,
        role,
        password: hashedPassword,
        active: true,
        createdAt: new Date().toISOString()
      });

      await helpers.logActivity?.(
        "Created Staff Account",
        username,
        `Role: ${ROLE_LABELS[role] || role}`
      );

      alert(`Staff account "${username}" created.\nPassword: ${finalPlainPassword}`);
    });
  }

  // Update Category Rates across matching rooms
  container.querySelectorAll("[data-apply-rate]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const catType = btn.dataset.applyRate;
      const input = container.querySelector(`[data-rate-input="${catType}"]`);
      const newRate = Number(input?.value);

      if (!newRate || newRate <= 0) {
        alert("Please enter a valid nightly rate.");
        return;
      }

      btn.disabled = true;
      btn.textContent = "Saving...";

      try {
        const matchingRooms = (appState.rooms || []).filter((r) => r.type === catType);
        await Promise.all(
          matchingRooms.map((r) => updateRecord("rooms", r.id, { rate: newRate }))
        );

        await helpers.logActivity?.(
          "Updated Room Category Rate",
          catType,
          `New rate: ${settings.currency || "₱"}${newRate.toLocaleString()} (${matchingRooms.length} rooms)`
        );

        alert(`Updated ${matchingRooms.length} ${catType}(s) to ${settings.currency || "₱"}${newRate.toLocaleString()}/night.`);
      } finally {
        btn.disabled = false;
        btn.textContent = "Apply";
      }
    });
  });

  // Reset Password Only (sets password to <role><currentYear>)
  container.querySelectorAll("[data-reset-user-id]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const userId = btn.dataset.resetUserId;
      const username = btn.dataset.resetUsername;
      const role = btn.dataset.resetRole;
      const defaultPassword = `${role}${new Date().getFullYear()}`;

      if (!confirm(`Reset password for "${username}" to "${defaultPassword}"?`)) {
        return;
      }

      btn.disabled = true;
      btn.textContent = "Resetting...";

      try {
        const hashed = await hashPassword(defaultPassword);
        await updateRecord("staff_users", userId, { password: hashed });

        await helpers.logActivity?.(
          "Reset Staff Password",
          username,
          `Reset to default (${defaultPassword})`
        );

        alert(`Password for "${username}" has been reset to: ${defaultPassword}`);
      } catch (err) {
        console.error("Password reset error:", err);
        alert("Failed to reset password: " + (err?.message || err));
      } finally {
        btn.disabled = false;
        btn.textContent = "Reset Password";
      }
    });
  });

  // Update Hotel & Tax Settings
  const settingsForm = container.querySelector("#hotel-settings-form");
  if (settingsForm) {
    settingsForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const hotelName = container.querySelector("#setting-hotel-name").value.trim() || "Hotel MS";
      const currency = container.querySelector("#setting-currency").value.trim() || "₱";
      const taxRate = Number(container.querySelector("#setting-tax").value) || 0;

      await updateRecord("settings", settings.id || "general", {
        hotelName,
        currency,
        taxRate
      });

      await helpers.logActivity?.(
        "Updated Hotel Settings",
        hotelName,
        `Tax: ${taxRate}%, Currency: ${currency}`
      );

      alert("Hotel settings updated.");
    });
  }

  // Clear Operational Data
  const clearBtn = container.querySelector("#btn-clear-operational-data");
  if (clearBtn && helpers.resetAllData) {
    clearBtn.addEventListener("click", async () => {
      if (!confirm("Clear all bookings, payments, and logs and reset all 120 rooms to Available?")) {
        return;
      }
      await helpers.resetAllData({ includeAccounts: false });
    });
  }
}
