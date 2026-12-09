import { createRecord, updateRecord } from "../services/db.js";

function fmtMoney(currency, val) {
  return `${currency}${Number(val || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function getEffectiveRoomStatus(room, bookings = []) {
  if (!room) return "available";
  if (room.status === "maintenance" || room.status === "out_of_service") {
    return room.status;
  }

  const activeBooking = bookings.find((b) => {
    const st = String(b.status || "").toLowerCase();
    if (st === "checked_out" || st === "cancelled" || st === "canceled") return false;
    return (
      (room.id && b.roomId === room.id) ||
      (room.roomNumber && String(b.roomNumber).trim() === String(room.roomNumber).trim())
    );
  });

  if (activeBooking) {
    return String(activeBooking.status || "").toLowerCase() === "checked_in"
      ? "occupied"
      : "reserved";
  }

  if (room.status === "occupied" || room.status === "reserved") {
    return "available";
  }

  return room.status || "available";
}

function escapeAttr(val) {
  return String(val ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function compressImageFileToDataUrl(file, maxWidth = 900, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file."));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result || ""));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

export function renderRoomGrid(container, state, helpers) {
  const { user, rooms = [], bookings = [], settings = [] } = state;
  const currency = settings[0]?.currency || "₱";
  const canManageRooms = ["admin", "front_desk", "housekeeping"].includes(user?.role);

  const sortedRooms = [...rooms].sort((a, b) =>
    String(a.roomNumber || "").localeCompare(String(b.roomNumber || ""), undefined, {
      numeric: true
    })
  );

  const counts = {
    available: 0,
    reserved: 0,
    occupied: 0,
    maintenance: 0
  };

  sortedRooms.forEach((r) => {
    const st = getEffectiveRoomStatus(r, bookings);
    if (st === "occupied") counts.occupied += 1;
    else if (st === "reserved") counts.reserved += 1;
    else if (st === "maintenance" || st === "out_of_service") counts.maintenance += 1;
    else counts.available += 1;
  });

  container.innerHTML = `
    <div class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-4 bg-panel border border-slate-800 rounded-2xl p-5 shadow-xl">
        <div>
          <h3 class="text-lg font-bold text-white">Room Grid (Live Status)</h3>
          <p class="text-xs text-slate-400 mt-0.5">Configure room preview details, manage maintenance states, and inspect live room availability</p>
        </div>

        <div class="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span class="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            ${counts.available} Available
          </span>
          <span class="px-3 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
            ${counts.reserved} Reserved
          </span>
          <span class="px-3 py-1 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30">
            ${counts.occupied} Occupied
          </span>
          <span class="px-3 py-1 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30">
            ${counts.maintenance} Maintenance
          </span>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        ${sortedRooms
          .map((r) => {
            const liveStatus = getEffectiveRoomStatus(r, bookings);
            const isMaintenance = liveStatus === "maintenance" || liveStatus === "out_of_service";
            const isOccupied = liveStatus === "occupied";
            const isReserved = liveStatus === "reserved";

            const activeBooking = bookings.find((b) => {
              const st = String(b.status || "").toLowerCase();
              if (st === "checked_out" || st === "cancelled" || st === "canceled") return false;
              return (
                (r.id && b.roomId === r.id) ||
                (r.roomNumber && String(b.roomNumber).trim() === String(r.roomNumber).trim())
              );
            });

            const badgeClass = isMaintenance
              ? "bg-rose-500/15 text-rose-300 border-rose-500/30"
              : isOccupied
              ? "bg-sky-500/15 text-sky-300 border-sky-500/30"
              : isReserved
              ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
              : "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";

            const title = r.subTier || r.type || "Room";
            const amenitiesList = Array.isArray(r.customAmenities)
              ? r.customAmenities
              : typeof r.customAmenities === "string" && r.customAmenities.trim()
              ? r.customAmenities.split(",").map((s) => s.trim()).filter(Boolean)
              : [];
            const photoSrc = r.imageUrl || r.image || r.photoUrl || "";

            return `
              <div class="bg-panel border border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-lg">
                <div class="space-y-2.5">
                  <div class="flex items-start justify-between gap-2">
                    <div>
                      <div class="flex items-center gap-2">
                        <h4 class="text-base font-bold text-white">Room ${r.roomNumber}</h4>
                        <span class="px-2.5 py-0.5 rounded-full text-[10px] font-semibold border capitalize ${badgeClass}">
                          ${liveStatus.replace("_", " ")}
                        </span>
                      </div>
                      <p class="text-xs text-slate-400 mt-0.5">${escapeAttr(title)}</p>
                    </div>
                    <span class="text-xs font-mono font-bold text-sky-300">
                      ${fmtMoney(currency, r.rate)}/n
                    </span>
                  </div>

                  ${
                    photoSrc
                      ? `<div class="rounded-xl overflow-hidden bg-obsidian border border-slate-800 h-32">
                          <img src="${escapeAttr(photoSrc)}" alt="Room ${escapeAttr(r.roomNumber)}"
                            class="w-full h-full object-cover"
                            onerror="this.parentElement.classList.add('hidden');" />
                        </div>`
                      : ""
                  }

                  ${
                    r.customSpecs
                      ? `<p class="text-[11px] font-medium text-sky-300/90">${escapeAttr(r.customSpecs)}</p>`
                      : ""
                  }

                  <p class="text-xs text-slate-300 leading-relaxed bg-obsidian/70 border border-slate-800/90 rounded-xl p-3">
                    ${r.description ? escapeAttr(r.description) : `<span class="italic text-slate-500">No description set yet.</span>`}
                  </p>

                  ${
                    amenitiesList.length > 0
                      ? `<div class="flex flex-wrap gap-1.5">
                          ${amenitiesList
                            .map(
                              (a) =>
                                `<span class="px-2 py-0.5 rounded-md bg-obsidian border border-slate-800 text-[10px] text-slate-300">${escapeAttr(a)}</span>`
                            )
                            .join("")}
                        </div>`
                      : ""
                  }

                  ${
                    activeBooking
                      ? `<p class="text-[11px] text-slate-400">
                          Guest: <strong class="text-slate-200">${escapeAttr(activeBooking.guestName)}</strong> (${activeBooking.checkIn} → ${activeBooking.checkOut})
                        </p>`
                      : ""
                  }
                </div>

                ${
                  canManageRooms
                    ? `<div class="flex items-center justify-end gap-2 pt-3 border-t border-slate-800/80">
                        <button type="button" data-edit-room="${r.id}"
                          class="px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 text-xs font-semibold cursor-pointer">
                          Edit Preview &amp; Room
                        </button>
                        ${
                          !isOccupied && !isReserved
                            ? isMaintenance
                              ? `<button type="button" data-clear-maint="${r.id}"
                                  class="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold cursor-pointer">
                                  Mark Available
                                </button>`
                              : `<button type="button" data-set-maint="${r.id}"
                                  class="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-semibold cursor-pointer">
                                  Maintenance
                                </button>`
                            : ""
                        }
                      </div>`
                    : ""
                }
              </div>
            `;
          })
          .join("")}
      </div>
    </div>
  `;

  if (!canManageRooms) return;

  container.querySelectorAll("[data-edit-room]").forEach((btn) => {
    btn.onclick = () => {
      const room = rooms.find((x) => x.id === btn.dataset.editRoom);
      if (!room) return;

      const currentStatus = getEffectiveRoomStatus(room, bookings);
      const isOccupiedOrReserved = currentStatus === "occupied" || currentStatus === "reserved";
      const currentAmenitiesText = Array.isArray(room.customAmenities)
        ? room.customAmenities.join(", ")
        : room.customAmenities || "";
      const currentImageSrc = room.imageUrl || room.image || room.photoUrl || "";
      const isDataUrl = currentImageSrc.startsWith("data:");

      helpers.openModal(`
        <div class="space-y-4 max-h-[85vh] overflow-y-auto pr-1">
          <div class="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h3 class="text-base font-bold text-white">Edit Room Preview — Room ${room.roomNumber}</h3>
              <p class="text-xs text-slate-400">${escapeAttr(room.subTier || room.type || "Room")} • Updates Selected Room Preview in Guest Portal</p>
            </div>
            <button type="button" id="close-room-edit-modal" class="text-xs text-slate-400 hover:text-white cursor-pointer">✕</button>
          </div>

          <form id="room-config-form" class="space-y-3.5">
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Room Image (URL or Upload from Device)</label>
              <div class="flex flex-col sm:flex-row gap-2">
                <input id="rc-image-url" type="text"
                  value="${escapeAttr(isDataUrl ? "" : currentImageSrc)}"
                  placeholder="Paste image URL or upload from device..."
                  class="flex-1 px-3.5 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-400" />
                <label class="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-sky-300 text-center cursor-pointer shrink-0">
                  Upload File
                  <input id="rc-image-file" type="file" accept="image/*" class="hidden" />
                </label>
                <button type="button" id="rc-clear-image"
                  class="px-3 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs font-semibold text-rose-300 cursor-pointer shrink-0">
                  Clear
                </button>
              </div>
              <p id="rc-image-status" class="text-[11px] text-slate-400 mt-1">
                ${isDataUrl ? "Uploaded image attached (ready to save)." : currentImageSrc ? "Using image URL." : "No image set."}
              </p>

              <div class="mt-2 rounded-xl overflow-hidden bg-obsidian border border-slate-800 h-36 flex items-center justify-center">
                <img id="rc-image-preview" src="${escapeAttr(currentImageSrc)}" alt="Room preview"
                  class="w-full h-full object-cover ${currentImageSrc ? "" : "hidden"}"
                  onerror="this.classList.add('hidden'); document.getElementById('rc-image-empty').classList.remove('hidden');" />
                <span id="rc-image-empty" class="text-xs text-slate-500 ${currentImageSrc ? "hidden" : ""}">No room image selected</span>
              </div>
            </div>

            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Room Specs Line</label>
              <input id="rc-specs" type="text" value="${escapeAttr(room.customSpecs || "")}"
                placeholder="e.g. 1 Queen Bed • Up to 2 Guests • 24 sqm"
                class="w-full px-3.5 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-400" />
            </div>

            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Room Description</label>
              <textarea id="rc-desc" rows="3" placeholder="e.g. Budget-friendly option with essential amenities and standard views."
                class="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-400">${escapeAttr(room.description || "")}</textarea>
            </div>

            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Amenity Tags (Comma-Separated)</label>
              <input id="rc-amenities" type="text" value="${escapeAttr(currentAmenitiesText)}"
                placeholder="Free Wi-Fi, Smart TV, Air Conditioning, En-suite Shower"
                class="w-full px-3.5 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-400" />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Nightly Rate (${currency})</label>
                <input id="rc-rate" type="number" min="0" step="0.01" required value="${Number(room.rate || 0)}"
                  class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs font-mono text-white" />
              </div>
              <div>
                <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Preview Badge</label>
                <input id="rc-badge" type="text" value="${escapeAttr(room.customBadge || "")}"
                  placeholder="e.g. Cozy & Essential"
                  class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white" />
              </div>
              <div>
                <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Room Status</label>
                <select id="rc-status" ${isOccupiedOrReserved ? "disabled" : ""}
                  class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white disabled:opacity-50">
                  <option value="available" ${currentStatus === "available" ? "selected" : ""}>Available</option>
                  <option value="maintenance" ${currentStatus === "maintenance" || currentStatus === "out_of_service" ? "selected" : ""}>Maintenance</option>
                  ${isOccupiedOrReserved ? `<option value="${currentStatus}" selected>${currentStatus.replace("_", " ")} (Active Booking)</option>` : ""}
                </select>
              </div>
            </div>

            <div class="flex justify-end gap-2 pt-2">
              <button type="button" id="cancel-room-edit-modal" class="px-3.5 py-2 rounded-lg bg-slate-800 text-xs font-semibold text-slate-300 cursor-pointer">Cancel</button>
              <button type="submit" class="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer">
                Save Preview Changes
              </button>
            </div>
          </form>
        </div>
      `);

      let selectedImageValue = currentImageSrc;

      const urlInput = document.getElementById("rc-image-url");
      const fileInput = document.getElementById("rc-image-file");
      const clearImgBtn = document.getElementById("rc-clear-image");
      const imgStatus = document.getElementById("rc-image-status");
      const previewImg = document.getElementById("rc-image-preview");
      const emptyLabel = document.getElementById("rc-image-empty");

      function syncPreviewImage(src, statusText = "") {
        selectedImageValue = src || "";
        if (imgStatus && statusText) {
          imgStatus.textContent = statusText;
        }
        if (!previewImg || !emptyLabel) return;
        if (!selectedImageValue) {
          previewImg.removeAttribute("src");
          previewImg.classList.add("hidden");
          emptyLabel.classList.remove("hidden");
          return;
        }
        emptyLabel.classList.add("hidden");
        previewImg.classList.remove("hidden");
        previewImg.src = selectedImageValue;
      }

      if (urlInput) {
        urlInput.oninput = () => {
          const val = urlInput.value.trim();
          syncPreviewImage(val, val ? "Using image URL." : "No image set.");
        };
      }

      if (fileInput) {
        fileInput.onchange = async () => {
          const file = fileInput.files?.[0];
          if (!file) return;
          try {
            const compressedDataUrl = await compressImageFileToDataUrl(file);
            if (urlInput) urlInput.value = "";
            syncPreviewImage(compressedDataUrl, `Uploaded "${file.name}" (ready to save).`);
          } catch (err) {
            alert(err?.message || "Could not process selected image.");
          }
        };
      }

      if (clearImgBtn) {
        clearImgBtn.onclick = () => {
          if (urlInput) urlInput.value = "";
          if (fileInput) fileInput.value = "";
          syncPreviewImage("", "No image set.");
        };
      }

      document.getElementById("close-room-edit-modal").onclick = () => helpers.closeModal();
      document.getElementById("cancel-room-edit-modal").onclick = () => helpers.closeModal();

      document.getElementById("room-config-form").onsubmit = async (e) => {
        e.preventDefault();
        const customSpecs = document.getElementById("rc-specs")?.value.trim() || "";
        const newDesc = document.getElementById("rc-desc")?.value.trim() || "";
        const rawAmenities = document.getElementById("rc-amenities")?.value || "";
        const customAmenities = rawAmenities
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean);
        const newRate = Math.max(0, Number(document.getElementById("rc-rate")?.value ?? room.rate ?? 0));
        const customBadge = document.getElementById("rc-badge")?.value.trim() || "";
        const statusSelect = document.getElementById("rc-status");
        const chosenStatus = isOccupiedOrReserved
          ? currentStatus
          : statusSelect?.value === "maintenance"
          ? "maintenance"
          : "available";

        const finalImage = (urlInput?.value.trim() || selectedImageValue || "").trim();
        const nowIso = new Date().toISOString();

        await updateRecord("rooms", room.id, {
          imageUrl: finalImage,
          image: finalImage,
          customSpecs,
          description: newDesc,
          customAmenities,
          customBadge,
          rate: newRate,
          status: chosenStatus,
          rush: false,
          updatedAt: nowIso
        });

        await createRecord("audit_logs", {
          action: "Updated Room Preview & Configuration",
          target: `Room ${room.roomNumber}`,
          details: `Rate: ${fmtMoney(currency, newRate)} • Status: ${chosenStatus} • Specs: ${customSpecs || "None"} • Amenities: ${customAmenities.join(", ") || "None"} • Image: ${finalImage ? (finalImage.startsWith("data:") ? "Uploaded File" : finalImage) : "None"}`,
          actorName: user.name,
          actorUsername: user.username,
          actorRole: user.role,
          createdAt: nowIso
        });

        helpers.closeModal();
      };
    };
  });

  container.querySelectorAll("[data-set-maint]").forEach((btn) => {
    btn.onclick = async () => {
      const room = rooms.find((x) => x.id === btn.dataset.setMaint);
      if (!room) return;
      const nowIso = new Date().toISOString();

      await updateRecord("rooms", room.id, {
        status: "maintenance",
        rush: false,
        updatedAt: nowIso
      });

      await createRecord("audit_logs", {
        action: "Set Room to Maintenance",
        target: `Room ${room.roomNumber}`,
        details: "Room marked as maintenance and excluded from availability",
        actorName: user.name,
        actorUsername: user.username,
        actorRole: user.role,
        createdAt: nowIso
      });
    };
  });

  container.querySelectorAll("[data-clear-maint]").forEach((btn) => {
    btn.onclick = async () => {
      const room = rooms.find((x) => x.id === btn.dataset.clearMaint);
      if (!room) return;
      const nowIso = new Date().toISOString();

      await updateRecord("rooms", room.id, {
        status: "available",
        rush: false,
        updatedAt: nowIso
      });

      await createRecord("audit_logs", {
        action: "Cleared Room Maintenance",
        target: `Room ${room.roomNumber}`,
        details: "Room returned to available status",
        actorName: user.name,
        actorUsername: user.username,
        actorRole: user.role,
        createdAt: nowIso
      });
    };
  });
}
