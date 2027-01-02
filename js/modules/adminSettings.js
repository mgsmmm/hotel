import {
  createRecord,
  updateRecord,
  deleteRecord,
  hashPassword,
  ROOM_CATEGORY_INFO
} from "../services/db.js";
import {
  FALLBACK_TIERS,
  escapeAttr,
  getTierKey,
  getTierPreviewDocId,
  compressImageFileToDataUrl
} from "./roomGrid.js";

const ROLE_LABELS = {
  admin: "Administrator",
  front_desk: "Front Desk Staff",
  housekeeping: "Housekeeping Staff",
  guest: "Hotel Guest"
};

const STAFF_ROLES = ["admin", "front_desk", "housekeeping"];

const GMAIL_REGEX = /^[a-z0-9._%+-]+@[^\s@]+\.[a-z]{2,}$/i;
const PH_MOBILE_REGEX = /^09\d{9}$/;

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function normalizePhMobile(raw = "") {
  return String(raw || "").replace(/[\s-]/g, "").trim();
}

function formatPhSmsDisplay(raw = "") {
  const clean = normalizePhMobile(raw);
  if (!clean) return "";
  if (clean.startsWith("+63")) return clean;
  if (clean.startsWith("09") && clean.length === 11) {
    return `+63${clean.slice(1)}`;
  }
  return clean;
}

function getSavedTierSuggestion(tierName, appState = {}) {
  const cleanTier = String(tierName || "").trim().toLowerCase();
  if (!cleanTier) return "";

  const auditLogs = Array.isArray(appState.auditLogs) ? appState.auditLogs : [];
  const latestAudit = [...auditLogs]
    .filter(
      (a) =>
        a.action === "Updated Tier Preview" &&
        a.previewData &&
        String(a.previewData.tier || a.target || "")
          .trim()
          .toLowerCase() === cleanTier
    )
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))[0];

  const previewRec = (Array.isArray(appState.roomPreviews) ? appState.roomPreviews : []).find(
    (p) => String(p.tier || p.subTier || p.type || "").trim().toLowerCase() === cleanTier
  );

  return String(
    latestAudit?.previewData?.tierSuggestion ??
      latestAudit?.previewData?.suggestion ??
      previewRec?.tierSuggestion ??
      previewRec?.suggestion ??
      ""
  ).trim();
}

const SUITE_SUBTIERS = {
  "One-Bedroom Suite": {
    rate: 9500,
    description: "One-Bedroom Suite — Separate living area and bedroom with panoramic city views."
  },
  "Executive Suite": {
    rate: 13000,
    description: "Executive Suite — Separate living area and bedroom with panoramic city views."
  },
  "Presidential Suite": {
    rate: 18000,
    description: "Presidential Suite — Separate living area and bedroom with panoramic city views."
  }
};

const TIER_FLOOR_RANGES = {
  "Standard Room": [
    { floor: 1, min: 101, max: 199 },
    { floor: 2, min: 201, max: 299 }
  ],
  "Superior Room": [{ floor: 3, min: 301, max: 399 }],
  "Deluxe Room": [{ floor: 4, min: 401, max: 499 }],
  "Executive / Club Room": [{ floor: 5, min: 501, max: 599 }],
  "Family Room": [{ floor: 6, min: 601, max: 699 }],
  "Junior Suite / Studio": [{ floor: 7, min: 701, max: 799 }],
  "One-Bedroom Suite": [{ floor: 8, min: 801, max: 899 }],
  "Executive Suite": [{ floor: 8, min: 801, max: 899 }],
  "Presidential Suite": [{ floor: 8, min: 801, max: 899 }]
};

function matchesCategoryOrTier(room, name) {
  if (!room || !name) return false;
  return room.subTier === name || room.type === name;
}

function getTierRanges(tierName) {
  if (TIER_FLOOR_RANGES[tierName]) {
    return TIER_FLOOR_RANGES[tierName];
  }
  const fallbackFloor = Number(ROOM_CATEGORY_INFO[tierName]?.floor) || 1;
  const clamped = Math.min(Math.max(fallbackFloor, 1), 8);
  return [{ floor: clamped, min: clamped * 100 + 1, max: clamped * 100 + 99 }];
}

function parseRoomNum(val) {
  const match = String(val ?? "").match(/\d+/);
  return match ? parseInt(match[0], 10) : NaN;
}

function getNextRoomForTier(tierName, rooms = []) {
  const ranges = getTierRanges(tierName);
  const lastRange = ranges[ranges.length - 1];
  const usedNumbers = new Set(
    (Array.isArray(rooms) ? rooms : [])
      .map((r) => parseRoomNum(r?.roomNumber ?? r?.id))
      .filter((n) => !Number.isNaN(n))
  );

  for (const range of ranges) {
    let maxInRange = range.min - 1;
    for (const r of Array.isArray(rooms) ? rooms : []) {
      if (!matchesCategoryOrTier(r, tierName)) continue;
      const n = parseRoomNum(r?.roomNumber ?? r?.id);
      if (!Number.isNaN(n) && n >= range.min && n <= range.max && n > maxInRange) {
        maxInRange = n;
      }
    }

    for (let candidate = Math.max(range.min, maxInRange + 1); candidate <= range.max; candidate++) {
      if (candidate % 100 === 0) continue;
      if (!usedNumbers.has(candidate)) {
        return {
          roomNumber: String(candidate),
          floor: range.floor,
          rangeLabel: `${range.min}–${range.max}`,
          full: false
        };
      }
    }

    for (let candidate = range.min; candidate <= range.max; candidate++) {
      if (candidate % 100 === 0) continue;
      if (!usedNumbers.has(candidate)) {
        return {
          roomNumber: String(candidate),
          floor: range.floor,
          rangeLabel: `${range.min}–${range.max}`,
          full: false
        };
      }
    }
  }

  return {
    roomNumber: "",
    floor: lastRange.floor,
    rangeLabel: `${ranges[0].min}–${lastRange.max}`,
    full: true
  };
}

