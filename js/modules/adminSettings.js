import {
  createRecord,
  updateRecord,
  hashPassword
} from "../services/db.js";

const TIER_DEFAULTS = [
  {
    type: "Standard Room",
    rate: 2500,
    floor: 1,
    description: "Budget-friendly option with essential amenities and standard views."
  },
  {
    type: "Superior Room",
    rate: 3200,
    floor: 2,
    description: "Positioned between Standard and Deluxe in size, comfort, and view."
  },
  {
    type: "Deluxe Room",
    rate: 3800,
    floor: 3,
    description: "Larger layout on a higher floor offering city or garden views."
  },
  {
    type: "Executive / Club Room",
    rate: 4800,
    floor: 4,
    description: "Business-ready room with dedicated workspace and executive lounge access."
  },
  {
    type: "Family Room",
    rate: 5500,
    floor: 5,
    description: "Spacious multi-bed setup designed to comfortably sleep parents and kids together."
  },
  {
    type: "Junior Suite / Studio",
    rate: 6800,
    floor: 6,
    description: "Oversized single room with a distinct sitting/lounge area and compact kitchenette."
  },
  {
    type: "Suite",
    rate: 9500,
    floor: 7,
    description: "Separate living room and bedroom area (One-Bedroom, Executive, and Presidential tiers)."
  }
];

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

function getTierMeta(tierName, rooms = []) {
  const fallback = TIER_DEFAULTS.find((t) => t.type === tierName) || {
    type: tierName,
    rate: 2500,
    floor: 1,
    description: `${tierName} with standard hotel amenities.`
  };

  const matchingRoom = rooms.find((r) => r.type === tierName);
  const rate =
    typeof matchingRoom?.rate === "number" && matchingRoom.rate > 0
      ? matchingRoom.rate
      : fallback.rate;
  const description = matchingRoom?.description || fallback.description;
  const defaultFloor =
    typeof matchingRoom?.floor === "number" && matchingRoom.floor > 0
      ? matchingRoom.floor
      : fallback.floor;

  return { type: tierName, rate, description, defaultFloor };
}

