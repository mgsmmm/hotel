import { updateRecord } from "../services/db.js";

export function renderHousekeeping(container, state) {
  const { user, rooms, staffUsers } = state;
  const canMarkClean = ["admin", "housekeeping"].includes(user.role);
  const canRush = ["admin", "front_desk"].includes(user.role);
  const canAssign = user.role === "admin";
  const hkStaff = staffUsers.filter((s) => s.role === "housekeeping");
  const queue = rooms.filter((r) => r.status === "dirty" || r.status === "maintenance");

  container.innerHTML = `
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      ${
        queue.length === 0
          ? `<div class="col-span-full bg-panel border border-slate-800 rounded-2xl p-8 text-center text-sm text-emerald-400">All rooms are clean and ready!</div>`
          : queue
              .map(
                (r) => `
                <div class="bg-panel border ${r.rush ? "border-rose-500/60" : "border-slate-800"} rounded-2xl p-5">
                  <div class="flex justify-between items-center mb-2">
                    <span class="text-lg font-bold text-white">Room ${r.roomNumber}</span>
                    <span class="text-[11px] px-2.5 py-0.5 rounded-full capitalize ${r.status === "dirty" ? "bg-amber-500/15 text-amber-300" : "bg-rose-500/15 text-rose-300"}">${r.status}</span>
                  </div>
                  <p class="text-xs text-slate-400 mb-3">Assigned: <strong class="text-slate-200">${r.assignedTo || "Unassigned"}</strong></p>
                  ${
                    canAssign
                      ? `<select data-assign="${r.id}" class="w-full mb-3 px-2.5 py-1.5 rounded-lg bg-obsidian border border-slate-700 text-xs text-white">
                          <option value="">-- Assign Attendant --</option>
                          ${hkStaff.map((s) => `<option value="${s.name}" ${r.assignedTo === s.name ? "selected" : ""}>${s.name}</option>`).join("")}
                        </select>`
                      : ""
                  }
                  <div class="flex flex-wrap gap-2">
                    ${canMarkClean ? `<button data-clean="${r.id}" class="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs cursor-pointer">Mark Clean</button>` : ""}
                    ${canRush ? `<button data-rush="${r.id}" class="px-3 py-1.5 rounded-lg bg-rose-500/15 text-rose-300 border border-rose-500/30 text-xs cursor-pointer">${r.rush ? "Clear Rush" : "Flag Rush"}</button>` : ""}
                  </div>
                </div>
              `
              )
              .join("")
      }
    </div>
  `;

  container.querySelectorAll("[data-clean]").forEach((b) => {
    b.onclick = () => updateRecord("rooms", b.dataset.clean, { status: "available", rush: false });
  });
  container.querySelectorAll("[data-rush]").forEach((b) => {
    b.onclick = () => {
      const rm = rooms.find((r) => r.id === b.dataset.rush);
      updateRecord("rooms", rm.id, { rush: !rm.rush });
    };
  });
  container.querySelectorAll("[data-assign]").forEach((s) => {
    s.onchange = () => updateRecord("rooms", s.dataset.assign, { assignedTo: s.value });
  });
}