function openDeleteUsersSecurityGate(container, appState, helpers) {
  const currentUser = appState.user || {};
  const currentUsername = String(currentUser.username || "").trim().toLowerCase();
  const isRootAdmin = currentUsername === "mark123admin";
  const currentYear = new Date().getFullYear();

  const allRecords = Array.isArray(appState.staffUsers) ? appState.staffUsers : [];
  const fullAdminRecord =
    allRecords.find((u) => String(u.username || "").trim().toLowerCase() === currentUsername) ||
    currentUser;

  const adminGmail = String(fullAdminRecord.email || currentUser.email || "").trim();
  const adminSms = formatPhSmsDisplay(fullAdminRecord.phone || currentUser.phone || "");

  async function verifyAdminPassword(plainPassword) {
    const clean = String(plainPassword || "").trim();
    if (!clean) return false;

    const stored = String(fullAdminRecord.password || "").trim();
    if (!stored) {
      return clean === `${fullAdminRecord.role || "admin"}${currentYear}`;
    }
    if (/^[a-f0-9]{64}$/i.test(stored)) {
      const hashedInput = await hashPassword(clean);
      return hashedInput === stored.toLowerCase();
    }
    return clean === stored;
  }

  function showAccountsDeletePopup() {
    const renderModalBody = () => {
      const accounts = [...(Array.isArray(appState.staffUsers) ? appState.staffUsers : [])].sort(
        (a, b) => {
          const roleOrder = { admin: 0, front_desk: 1, housekeeping: 2, guest: 3 };
          const ra = roleOrder[a.role] ?? 9;
          const rb = roleOrder[b.role] ?? 9;
          if (ra !== rb) return ra - rb;
          return String(a.username || "").localeCompare(String(b.username || ""));
        }
      );

      helpers.openModal(`
        <div class="space-y-4">
          <div class="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h3 class="text-base font-bold text-white">User Accounts Directory (${accounts.length})</h3>
              <p class="text-xs text-slate-400">Delete staff or guest user accounts permanently</p>
            </div>
            <button type="button" id="close-del-users-modal" class="text-xs text-slate-400 hover:text-white cursor-pointer">✕</button>
          </div>

          <div class="max-h-[60vh] overflow-y-auto border border-slate-800 rounded-lg">
            <table class="w-full text-left border-collapse">
              <thead class="bg-obsidian sticky top-0 border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th class="py-2.5 px-3">User</th>
                  <th class="py-2.5 px-3">Role</th>
                  <th class="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/70 text-xs">
                ${
                  accounts.length === 0
                    ? `<tr><td colspan="3" class="py-6 text-center text-slate-400">No user accounts found.</td></tr>`
                    : accounts
                        .map((acc) => {
                          const uname = String(acc.username || "").trim();
                          const isProtected =
                            uname.toLowerCase() === "mark123admin" ||
                            uname.toLowerCase() === currentUsername;
                          const roleLabel = ROLE_LABELS[acc.role] || acc.role || "User";

                          return `
                            <tr class="hover:bg-slate-800/40 transition">
                              <td class="py-2.5 px-3">
                                <p class="font-semibold text-white">${escapeHtml(acc.name || uname)}</p>
                                <p class="font-mono text-[11px] text-slate-400">@${escapeHtml(uname)}</p>
                              </td>
                              <td class="py-2.5 px-3">
                                <span class="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 text-[11px] font-medium">
                                  ${escapeHtml(roleLabel)}
                                </span>
                              </td>
                              <td class="py-2.5 px-3 text-right">
                                ${
                                  isProtected
                                    ? `<span class="text-[11px] font-mono text-slate-500">Protected</span>`
                                    : `<button type="button"
                                        data-delete-acc-id="${escapeAttr(acc.id)}"
                                        data-delete-acc-username="${escapeAttr(uname)}"
                                        data-delete-acc-role="${escapeAttr(roleLabel)}"
                                        class="px-3 py-1 rounded-md bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-semibold transition cursor-pointer">
                                        Delete
                                      </button>`
                                }
                              </td>
                            </tr>
                          `;
                        })
                        .join("")
                }
              </tbody>
            </table>
          </div>

          <div class="flex justify-end pt-1">
            <button type="button" id="done-del-users-modal"
              class="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer">
              Close
            </button>
          </div>
        </div>
      `);

      document.getElementById("close-del-users-modal").onclick = () => {
        helpers.closeModal();
        renderAdminSettings(container, appState, helpers);
      };
      document.getElementById("done-del-users-modal").onclick = () => {
        helpers.closeModal();
        renderAdminSettings(container, appState, helpers);
      };

      document.querySelectorAll("[data-delete-acc-id]").forEach((delBtn) => {
        delBtn.onclick = async () => {
          const targetId = delBtn.dataset.deleteAccId;
          const targetUsername = delBtn.dataset.deleteAccUsername;
          const targetRole = delBtn.dataset.deleteAccRole;

          if (
            !confirm(
              `Permanently delete account "${targetUsername}" (${targetRole})? This cannot be undone.`
            )
          ) {
            return;
          }

          delBtn.disabled = true;
          delBtn.textContent = "Deleting...";

          try {
            await deleteRecord("staff_users", targetId);

            if (Array.isArray(appState.staffUsers)) {
              appState.staffUsers = appState.staffUsers.filter((u) => u.id !== targetId);
            }

            await helpers.logActivity?.(
              "Deleted User Account",
              targetUsername,
              `Deleted ${targetRole} account (@${targetUsername})`
            );

            renderModalBody();
          } catch (err) {
            console.error("Failed to delete account:", err);
            delBtn.disabled = false;
            delBtn.textContent = "Delete";
            alert("Failed to delete account: " + (err?.message || err));
          }
        };
      });
    };

    renderModalBody();
  }

  let activeOtpCode = "";
  let selectedChannel = adminGmail ? "gmail" : adminSms ? "sms" : "";

  function generateAndDispatchOtp(channel) {
    activeOtpCode = String(Math.floor(100000 + Math.random() * 900000));
    selectedChannel = channel;
    sessionStorage.setItem("hotel_admin_2fa_code", activeOtpCode);

    if (typeof window.sendAdminTwoFactorCode === "function") {
      window.sendAdminTwoFactorCode({
        channel,
        code: activeOtpCode,
        email: adminGmail,
        phone: adminSms,
        username: currentUsername
      });
    }
  }

  helpers.openModal(`
    <div class="space-y-4">
      <div class="flex items-center justify-between border-b border-slate-800 pb-3">
        <div>
          <span class="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30">
            Admin Security Verification
          </span>
          <h3 class="text-base font-bold text-white mt-1">Re-Authenticate to Manage Accounts</h3>
        </div>
        <button type="button" id="close-auth-gate-modal" class="text-xs text-slate-400 hover:text-white cursor-pointer">✕</button>
      </div>

      <!-- STEP 1: RE-ENTER PASSWORD -->
      <form id="admin-reauth-pass-form" class="space-y-3.5">
        <div class="p-3 rounded-lg bg-obsidian border border-slate-800 text-xs flex items-center justify-between">
          <span class="text-slate-400">Admin Account</span>
          <span class="font-mono font-semibold text-white">${escapeHtml(currentUsername)}</span>
        </div>

        <div>
          <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
            Confirm Admin Password
          </label>
          <input id="gate-admin-password" type="password" required autocomplete="current-password"
            placeholder="Enter your admin password"
            class="w-full px-3.5 py-2.5 rounded-lg bg-obsidian border border-slate-700 text-sm text-white focus:outline-none focus:border-sky-500" />
        </div>

        <p id="gate-pass-error" class="hidden text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg p-2.5"></p>

        <div class="flex justify-end gap-2 pt-1">
          <button type="button" id="cancel-auth-gate-modal"
            class="px-3.5 py-2 rounded-lg bg-slate-800 text-xs font-semibold text-slate-300 cursor-pointer">
            Cancel
          </button>
          <button type="submit" id="gate-verify-pass-btn"
            class="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer">
            ${isRootAdmin ? "Verify & Open Accounts" : "Continue to 2FA"}
          </button>
        </div>
      </form>

      <!-- STEP 2: 6-DIGIT 2FA (NON-ROOT ADMINS ONLY) -->
      <form id="admin-reauth-2fa-form" class="hidden space-y-3.5">
        <p class="text-xs text-slate-300">
          Choose where to receive your 6-digit verification code:
        </p>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          ${
            adminGmail
              ? `<button type="button" id="btn-2fa-gmail"
                  class="p-2.5 rounded-lg border text-left transition cursor-pointer ${
                    selectedChannel === "gmail"
                      ? "bg-sky-500/15 border-sky-500/40 text-sky-300"
                      : "bg-obsidian border-slate-700 text-slate-300"
                  }">
                  <p class="text-[10px] font-mono uppercase tracking-wider text-slate-400">Gmail</p>
                  <p class="text-xs font-semibold truncate mt-0.5">${escapeHtml(adminGmail)}</p>
                </button>`
              : ""
          }
          ${
            adminSms
              ? `<button type="button" id="btn-2fa-sms"
                  class="p-2.5 rounded-lg border text-left transition cursor-pointer ${
                    selectedChannel === "sms"
                      ? "bg-sky-500/15 border-sky-500/40 text-sky-300"
                      : "bg-obsidian border-slate-700 text-slate-300"
                  }">
                  <p class="text-[10px] font-mono uppercase tracking-wider text-slate-400">SMS (+63)</p>
                  <p class="text-xs font-mono font-semibold truncate mt-0.5">${escapeHtml(adminSms)}</p>
                </button>`
              : ""
          }
        </div>

        <div id="gate-2fa-sent-banner" class="p-3 rounded-lg bg-obsidian border border-slate-800 text-xs space-y-1">
          <div class="flex items-center justify-between">
            <span id="gate-2fa-dest" class="text-slate-300"></span>
            <button type="button" id="btn-2fa-resend" class="text-[11px] text-sky-400 hover:underline font-semibold cursor-pointer">
              Resend Code
            </button>
          </div>
          <p id="gate-2fa-sandbox-hint" class="text-[11px] font-mono text-amber-300"></p>
        </div>

        <div>
          <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
            6-Digit Verification Code
          </label>
          <input id="gate-2fa-code" type="text" inputmode="numeric" maxlength="6" pattern="\\d{6}" required
            placeholder="000000"
            class="w-full px-3.5 py-2.5 rounded-lg bg-obsidian border border-slate-700 text-center text-base font-mono tracking-[0.35em] text-white focus:outline-none focus:border-sky-500" />
        </div>

        <p id="gate-2fa-error" class="hidden text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg p-2.5"></p>

        <div class="flex justify-end gap-2 pt-1">
          <button type="button" id="cancel-2fa-gate-modal"
            class="px-3.5 py-2 rounded-lg bg-slate-800 text-xs font-semibold text-slate-300 cursor-pointer">
            Cancel
          </button>
          <button type="submit"
            class="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer">
            Verify 6-Digit Code
          </button>
        </div>
      </form>
    </div>
  `);

  document.getElementById("close-auth-gate-modal").onclick = () => helpers.closeModal();
  document.getElementById("cancel-auth-gate-modal").onclick = () => helpers.closeModal();
  const cancel2faBtn = document.getElementById("cancel-2fa-gate-modal");
  if (cancel2faBtn) cancel2faBtn.onclick = () => helpers.closeModal();

  const passForm = document.getElementById("admin-reauth-pass-form");
  const twoFaForm = document.getElementById("admin-reauth-2fa-form");
  const passErr = document.getElementById("gate-pass-error");
  const twoFaErr = document.getElementById("gate-2fa-error");
  const destLabel = document.getElementById("gate-2fa-dest");
  const sandboxHint = document.getElementById("gate-2fa-sandbox-hint");

  function refresh2FaBanner() {
    if (!selectedChannel) {
      if (destLabel) destLabel.textContent = "No Gmail or +63 mobile registered on this admin account.";
      if (sandboxHint) sandboxHint.textContent = "";
      return;
    }
    const targetText = selectedChannel === "gmail" ? adminGmail : adminSms;
    if (destLabel) {
      destLabel.textContent = `6-digit code sent via ${selectedChannel === "gmail" ? "Gmail" : "SMS"} to ${targetText}`;
    }
    if (sandboxHint) {
      sandboxHint.textContent = `Verification Code: ${activeOtpCode}`;
    }
  }

  const gmailBtn = document.getElementById("btn-2fa-gmail");
  const smsBtn = document.getElementById("btn-2fa-sms");

  if (gmailBtn) {
    gmailBtn.onclick = () => {
      generateAndDispatchOtp("gmail");
      gmailBtn.className =
        "p-2.5 rounded-lg border text-left transition cursor-pointer bg-sky-500/15 border-sky-500/40 text-sky-300";
      if (smsBtn) {
        smsBtn.className =
          "p-2.5 rounded-lg border text-left transition cursor-pointer bg-obsidian border-slate-700 text-slate-300";
      }
      refresh2FaBanner();
    };
  }

  if (smsBtn) {
    smsBtn.onclick = () => {
      generateAndDispatchOtp("sms");
      smsBtn.className =
        "p-2.5 rounded-lg border text-left transition cursor-pointer bg-sky-500/15 border-sky-500/40 text-sky-300";
      if (gmailBtn) {
        gmailBtn.className =
          "p-2.5 rounded-lg border text-left transition cursor-pointer bg-obsidian border-slate-700 text-slate-300";
      }
      refresh2FaBanner();
    };
  }

  const resendBtn = document.getElementById("btn-2fa-resend");
  if (resendBtn) {
    resendBtn.onclick = () => {
      if (!selectedChannel) return;
      generateAndDispatchOtp(selectedChannel);
      refresh2FaBanner();
    };
  }

  passForm.onsubmit = async (e) => {
    e.preventDefault();
    passErr.classList.add("hidden");

    const entered = document.getElementById("gate-admin-password")?.value || "";
    const ok = await verifyAdminPassword(entered);
    if (!ok) {
      passErr.textContent = "Incorrect administrator password.";
      passErr.classList.remove("hidden");
      return;
    }

    // mark123admin bypasses 6-digit 2FA
    if (isRootAdmin) {
      showAccountsDeletePopup();
      return;
    }

    if (!adminGmail && !adminSms) {
      passErr.textContent =
        "This admin account has no Gmail or +63 mobile number configured for 6-digit 2FA.";
      passErr.classList.remove("hidden");
      return;
    }

    passForm.classList.add("hidden");
    twoFaForm.classList.remove("hidden");
    generateAndDispatchOtp(selectedChannel || (adminGmail ? "gmail" : "sms"));
    refresh2FaBanner();
    document.getElementById("gate-2fa-code")?.focus();
  };

  twoFaForm.onsubmit = (e) => {
    e.preventDefault();
    twoFaErr.classList.add("hidden");

    const enteredCode = String(document.getElementById("gate-2fa-code")?.value || "").trim();
    if (!/^\d{6}$/.test(enteredCode) || enteredCode !== activeOtpCode) {
      twoFaErr.textContent = "Invalid 6-digit verification code. Please check your Gmail/SMS and try again.";
      twoFaErr.classList.remove("hidden");
      return;
    }

    sessionStorage.removeItem("hotel_admin_2fa_code");
    showAccountsDeletePopup();
  };
}