export function renderAdminSettings(container, appState, helpers) {
  const rooms = Array.isArray(appState.rooms) ? appState.rooms : [];
  const staffUsers = Array.isArray(appState.staffUsers) ? appState.staffUsers : [];

  const allTiers = Array.from(
    new Set([
      ...TIER_DEFAULTS.map((t) => t.type),
      ...rooms.map((r) => r.type).filter(Boolean)
    ])
  );

  const initialTier = allTiers[0] || "Standard Room";
  const initialMeta = getTierMeta(initialTier, rooms);
  const nextRoomNum = getNextRoomNumber(rooms);

  container.innerHTML = `
    <div class="space-y-6">
      <!-- + ADD ROOM SECTION -->
      <section class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 shadow-sm">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h2 class="text-base font-bold text-slate-900 dark:text-white">+ Add Room</h2>
            <p class="text-xs text-slate-500 dark:text-slate-400">
              Select a room tier. Room numbers auto-increment from the highest existing room number (e.g., 999 → 1000).
            </p>
          </div>
          <span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-sky-500/15 text-sky-600 dark:text-sky-300 border border-sky-500/30">
            Total Rooms: <span id="admin-total-rooms-count" class="ml-1 font-mono">${rooms.length}</span>
          </span>
        </div>

        <form id="admin-add-room-form" class="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
          <div class="sm:col-span-2">
            <label for="add-room-tier" class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Room Tier
            </label>
            <select
              id="add-room-tier"
              class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
            >
              ${allTiers
                .map(
                  (tier) =>
                    `<option value="${tier}" ${tier === initialTier ? "selected" : ""}>${tier}</option>`
                )
                .join("")}
            </select>
          </div>

          <div>
            <label for="add-room-number-preview" class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Next Room Number (Auto)
            </label>
            <input
              id="add-room-number-preview"
              type="text"
              readonly
              value="${nextRoomNum}"
              class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-sm font-mono font-bold text-sky-600 dark:text-sky-400 cursor-not-allowed"
            />
          </div>

          <div>
            <button
              type="submit"
              id="add-room-submit-btn"
              class="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition cursor-pointer"
            >
              + Add Room
            </button>
          </div>
        </form>

        <div id="add-room-tier-summary" class="mt-3 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap gap-4">
          <span>Tier: <strong id="tier-meta-name" class="text-slate-800 dark:text-slate-200">${initialMeta.type}</strong></span>
          <span>Nightly Rate: <strong id="tier-meta-rate" class="font-mono text-emerald-600 dark:text-emerald-400">₱${initialMeta.rate.toLocaleString()}</strong></span>
          <span>Floor: <strong id="tier-meta-floor" class="font-mono text-slate-800 dark:text-slate-200">${initialMeta.defaultFloor}</strong></span>
        </div>
        <p id="add-room-feedback" class="hidden mt-3 text-xs rounded-lg px-3 py-2"></p>
      </section>

      <!-- ROOM CATEGORY NIGHTLY RATES -->
      <section class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 shadow-sm">
        <div class="mb-4">
          <h2 class="text-base font-bold text-slate-900 dark:text-white">Room Category Nightly Rates</h2>
          <p class="text-xs text-slate-500 dark:text-slate-400">
            Update nightly rates across all rooms in each category.
          </p>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          ${allTiers
            .map((tierName) => {
              const count = rooms.filter((r) => r.type === tierName).length;
              const meta = getTierMeta(tierName, rooms);
              return `
                <div class="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div class="flex items-center justify-between gap-2 mb-1">
                      <h3 class="text-sm font-bold text-slate-900 dark:text-white">${tierName}</h3>
                      <span class="text-[11px] font-mono px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        ${count} rooms
                      </span>
                    </div>
                    <p class="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">${meta.description}</p>
                  </div>

                  <div class="flex items-center gap-2">
                    <input
                      type="number"
                      min="1"
                      step="50"
                      data-rate-input="${tierName}"
                      value="${meta.rate}"
                      class="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                    />
                    <button
                      type="button"
                      data-apply-rate="${tierName}"
                      class="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold transition cursor-pointer shrink-0"
                    >
                      Apply
                    </button>
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>
      </section>

      <!-- STAFF ACCOUNTS LIST -->
      <section class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 shadow-sm">
        <div class="mb-4">
          <h2 class="text-base font-bold text-slate-900 dark:text-white">Staff &amp; Accounts (${staffUsers.length})</h2>
          <p class="text-xs text-slate-500 dark:text-slate-400">
            Resetting a staff account sets its password back to &lt;role&gt;2026.
          </p>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs">
            <thead>
              <tr class="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[11px]">
                <th class="py-2.5 px-3">Name</th>
                <th class="py-2.5 px-3">Username</th>
                <th class="py-2.5 px-3">Role</th>
                <th class="py-2.5 px-3">Default Reset Value</th>
                <th class="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200/70 dark:divide-slate-800/70">
              ${staffUsers
                .map((u) => {
                  const role = u.role || "staff";
                  return `
                    <tr>
                      <td class="py-2.5 px-3 font-medium text-slate-900 dark:text-white">${u.name || u.username}</td>
                      <td class="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300">${u.username}</td>
                      <td class="py-2.5 px-3 text-slate-600 dark:text-slate-300">${role}</td>
                      <td class="py-2.5 px-3 font-mono text-slate-500 dark:text-slate-400">${role}2026</td>
                      <td class="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          data-reset-user="${u.id}"
                          class="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-sky-500/20 text-slate-800 dark:text-slate-200 text-[11px] font-semibold transition cursor-pointer"
                        >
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
      </section>
    </div>
  `;

  const tierSelect = document.getElementById("add-room-tier");
  const nextNumInput = document.getElementById("add-room-number-preview");
  const tierNameEl = document.getElementById("tier-meta-name");
  const tierRateEl = document.getElementById("tier-meta-rate");
  const tierFloorEl = document.getElementById("tier-meta-floor");
  const feedbackEl = document.getElementById("add-room-feedback");
  const addRoomForm = document.getElementById("admin-add-room-form");
  const addRoomBtn = document.getElementById("add-room-submit-btn");

  function syncTierPreview() {
    const currentRooms = Array.isArray(appState.rooms) ? appState.rooms : [];
    const selectedTier = tierSelect.value;
    const meta = getTierMeta(selectedTier, currentRooms);
    const computedNext = getNextRoomNumber(currentRooms);

    nextNumInput.value = computedNext;
    tierNameEl.textContent = meta.type;
    tierRateEl.textContent = `₱${meta.rate.toLocaleString()}`;
    tierFloorEl.textContent = String(meta.defaultFloor);
  }

  tierSelect.addEventListener("change", syncTierPreview);

  addRoomForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    feedbackEl.classList.add("hidden");
    addRoomBtn.disabled = true;
    addRoomBtn.textContent = "Adding...";

    try {
      const currentRooms = Array.isArray(appState.rooms) ? appState.rooms : [];
      const selectedTier = tierSelect.value;
      const meta = getTierMeta(selectedTier, currentRooms);
      const roomNumber = getNextRoomNumber(currentRooms);

      const newRoomPayload = {
        id: `r${roomNumber}`,
        roomNumber,
        type: selectedTier,
        floor: meta.defaultFloor,
        rate: meta.rate,
        description: meta.description,
        status: "available",
        rush: false,
        assignedTo: "",
        updatedBy: appState.user?.username || "admin"
      };

      await createRecord("rooms", newRoomPayload);

      if (typeof helpers?.logActivity === "function") {
        await helpers.logActivity(
          "Added Room",
          `Room ${roomNumber}`,
          `Tier: ${selectedTier}, Rate: ₱${meta.rate}`
        );
      }

      feedbackEl.textContent = `Added Room ${roomNumber} under ${selectedTier} (₱${meta.rate.toLocaleString()}/night).`;
      feedbackEl.className =
        "mt-3 text-xs rounded-lg px-3 py-2 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30";
      feedbackEl.classList.remove("hidden");
      syncTierPreview();
    } catch (err) {
      console.error("Add room error:", err);
      feedbackEl.textContent = `Failed to add room: ${err?.message || err}`;
      feedbackEl.className =
        "mt-3 text-xs rounded-lg px-3 py-2 bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30";
      feedbackEl.classList.remove("hidden");
    } finally {
      addRoomBtn.disabled = false;
      addRoomBtn.textContent = "+ Add Room";
    }
  });

  container.querySelectorAll("[data-apply-rate]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const tierName = btn.dataset.applyRate;
      const input = container.querySelector(`[data-rate-input="${tierName}"]`);
      const nextRate = Number(input?.value);
      if (!nextRate || nextRate <= 0) {
        alert("Please enter a valid positive rate.");
        return;
      }

      const matchingRooms = rooms.filter((r) => r.type === tierName);
      for (const room of matchingRooms) {
        await updateRecord("rooms", room.id, { rate: nextRate });
      }

      if (typeof helpers?.logActivity === "function") {
        await helpers.logActivity(
          "Updated Category Rate",
          tierName,
          `New rate: ₱${nextRate} across ${matchingRooms.length} rooms`
        );
      }

      alert(`Updated ${tierName} rate to ₱${nextRate.toLocaleString()}.`);
    });
  });

  container.querySelectorAll("[data-reset-user]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const userId = btn.dataset.resetUser;
      const targetUser = staffUsers.find((u) => u.id === userId);
      if (!targetUser) return;
      const defaultPass = `${targetUser.role || "staff"}2026`;
      const hashed = await hashPassword(defaultPass);
      await updateRecord("staff_users", targetUser.id, { password: hashed });

      if (typeof helpers?.logActivity === "function") {
        await helpers.logActivity(
          "Reset User Password",
          targetUser.username,
          `Reset to default ${defaultPass}`
        );
      }

      alert(`Password for ${targetUser.username} reset to "${defaultPass}".`);
    });
  });
}
