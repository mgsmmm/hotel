import { createRecord, updateRecord } from "../services/db.js";

const ROLE_LABELS = {
  admin: "Administrator",
  front_desk: "Front Desk Staff",
  housekeeping: "Housekeeping Staff",
  guest: "Hotel Guest"
};

export function renderAdminSettings(container, state) {
  const { rooms, staffUsers, settings } = state;
  const cfg = settings[0] || { id: "general", taxRate: 12, currency: "₱", hotelName: "HotelOS Grand" };

  container.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div class="bg-panel border border-slate-800 rounded-2xl p-5">
        <h3 class="text-base font-bold text-white mb-3">Staff & Guest Accounts</h3>
        <div class="space-y-2 mb-4">
          ${staffUsers
            .map(
              (u) => `
              <div class="flex justify-between items-center p-2.5 rounded-lg bg-obsidian border border-slate-800 text-xs">
                <div>
                  <p class="font-semibold text-white">${u.name}</p>
                  <p class="text-slate-400">${u.username}</p>
                </div>
                <span class="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300">${ROLE_LABELS[u.role] || u.role}</span>
              </div>
            `
            )
            .join("")}
        </div>
        <form id="add-user-form" class="space-y-2.5 pt-3 border-t border-slate-800">
          <p class="text-xs font-semibold text-slate-300">Add New Account</p>
          <input id="nu-name" required placeholder="Full Name" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white" />
          <input id="nu-user" required placeholder="Username (e.g. juan123staff)" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white" />
          <input id="nu-pass" required value="mercado0919" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white" />
          <select id="nu-role" class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white">
            <option value="admin">Administrator</option>
            <option value="front_desk">Front Desk Staff</option>
            <option value="housekeeping">Housekeeping Staff</option>
            <option value="guest">Hotel Guest</option>
          </select>
          <button type="submit" class="w-full py-2 rounded-lg bg-sky-500 text-slate-950 font-semibold text-xs cursor-pointer">Save User</button>
        </form>
      </div>

      <div class="bg-panel border border-slate-800 rounded-2xl p-5">
        <h3 class="text-base font-bold text-white mb-3">Room Rates & Tax</h3>
        <form id="tax-form" class="flex gap-2 mb-5">
          <input id="cfg-tax" type="number" value="${cfg.taxRate}" class="w-24 px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white" />
          <button type="submit" class="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-xs cursor-pointer">Update Tax %</button>
        </form>
        <div class="space-y-2">
          ${rooms
            .map(
              (r) => `
              <div class="flex justify-between items-center p-2.5 rounded-lg bg-obsidian border border-slate-800 text-xs">
                <span class="text-white font-semibold">Room ${r.roomNumber} (${r.type})</span>
                <span class="text-slate-300">${cfg.currency}${Number(r.rate).toLocaleString()}/night</span>
              </div>
            `
            )
            .join("")}
        </div>
      </div>
    </div>
  `;

  document.getElementById("add-user-form").onsubmit = async (e) => {
    e.preventDefault();
    await createRecord("staff_users", {
      name: document.getElementById("nu-name").value.trim(),
      username: document.getElementById("nu-user").value.trim().toLowerCase(),
      password: document.getElementById("nu-pass").value.trim(),
      role: document.getElementById("nu-role").value
    });
  };
  document.getElementById("tax-form").onsubmit = async (e) => {
    e.preventDefault();
    await updateRecord("settings", cfg.id, { taxRate: Number(document.getElementById("cfg-tax").value) });
    alert("Tax rate updated!");
  };
}