export function renderAdminSettings(container, appState, helpers) {
  renderAdminSettingsBase(container, appState, helpers);
  container.insertAdjacentHTML("afterbegin", `<button type="button" data-change-pass class="mb-3 px-3 py-2 rounded-lg bg-sky-600 text-white text-xs">Change my password</button>`);
  container.querySelector("[data-change-pass]").onclick = () => {
    const d = document.createElement("dialog");
    d.style.cssText = "padding:1.5rem;border-radius:12px;color:#111;background:#fff";
    d.innerHTML = `<form><p><b>Change my password</b></p><input type="password" name="p1" placeholder="New password (8+ characters)" minlength="8" required style="display:block;margin:8px 0;border:1px solid #999;padding:6px"><input type="password" name="p2" placeholder="Type it again" required style="display:block;margin:8px 0;border:1px solid #999;padding:6px"><button>Save</button> <button type="button" data-close>Cancel</button></form>`;
    document.body.appendChild(d);
    d.onclose = () => d.remove();
    d.querySelector("[data-close]").onclick = () => d.close();
    d.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      const { p1, p2 } = e.target.elements;
      if (p1.value.trim() !== p2.value.trim() || p1.value.trim().length < 8) return alert("Passwords must match and be at least 8 characters.");
      const me = (appState.staffUsers || []).find((u) => u.username === appState.user?.username);
      if (!me) return alert("Your account record was not found.");
      const password = await hashPassword(p1.value.trim());
      await updateRecord("staff_users", me.id, { password });
      me.password = password;
      d.close();
      alert("Password changed.");
    };
    d.showModal();
  };
}

function renderAdminSettingsBase(container, appState, helpers) {
  const settings = (appState.settings && appState.settings[0]) || {
    id: "general",
    hotelName: "Hotel MS",
    taxRate: 12,
    currency: "₱"
  };

  const currentYear = new Date().getFullYear();

  const staffAccounts = (appState.staffUsers || [])
    .filter((u) => STAFF_ROLES.includes(u.role))
    .sort((a, b) => String(a.role || "").localeCompare(String(b.role || "")));

  const rateCardEntries = [];
  for (const type of Object.keys(ROOM_CATEGORY_INFO)) {
    if (type === "Suite") {
      for (const [subName, subInfo] of Object.entries(SUITE_SUBTIERS)) {
        const matching = (appState.rooms || []).filter((r) => r.subTier === subName);
        const sampleRoom = matching[0];
        rateCardEntries.push({
          type: subName,
          rate: sampleRoom ? Number(sampleRoom.rate) : subInfo.rate,
          description: sampleRoom?.description || subInfo.description,
          count: matching.length
        });
      }
    } else {
      const matching = (appState.rooms || []).filter((r) => r.type === type);
      const sampleRoom = matching[0];
      rateCardEntries.push({
        type,
        rate: sampleRoom ? Number(sampleRoom.rate) : ROOM_CATEGORY_INFO[type].rate,
        description: ROOM_CATEGORY_INFO[type].description,
        count: matching.length
      });
    }
  }

  const roomDerivedTiers = Array.from(
    new Set([
      ...(appState.rooms || []).map((r) => getTierKey(r)).filter(Boolean),
      ...(Array.isArray(appState.roomPreviews) ? appState.roomPreviews : [])
        .map((p) => String(p.tier || p.subTier || p.type || "").trim())
        .filter(Boolean)
    ])
  ).filter((t) => t.toLowerCase() !== "suite");

  const allTiers = (roomDerivedTiers.length > 0 ? roomDerivedTiers : FALLBACK_TIERS).filter(
    (t) => String(t).toLowerCase() !== "suite"
  );

  container.innerHTML = `
    <div class="space-y-6 max-w-6xl">
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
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
                <label class="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Staff Role</label>
                <select id="new-staff-role"
                  class="w-full px-3.5 py-2 rounded-lg bg-obsidian border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500">
                  <option value="front_desk">Front Desk Staff</option>
                  <option value="housekeeping">Housekeeping Staff</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Email Address</label>
                <input id="new-staff-email" type="email" required placeholder="name@example.com"
                  class="w-full px-3.5 py-2 rounded-lg bg-obsidian border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500" />
              </div>

              <div>
                <label class="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Mobile Number (09XXXXXXXXX)</label>
                <input id="new-staff-phone" type="tel" required maxlength="13" placeholder="09171234567"
                  class="w-full px-3.5 py-2 rounded-lg bg-obsidian border border-slate-300 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-sky-500" />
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

      <div class="bg-panel border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h3 class="text-base font-bold text-slate-900 dark:text-white">Room Category Nightly Rates</h3>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Update nightly rates across all rooms in each category or suite tier.</p>
          </div>
          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <button type="button" id="btn-open-tier-preview-modal"
              class="px-4 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-600 dark:text-sky-300 text-xs font-semibold transition cursor-pointer">
              Edit Tier Preview
            </button>
            <button type="button" id="btn-open-tier-guide-modal"
              class="px-4 py-2 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-600 dark:text-indigo-300 text-xs font-semibold transition cursor-pointer">
              Tier Selection Guide
            </button>
            <button type="button" id="btn-open-add-room-modal"
              class="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition cursor-pointer">
              + Rooms
            </button>
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          ${rateCardEntries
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

      <div class="bg-panel border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h3 class="text-base font-bold text-slate-900 dark:text-white">Staff Accounts (${staffAccounts.length})</h3>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Resetting a staff account sets its password back to <span class="font-mono font-semibold">&lt;role&gt;${currentYear}</span>.
            </p>
          </div>
          <div class="shrink-0">
            <button type="button" id="btn-delete-users-account"
              class="px-3.5 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-500/30 text-xs font-semibold transition cursor-pointer">
              Delete Users Account
            </button>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th class="py-2.5 px-3">Name</th>
                <th class="py-2.5 px-3">Username</th>
                <th class="py-2.5 px-3">Gmail</th>
                <th class="py-2.5 px-3">Mobile</th>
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
                      <td class="py-3 px-3 text-slate-600 dark:text-slate-300">${u.email || "—"}</td>
                      <td class="py-3 px-3 font-mono text-slate-600 dark:text-slate-300">${u.phone || "—"}</td>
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

  const deleteUsersBtn = container.querySelector("#btn-delete-users-account");
  if (deleteUsersBtn && typeof helpers?.openModal === "function") {
    deleteUsersBtn.addEventListener("click", () => {
      openDeleteUsersSecurityGate(container, appState, helpers);
    });
  }

  const openTierPreviewBtn = container.querySelector("#btn-open-tier-preview-modal");
  if (openTierPreviewBtn && typeof helpers?.openModal === "function") {
    openTierPreviewBtn.addEventListener("click", () => {
      let selectedTier = allTiers[0] || "Standard Room";
      let selectedImage = "";

      const getRoomTierValues = (tierName) => {
        const cleanTier = String(tierName || "").trim();
        const target = cleanTier.toLowerCase();
        const targetSlug = getTierPreviewDocId(cleanTier).toLowerCase();

        // 1. Match guestPortal.js: check latest "Updated Tier Preview" audit log
        const latestAudit = [...(Array.isArray(appState.auditLogs) ? appState.auditLogs : [])]
          .filter(
            (a) =>
              a.action === "Updated Tier Preview" &&
              a.previewData &&
              String(a.previewData.tier || a.target || "")
                .trim()
                .toLowerCase() === target
          )
          .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))[0];

        // 2. Match guestPortal.js: check appState.roomPreviews
        const previewRec =
          (Array.isArray(appState.roomPreviews) ? appState.roomPreviews : []).find(
            (p) =>
              (targetSlug && String(p.id || "").toLowerCase() === targetSlug) ||
              (target && String(p.tier || p.subTier || p.type || "").trim().toLowerCase() === target)
          ) || null;

        const merged = {
          ...(previewRec || {}),
          ...(latestAudit?.previewData || {})
        };

        // 3. Fallback to room-level custom fields ONLY (never default room.description)
        const roomsInTier = (appState.rooms || []).filter(
          (r) =>
            getTierKey(r).toLowerCase() === target ||
            matchesCategoryOrTier(r, tierName)
        );

        const pickRoomField = (keys) => {
          for (const room of roomsInTier) {
            if (!room) continue;
            for (const key of keys) {
              const val = room[key];
              if (Array.isArray(val) && val.length > 0) return val;
              if (typeof val === "string" && val.trim() !== "") return val.trim();
            }
          }
          return "";
        };

        const rawImage =
          merged.imageUrl ??
          merged.image ??
          merged.photoUrl ??
          pickRoomField(["imageUrl", "image"]);

        const rawSpecs =
          merged.specs ??
          pickRoomField(["customSpecs", "specs"]);

        const rawDesc =
          merged.description ??
          pickRoomField(["customDescription"]);

        const rawAmenities =
          merged.amenities ??
          pickRoomField(["customAmenities", "amenities"]);

        const rawBadge =
          merged.badge ??
          pickRoomField(["customBadge", "badge"]);

        const amenities = Array.isArray(rawAmenities)
          ? rawAmenities.map((s) => String(s).trim()).filter(Boolean)
          : typeof rawAmenities === "string" && rawAmenities.trim()
          ? rawAmenities.split(",").map((s) => s.trim()).filter(Boolean)
          : [];

        return {
          image: typeof rawImage === "string" ? rawImage.trim() : "",
          specs: typeof rawSpecs === "string" ? rawSpecs.trim() : "",
          description: typeof rawDesc === "string" ? rawDesc.trim() : "",
          amenities,
          badge: typeof rawBadge === "string" ? rawBadge.trim() : ""
        };
      };

      helpers.openModal(`
        <div class="space-y-4 max-h-[85vh] overflow-y-auto pr-1">
          <div class="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h3 class="text-base font-bold text-white">Edit Tier Preview</h3>
              <p class="text-xs text-slate-400">Saves permanently to Firebase for all rooms in the selected tier (${allTiers.length} tiers)</p>
            </div>
            <button type="button" id="close-tier-prev-modal" class="text-xs text-slate-400 hover:text-white cursor-pointer">✕</button>
          </div>

          <form id="tier-preview-form" class="space-y-3.5">
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-sky-400 mb-1">Room Tier</label>
              <select id="tp-tier"
                class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-400">
                ${allTiers
                  .map(
                    (t) =>
                      `<option value="${escapeAttr(t)}" ${t === selectedTier ? "selected" : ""}>${escapeAttr(t)}</option>`
                  )
                  .join("")}
              </select>
            </div>

            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Tier Image (URL or Upload)</label>
              <div class="flex flex-col sm:flex-row gap-2">
                <input id="tp-url" type="text" value=""
                  class="flex-1 px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white" />
                <label class="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-sky-300 text-center cursor-pointer shrink-0">
                  Upload File
                  <input id="tp-file" type="file" accept="image/*" class="hidden" />
                </label>
                <button type="button" id="tp-clear"
                  class="px-3 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs font-semibold text-rose-300 cursor-pointer shrink-0">
                  Clear
                </button>
              </div>
              <div class="mt-2 rounded-xl overflow-hidden bg-obsidian border border-slate-800 h-32 flex items-center justify-center">
                <img id="tp-img" src="" alt="Tier Preview" class="w-full h-full object-cover hidden"
                  onerror="this.classList.add('hidden'); document.getElementById('tp-empty').classList.remove('hidden');" />
                <span id="tp-empty" class="text-xs text-slate-500">No image set</span>
              </div>
            </div>

            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Specs Line</label>
              <input id="tp-specs" type="text" value=""
                class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white" />
            </div>

            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Description</label>
              <textarea id="tp-desc" rows="2"
                class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white"></textarea>
            </div>

            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Amenity Tags (Comma-Separated)</label>
              <input id="tp-amenities" type="text" value=""
                class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white" />
            </div>

            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Preview Badge</label>
              <input id="tp-badge" type="text" value=""
                class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white" />
            </div>

            <div class="flex justify-end gap-2 pt-2">
              <button type="button" id="cancel-tier-prev-modal" class="px-3.5 py-2 rounded-lg bg-slate-800 text-xs text-slate-300 cursor-pointer">Cancel</button>
              <button type="submit" id="save-tier-prev-btn" class="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs cursor-pointer">Save Tier Preview</button>
            </div>
          </form>
        </div>
      `);

      const tierSelect = document.getElementById("tp-tier");
      const urlInput = document.getElementById("tp-url");
      const fileInput = document.getElementById("tp-file");
      const clearBtn = document.getElementById("tp-clear");
      const specsInput = document.getElementById("tp-specs");
      const descInput = document.getElementById("tp-desc");
      const amenitiesInput = document.getElementById("tp-amenities");
      const badgeInput = document.getElementById("tp-badge");
      const imgEl = document.getElementById("tp-img");
      const emptyEl = document.getElementById("tp-empty");

      function setPreviewImg(src) {
        selectedImage = src || "";
        if (!imgEl || !emptyEl) return;
        if (!selectedImage) {
          imgEl.removeAttribute("src");
          imgEl.classList.add("hidden");
          emptyEl.classList.remove("hidden");
          return;
        }
        emptyEl.classList.add("hidden");
        imgEl.classList.remove("hidden");
        imgEl.src = selectedImage;
      }

      function loadTierIntoForm(tierName) {
        selectedTier = tierName;
        const current = getRoomTierValues(tierName);
        if (urlInput) urlInput.value = current.image.startsWith("data:") ? "" : current.image;
        if (fileInput) fileInput.value = "";
        if (specsInput) specsInput.value = current.specs;
        if (descInput) descInput.value = current.description;
        if (amenitiesInput) amenitiesInput.value = current.amenities.join(", ");
        if (badgeInput) badgeInput.value = current.badge;
        setPreviewImg(current.image);
      }

      loadTierIntoForm(selectedTier);

      if (tierSelect) {
        tierSelect.onchange = () => loadTierIntoForm(tierSelect.value);
      }

      if (urlInput) urlInput.oninput = () => setPreviewImg(urlInput.value.trim());
      if (fileInput) {
        fileInput.onchange = async () => {
          const file = fileInput.files?.[0];
          if (!file) return;
          const compressed = await compressImageFileToDataUrl(file);
          if (urlInput) urlInput.value = "";
          setPreviewImg(compressed);
        };
      }
      if (clearBtn) {
        clearBtn.onclick = () => {
          if (urlInput) urlInput.value = "";
          if (fileInput) fileInput.value = "";
          setPreviewImg("");
        };
      }

      document.getElementById("close-tier-prev-modal").onclick = () => helpers.closeModal();
      document.getElementById("cancel-tier-prev-modal").onclick = () => helpers.closeModal();

      document.getElementById("tier-preview-form").onsubmit = async (e) => {
        e.preventDefault();
        const saveBtn = document.getElementById("save-tier-prev-btn");
        if (saveBtn) {
          saveBtn.disabled = true;
          saveBtn.textContent = "Saving...";
        }

        const tierName = (tierSelect?.value || selectedTier || "Standard Room").trim();
        const docId = getTierPreviewDocId(tierName);
        const specs = specsInput?.value.trim() || "";
        const description = descInput?.value.trim() || "";
        const amenities = (amenitiesInput?.value || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        const badge = badgeInput?.value.trim() || "";
        const finalImage = (urlInput?.value.trim() || selectedImage || "").trim();
        const existingTierSuggestion = getSavedTierSuggestion(tierName, appState);
        const nowIso = new Date().toISOString();
        const actor = appState.user || {};

        const payload = {
          id: docId,
          tier: tierName,
          imageUrl: finalImage,
          image: finalImage,
          specs,
          description,
          tierSuggestion: existingTierSuggestion,
          amenities,
          badge,
          updatedAt: nowIso
        };

        const auditEntry = {
          action: "Updated Tier Preview",
          target: tierName,
          details: `Specs: ${specs || "None"} • Badge: ${badge || "None"} • Amenities: ${amenities.join(", ") || "None"}`,
          previewData: payload,
          actorName: actor.name || "Administrator",
          actorUsername: actor.username || "admin",
          actorRole: actor.role || "admin",
          createdAt: nowIso
        };

        try {
          await createRecord("audit_logs", auditEntry);
          if (Array.isArray(appState.auditLogs)) {
            appState.auditLogs.unshift(auditEntry);
          }
        } catch (err) {
          console.error("Failed saving tier preview to audit_logs:", err);
        }

        const matchingRooms = (appState.rooms || []).filter(
          (r) =>
            getTierKey(r).toLowerCase() === tierName.toLowerCase() ||
            matchesCategoryOrTier(r, tierName)
        );
        await Promise.all(
          matchingRooms.map(async (r) => {
            const roomPatch = {
              imageUrl: finalImage,
              image: finalImage,
              customSpecs: specs,
              customDescription: description,
              ...(description ? { description } : {}),
              customAmenities: amenities,
              customBadge: badge,
              updatedAt: nowIso
            };
            Object.assign(r, roomPatch);
            try {
              await updateRecord("rooms", r.id, roomPatch);
            } catch (_) {
              // Ignore if room doc ID differs; audit_logs already persisted previewData
            }
          })
        );

        helpers.closeModal();
        renderAdminSettings(container, appState, helpers);
      };
    });
  }

  const openTierGuideBtn = container.querySelector("#btn-open-tier-guide-modal");
  if (openTierGuideBtn && typeof helpers?.openModal === "function") {
    openTierGuideBtn.addEventListener("click", () => {
      let selectedTier = allTiers[0] || "Standard Room";

      helpers.openModal(`
        <div class="space-y-4">
          <div class="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h3 class="text-base font-bold text-white">Tier Selection Guide</h3>
              <p class="text-xs text-slate-400">Shown when guests hover over a room tier in the booking dropdown</p>
            </div>
            <button type="button" id="close-tier-guide-modal" class="text-xs text-slate-400 hover:text-white cursor-pointer">✕</button>
          </div>

          <form id="tier-guide-form" class="space-y-3.5">
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-indigo-400 mb-1">Room Tier</label>
              <select id="tg-tier"
                class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white focus:outline-none focus:border-indigo-400">
                ${allTiers
                  .map(
                    (t) =>
                      `<option value="${escapeAttr(t)}" ${t === selectedTier ? "selected" : ""}>${escapeAttr(t)}</option>`
                  )
                  .join("")}
              </select>
            </div>

            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Tier Selection Guide Note</label>
              <textarea id="tg-text" rows="2" placeholder="Leave blank to show no hover note for this tier"
                class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-700 text-xs text-white focus:outline-none focus:border-indigo-400"></textarea>
            </div>

            <div class="flex justify-end gap-2 pt-2">
              <button type="button" id="cancel-tier-guide-modal" class="px-3.5 py-2 rounded-lg bg-slate-800 text-xs text-slate-300 cursor-pointer">Cancel</button>
              <button type="submit" id="save-tier-guide-btn" class="px-4 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white font-semibold text-xs cursor-pointer">Save Guide</button>
            </div>
          </form>
        </div>
      `);

      const tgTierSelect = document.getElementById("tg-tier");
      const tgTextInput = document.getElementById("tg-text");

      function loadTierGuide(tierName) {
        selectedTier = tierName;
        if (tgTextInput) {
          tgTextInput.value = getSavedTierSuggestion(tierName, appState);
        }
      }

      loadTierGuide(selectedTier);

      if (tgTierSelect) {
        tgTierSelect.onchange = () => loadTierGuide(tgTierSelect.value);
      }

      document.getElementById("close-tier-guide-modal").onclick = () => helpers.closeModal();
      document.getElementById("cancel-tier-guide-modal").onclick = () => helpers.closeModal();

      document.getElementById("tier-guide-form").onsubmit = async (e) => {
        e.preventDefault();
        const saveBtn = document.getElementById("save-tier-guide-btn");
        if (saveBtn) {
          saveBtn.disabled = true;
          saveBtn.textContent = "Saving...";
        }

        const tierName = (tgTierSelect?.value || selectedTier || "Standard Room").trim();
        const docId = getTierPreviewDocId(tierName);
        const tierSuggestion = tgTextInput?.value.trim() || "";
        const nowIso = new Date().toISOString();
        const actor = appState.user || {};

        const cleanTier = tierName.toLowerCase();
        const auditLogs = Array.isArray(appState.auditLogs) ? appState.auditLogs : [];
        const latestAudit = [...auditLogs]
          .filter(
            (a) =>
              a.action === "Updated Tier Preview" &&
              a.previewData &&
              String(a.previewData.tier || a.target || "")
                .trim()
                .toLowerCase() === cleanTier
          )
          .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))[0];

        const prevData = latestAudit?.previewData || {};
        const payload = {
          ...prevData,
          id: prevData.id || docId,
          tier: tierName,
          tierSuggestion,
          updatedAt: nowIso
        };

        const auditEntry = {
          action: "Updated Tier Preview",
          target: tierName,
          details: `Tier Selection Guide: ${tierSuggestion || "Cleared"}`,
          previewData: payload,
          actorName: actor.name || "Administrator",
          actorUsername: actor.username || "admin",
          actorRole: actor.role || "admin",
          createdAt: nowIso
        };

        try {
          await createRecord("audit_logs", auditEntry);
          if (Array.isArray(appState.auditLogs)) {
            appState.auditLogs.unshift(auditEntry);
          }
        } catch (err) {
          console.error("Failed saving tier selection guide:", err);
        }

        helpers.closeModal();
        renderAdminSettings(container, appState, helpers);
      };
    });
  }

  const openAddRoomBtn = container.querySelector("#btn-open-add-room-modal");
  if (openAddRoomBtn && typeof helpers?.openModal === "function") {
    openAddRoomBtn.addEventListener("click", () => {
      const tierNames = allTiers;
      const defaultTier = tierNames[0] || "Standard Room";
      const currSymbol = settings.currency || "₱";

      const getTierPreview = (tier) => {
        const currentRooms = Array.isArray(appState.rooms) ? appState.rooms : [];
        const nextInfo = getNextRoomForTier(tier, currentRooms);
        const sample = currentRooms.find((r) => matchesCategoryOrTier(r, tier));
        const info = SUITE_SUBTIERS[tier] || ROOM_CATEGORY_INFO[tier] || { rate: 2500, description: "" };
        const rate = sample ? Number(sample.rate) : Number(info.rate);
        const desc = sample?.description || info.description || "";
        return { ...nextInfo, rate, desc };
      };

      const initial = getTierPreview(defaultTier);

      helpers.openModal(`
        <div class="space-y-4">
          <div class="flex items-center justify-between">
            <h3 class="text-base font-bold text-slate-900 dark:text-white">Add New Room</h3>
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

            <div class="text-xs text-slate-500 dark:text-slate-400 bg-obsidian border border-slate-200 dark:border-slate-800 rounded-lg p-3.5">
              <div class="flex items-center justify-between">
                <span>Next Room Number:</span>
                <span id="modal-room-number" class="font-mono text-sm font-bold text-sky-600 dark:text-sky-400">
                  ${initial.full ? "Range Full" : initial.roomNumber}
                </span>
              </div>
            </div>

            <p id="modal-add-room-err" class="hidden text-xs text-rose-500 bg-rose-500/10 border border-rose-500/30 rounded-lg p-2"></p>

            <div class="flex justify-end gap-2 pt-1">
              <button type="button" id="cancel-add-room-modal"
                class="px-3.5 py-2 rounded-lg bg-slate-200 dark:bg-slate-800 text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" id="submit-modal-add-room" ${initial.full ? "disabled" : ""}
                class="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-semibold cursor-pointer">
                Create Room
              </button>
            </div>
          </form>
        </div>
      `);

      const closeBtn = document.getElementById("close-add-room-modal");
      const cancelBtn = document.getElementById("cancel-add-room-modal");
      const tierEl = document.getElementById("modal-room-tier");
      const numEl = document.getElementById("modal-room-number");
      const errEl = document.getElementById("modal-add-room-err");
      const formEl = document.getElementById("modal-add-room-form");
      const submitEl = document.getElementById("submit-modal-add-room");

      const refreshModalPreview = () => {
        const preview = getTierPreview(tierEl.value);
        errEl.classList.add("hidden");
        numEl.textContent = preview.full ? "Range Full" : preview.roomNumber;
        submitEl.disabled = preview.full;
        if (preview.full) {
          errEl.textContent = `All room numbers in ${tierEl.value} (${preview.rangeLabel}) are already taken.`;
          errEl.classList.remove("hidden");
        }
      };

      tierEl.addEventListener("change", refreshModalPreview);

      if (closeBtn) closeBtn.onclick = () => helpers.closeModal();
      if (cancelBtn) cancelBtn.onclick = () => helpers.closeModal();

      formEl.addEventListener("submit", async (e) => {
        e.preventDefault();
        errEl.classList.add("hidden");

        const selectedTier = tierEl.value;
        const currentRooms = Array.isArray(appState.rooms) ? appState.rooms : [];
        const nextInfo = getNextRoomForTier(selectedTier, currentRooms);

        if (nextInfo.full || !nextInfo.roomNumber) {
          errEl.textContent = `No available room numbers left in ${selectedTier} (${nextInfo.rangeLabel}).`;
          errEl.classList.remove("hidden");
          return;
        }

        const isSuite = Boolean(SUITE_SUBTIERS[selectedTier]);
        const sample = currentRooms.find((r) => matchesCategoryOrTier(r, selectedTier));
        const info = SUITE_SUBTIERS[selectedTier] || ROOM_CATEGORY_INFO[selectedTier] || { rate: 2500, description: "" };
        const rate = sample ? Number(sample.rate) : Number(info.rate);
        const description = sample?.description || info.description || "";
        const roomNumber = nextInfo.roomNumber;

        submitEl.disabled = true;
        submitEl.textContent = "Creating...";

        try {
          const roomDoc = {
            id: `r${roomNumber}`,
            roomNumber,
            type: isSuite ? "Suite" : selectedTier,
            ...(isSuite ? { subTier: selectedTier } : {}),
            floor: nextInfo.floor,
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
            `Tier: ${selectedTier}, Floor: ${nextInfo.floor}, Rate: ${currSymbol}${rate.toLocaleString()}`
          );

          helpers.closeModal();
          alert(`Added Room ${roomNumber} (${selectedTier}, Floor ${nextInfo.floor}) at ${currSymbol}${rate.toLocaleString()}/night.`);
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

  const createForm = container.querySelector("#create-staff-form");
  if (createForm) {
    createForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = container.querySelector("#new-staff-name").value.trim();
      const username = container.querySelector("#new-staff-email").value.trim().toLowerCase();
      const role = container.querySelector("#new-staff-role").value;
      const email = container.querySelector("#new-staff-email").value.trim().toLowerCase();
      const phone = normalizePhMobile(container.querySelector("#new-staff-phone").value);
      const rawPass = container.querySelector("#new-staff-password").value.trim();

      if (!STAFF_ROLES.includes(role)) {
        alert("Only staff or administrator roles can be created here.");
        return;
      }

      if (!name || !username) {
        alert("Please enter both full name and username.");
        return;
      }

      if (!GMAIL_REGEX.test(email)) {
        alert("Please enter a valid email address.");
        return;
      }

      if (!PH_MOBILE_REGEX.test(phone)) {
        alert("Please enter a valid 11-digit mobile number starting with 09 (09XXXXXXXXX).");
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
        email,
        phone,
        role,
        password: hashedPassword,
        active: true,
        createdAt: new Date().toISOString()
      });

      await helpers.logActivity?.(
        "Created Staff Account",
        username,
        `Role: ${ROLE_LABELS[role] || role}, Gmail: ${email}, Mobile: ${phone}`
      );

      createForm.reset();
      if (passPreview) passPreview.textContent = `front_desk${currentYear}`;
      if (passInput) passInput.placeholder = `front_desk${currentYear}`;

      alert(`Staff account "${username}" created.\nGmail: ${email}\nMobile: ${phone}\nPassword: ${finalPlainPassword}`);
    });
  }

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
        const matchingRooms = (appState.rooms || []).filter((r) =>
          SUITE_SUBTIERS[catType] ? r.subTier === catType : r.type === catType
        );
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
