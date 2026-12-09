import {
  ensureSeedData,
  subscribeCollection,
  createRecord,
  updateRecord,
  hashPassword,
  clearCollection,
  resetAllRooms,
  isFirebaseConfigured,
  DEFAULT_STAFF_USERS
} from "./services/db.js";
import { renderRoomGrid } from "./modules/roomGrid.js";
import { renderReservations } from "./modules/reservations.js";
import { renderBillingPos } from "./modules/billingPos.js";
import { renderHousekeeping } from "./modules/housekeeping.js";
import { renderReports } from "./modules/reports.js";
import { renderAdminSettings } from "./modules/adminSettings.js";
import { renderGuestPortal } from "./modules/guestPortal.js";
import { renderRequests } from "./modules/request.js";

const SESSION_KEY = "hotelos_session_user";
const ACTIVE_MODULE_KEY = "hotelos_active_module";

// Optional: Add your free EmailJS keys from emailjs.com for live Gmail OTP emails
const EMAILJS_CONFIG = {
  serviceId: "YOUR_EMAILJS_SERVICE_ID",
  templateId: "YOUR_EMAILJS_TEMPLATE_ID",
  publicKey: "YOUR_EMAILJS_PUBLIC_KEY"
};

const MODULE_SEARCH_PLACEHOLDERS = {
  roomGrid: "Search rooms, floor, type, or guest...",
  reservations: "Search guest, booking ID, or room...",
  billingPos: "Search folios, guests, or charges...",
  housekeeping: "Search room number or status...",
  reports: "Search receipts, logs, or staff...",
  adminSettings: "Search users, roles, or rates...",
  guestPortal: "Search rooms or bookings...",
  request: "Search room, guest, or request..."
};

const ROLE_LABELS = {
  admin: "Administrator",
  front_desk: "Front Desk Staff",
  housekeeping: "Housekeeping Staff",
  guest: "Hotel Guest"
};

const NAV_CONFIG = {
  admin: [
    { id: "roomGrid", label: "Room Grid (Live Status)", title: "Room Grid", subtitle: "Live occupancy, room status & quick actions" },
    { id: "reservations", label: "Reservations & Check-In", title: "Reservations & Check-In", subtitle: "Manage incoming bookings, walk-ins & room assignments" },
    { id: "billingPos", label: "Billing & POS / Invoices", title: "Billing & POS / Invoices", subtitle: "Guest folios, incidental charges & payment settlement" },
    { id: "housekeeping", label: "Housekeeping Task Board", title: "Housekeeping Task Board", subtitle: "Room turnover queue, rush cleans & maintenance status" },
    { id: "request", label: "Guest Requests", title: "Guest Requests", subtitle: "Manage verified guest service requests & add-ons" },
    { id: "reports", label: "Reports & Revenue Logs", title: "Reports & Revenue Logs", subtitle: "Collected revenue, payment receipts & staff activity audit logs" },
    { id: "adminSettings", label: "Admin Panel (Users & Rates)", title: "Admin Panel", subtitle: "Manage room rates, hotel tax settings & user accounts" },
    { id: "guestPortal", label: "Book a Room & My Stay", title: "Book a Room & My Stay", subtitle: "Preview room categories, reserve a room & track stay charges" }
  ],
  front_desk: [
    { id: "roomGrid", label: "Room Grid (Live Status)", title: "Room Grid", subtitle: "Live occupancy, room status & quick actions" },
    { id: "reservations", label: "Reservations & Check-In", title: "Reservations & Check-In", subtitle: "Manage incoming bookings, walk-ins & room assignments" },
    { id: "billingPos", label: "Billing & POS / Invoices", title: "Billing & POS / Invoices", subtitle: "Guest folios, incidental charges & payment settlement" },
    { id: "housekeeping", label: "Housekeeping Task Board", title: "Housekeeping Task Board", subtitle: "Monitor room readiness and flag rush cleans" },
    { id: "request", label: "Guest Requests", title: "Guest Requests", subtitle: "Manage verified guest service requests & add-ons" },
    { id: "reports", label: "Reports & Revenue Logs", title: "Reports & Revenue Logs", subtitle: "Payment receipts & staff activity audit logs" }
  ],
  housekeeping: [
    { id: "housekeeping", label: "Housekeeping Task Board", title: "Housekeeping Task Board", subtitle: "Clean dirty rooms, clear rush queue & report maintenance" },
    { id: "request", label: "Guest Requests", title: "Guest Requests", subtitle: "View and fulfill room service & housekeeping requests" },
    { id: "roomGrid", label: "Room Grid (Live Status)", title: "Room Grid", subtitle: "View current room occupancy and status across floors" }
  ],
  guest: [
    { id: "guestPortal", label: "Book a Room & My Stay", title: "Book a Room & My Stay", subtitle: "Reserve a room with your contact details and view your stay" },
    { id: "request", label: "Room Service & Requests", title: "Room Service & Requests", subtitle: "Submit stay requests (requires 20% downpayment) & view receipt" }
  ]
};

const appState = {
  user: null,
  activeModule: localStorage.getItem(ACTIVE_MODULE_KEY) || "roomGrid",
  searchQuery: "",
  moduleParams: {},
  rooms: [],
  bookings: [],
  folioItems: [],
  payments: [],
  guestRequests: [],
  auditLogs: [],
  staffUsers: [],
  settings: []
};

function normalizePhPhone(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.startsWith("639") && digits.length === 12) return `+${digits}`;
  if (digits.startsWith("09") && digits.length === 11) return `+63${digits.slice(1)}`;
  return "";
}

function isValidGmail(email) {
  return /^[a-zA-Z0-9._%+-]+@gmail\.com$/i.test(String(email || "").trim());
}

function applyModuleSearchFilter() {
  const container = document.getElementById("module-container");
  const clearBtn = document.getElementById("module-search-clear");
  if (!container) return;

  const query = (appState.searchQuery || "").trim().toLowerCase();
  if (clearBtn) {
    clearBtn.classList.toggle("hidden", query.length === 0);
  }

  if (typeof window.filterActiveModule === "function") {
    window.filterActiveModule(query);
    return;
  }

  const tableRows = container.querySelectorAll("tbody tr");
  tableRows.forEach((row) => {
    const match = !query || row.textContent.toLowerCase().includes(query);
    row.style.display = match ? "" : "none";
  });

  const grids = container.querySelectorAll(".grid");
  grids.forEach((grid) => {
    const children = Array.from(grid.children);
    if (children.length < 2) return;
    const isCardCollection = children.some(
      (el) =>
        el.querySelector("button") ||
        /room|booking|guest|floor|clean|dirty|available|occupied|suite|deluxe|standard/i.test(
          el.textContent
        )
    );
    if (!isCardCollection) return;

    children.forEach((card) => {
      if (card.querySelector("table, form")) return;
      const match = !query || card.textContent.toLowerCase().includes(query);
      card.style.display = match ? "" : "none";
    });
  });

  container.querySelectorAll(".divide-y > div, [data-searchable]").forEach((item) => {
    if (item.querySelector("table, form")) return;
    const match = !query || item.textContent.toLowerCase().includes(query);
    item.style.display = match ? "" : "none";
  });
}

function initModuleSearchBar() {
  const input = document.getElementById("module-search-input");
  const clearBtn = document.getElementById("module-search-clear");
  if (!input || input.dataset.bound === "true") return;

  input.dataset.bound = "true";
  input.addEventListener("input", (e) => {
    appState.searchQuery = e.target.value;
    applyModuleSearchFilter();
  });

  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      appState.searchQuery = "";
      input.value = "";
      applyModuleSearchFilter();
      input.focus();
    });
  }
}

function showLoginError(msg) {
  const errorEl = document.getElementById("login-error");
  if (errorEl) {
    errorEl.textContent = msg;
    errorEl.classList.remove("hidden");
  }
}

function getAllowedModules(role) {
  return NAV_CONFIG[role] || NAV_CONFIG.guest;
}

function renderSidebar() {
  const nav = document.getElementById("sidebar-nav");
  if (!nav || !appState.user) return;

  const items = getAllowedModules(appState.user.role);
  nav.innerHTML = items
    .map((item) => {
      const isActive = appState.activeModule === item.id;
      return `
        <button
          type="button"
          data-nav-id="${item.id}"
          class="w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-medium transition flex items-center justify-between cursor-pointer ${
            isActive
              ? "bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 font-semibold"
              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white border border-transparent"
          }"
        >
          <span>${item.label}</span>
          ${isActive ? `<span class="w-1.5 h-1.5 rounded-full bg-sky-400"></span>` : ""}
        </button>
      `;
    })
    .join("");

  nav.querySelectorAll("[data-nav-id]").forEach((btn) => {
    btn.onclick = () => navigateTo(btn.dataset.navId);
  });
}

function openModal(html) {
  const backdrop = document.getElementById("modal-backdrop");
  const content = document.getElementById("modal-content");
  if (!backdrop || !content) return;
  content.innerHTML = html;
  backdrop.classList.remove("hidden");
  backdrop.classList.add("flex");
}

function closeModal() {
  const backdrop = document.getElementById("modal-backdrop");
  if (!backdrop) return;
  backdrop.classList.add("hidden");
  backdrop.classList.remove("flex");
}

function navigateTo(moduleId, params = {}) {
  if (!appState.user) return;
  const allowed = getAllowedModules(appState.user.role);
  const target = allowed.find((m) => m.id === moduleId) || allowed[0];
  if (!target) return;

  appState.activeModule = target.id;
  appState.moduleParams = params;
  localStorage.setItem(ACTIVE_MODULE_KEY, target.id);

  appState.searchQuery = "";
  window.filterActiveModule = null;
  const searchInput = document.getElementById("module-search-input");
  const clearBtn = document.getElementById("module-search-clear");
  if (searchInput) {
    searchInput.value = "";
    searchInput.placeholder = MODULE_SEARCH_PLACEHOLDERS[target.id] || "Search module...";
  }
  if (clearBtn) {
    clearBtn.classList.add("hidden");
  }

  const titleEl = document.getElementById("module-title");
  const subEl = document.getElementById("module-subtitle");
  const actionsEl = document.getElementById("header-actions");
  if (titleEl) titleEl.textContent = target.title;
  if (subEl) subEl.textContent = target.subtitle;
  if (actionsEl) actionsEl.innerHTML = "";

  renderSidebar();
  renderActiveModule();
}

function renderActiveModule() {
  const container = document.getElementById("module-container");
  if (!container || !appState.user) return;

  const helpers = {
    navigateTo,
    openModal,
    closeModal,
    logActivity: async (action, target, details = "") => {
      if (!appState.user) return;
      await createRecord("audit_logs", {
        action,
        target,
        details,
        actorName: appState.user.name,
        actorUsername: appState.user.username,
        actorRole: ROLE_LABELS[appState.user.role] || appState.user.role,
        createdAt: new Date().toISOString()
      });
    },
    resetAllData: async ({ includeAccounts = false } = {}) => {
      try {
        await clearCollection("bookings");
        await clearCollection("folio_items");
        await clearCollection("payments");
        await clearCollection("guest_requests");
        await clearCollection("audit_logs");

        if (includeAccounts) {
          await clearCollection("staff_users");
          await ensureSeedData();
        }

        await resetAllRooms();

        appState.bookings = [];
        appState.folioItems = [];
        appState.payments = [];
        appState.guestRequests = [];
        appState.auditLogs = [];

        if (includeAccounts) {
          localStorage.removeItem(SESSION_KEY);
          alert("All bookings, payments, logs, and custom accounts have been wiped.");
          window.doLogout();
        } else {
          alert("All bookings, payments, and logs have been cleared, and all 120 rooms are now Available.");
          renderActiveModule();
        }
      } catch (err) {
        console.error("Reset error:", err);
        alert("Failed to clear data (check Firestore Rules): " + (err?.message || err));
      }
    }
  };

  switch (appState.activeModule) {
    case "roomGrid":
      renderRoomGrid(container, appState, helpers);
      break;
    case "reservations":
      renderReservations(container, appState, helpers, appState.moduleParams);
      break;
    case "billingPos":
      renderBillingPos(container, appState, helpers, appState.moduleParams);
      break;
    case "housekeeping":
      renderHousekeeping(container, appState, helpers);
      break;
    case "request":
      renderRequests(container, appState, helpers, appState.moduleParams);
      break;
    case "reports":
      renderReports(container, appState, helpers);
      break;
    case "adminSettings":
      renderAdminSettings(container, appState, helpers);
      break;
    case "guestPortal":
    default:
      renderGuestPortal(container, appState, helpers);
      break;
  }

  if (appState.searchQuery) {
    applyModuleSearchFilter();
  }
}

function enterAppShell(user) {
  appState.user = user;
  localStorage.setItem(SESSION_KEY, JSON.stringify(user));

  document.getElementById("login-view")?.classList.add("hidden");
  document.getElementById("app-shell")?.classList.remove("hidden");

  initModuleSearchBar();

  const nameEl = document.getElementById("current-user-name");
  const roleEl = document.getElementById("current-user-role-badge");
  if (nameEl) nameEl.textContent = user.name || user.username;
  if (roleEl) roleEl.textContent = ROLE_LABELS[user.role] || user.role;

  const savedModule = localStorage.getItem(ACTIVE_MODULE_KEY) || appState.activeModule;
  const allowed = getAllowedModules(user.role);
  const initialModule = allowed.some((m) => m.id === savedModule)
    ? savedModule
    : allowed[0].id;

  navigateTo(initialModule);
}

window.doLogin = async function () {
  try {
    const username = (document.getElementById("login-username")?.value || "").trim().toLowerCase();
    const password = (document.getElementById("login-password")?.value || "").trim();
    document.getElementById("login-error")?.classList.add("hidden");

    if (!username || !password) {
      showLoginError("Please enter both username and password.");
      return;
    }

    const hashedInput = await hashPassword(password);
    const candidateUsers =
      appState.staffUsers.length > 0 ? appState.staffUsers : DEFAULT_STAFF_USERS;

    const matchedUser = candidateUsers.find((u) => {
      const uName = String(u?.username || "").trim().toLowerCase();
      if (uName !== username) return false;
      const stored = String(u.password || "");
      return stored === hashedInput || stored === password;
    });

    if (!matchedUser) {
      showLoginError("Invalid username or password.");
      return;
    }

    if (matchedUser.active === false) {
      showLoginError("This account has been deactivated by an administrator.");
      return;
    }

    enterAppShell(matchedUser);
  } catch (err) {
    console.error("Login error:", err);
    showLoginError("Login error: " + (err?.message || err));
  }
};

let isSigningUp = false;

window.doSignup = async function () {
  if (isSigningUp) return;

  const submitBtn = document.querySelector(
    '#signup-form button[type="submit"], button[onclick*="doSignup"]'
  );
  const originalText = submitBtn ? submitBtn.textContent : "";

  const resetSignupButton = () => {
    isSigningUp = false;
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = originalText || "Create Guest Account";
      submitBtn.classList.remove("opacity-60", "cursor-not-allowed");
    }
  };

  isSigningUp = true;
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = "Creating account...";
    submitBtn.classList.add("opacity-60", "cursor-not-allowed");
  }

  let signupSucceeded = false;

  try {
    const name = (document.getElementById("signup-name")?.value || "").trim();
    const phone = (document.getElementById("signup-phone")?.value || "").trim();
    const email = (document.getElementById("signup-email")?.value || "").trim();
    const username = (document.getElementById("signup-username")?.value || "").trim();
    const password = (document.getElementById("signup-password")?.value || "").trim();
    const errorEl = document.getElementById("signup-error");

    if (errorEl) errorEl.classList.add("hidden");

    if (!name || !phone || !email || !username || !password) {
      if (errorEl) {
        errorEl.textContent = "Please fill in all fields to create your guest account.";
        errorEl.classList.remove("hidden");
      }
      return;
    }

    if (!isValidGmail(email)) {
      if (errorEl) {
        errorEl.textContent = "Please use a valid @gmail.com email address.";
        errorEl.classList.remove("hidden");
      }
      return;
    }

    const formattedPhone = normalizePhPhone(phone);
    if (!formattedPhone) {
      if (errorEl) {
        errorEl.textContent = "Please enter a valid Philippine mobile number (+639XXXXXXXXX or 09XXXXXXXXX).";
        errorEl.classList.remove("hidden");
      }
      return;
    }

    const exists = (appState.staffUsers || []).some(
      (u) => String(u.username || "").trim().toLowerCase() === username.toLowerCase()
    );
    if (exists) {
      if (errorEl) {
        errorEl.textContent = "That username is already taken. Please choose another.";
        errorEl.classList.remove("hidden");
      }
      return;
    }

    const hashed = await hashPassword(password);
    const newGuest = {
      name,
      phone: formattedPhone,
      email,
      username,
      password: hashed,
      role: "guest",
      active: true,
      createdAt: new Date().toISOString()
    };

    const created = await createRecord("staff_users", newGuest);
    signupSucceeded = true;
    enterAppShell(created);
  } catch (err) {
    console.error("Signup error:", err);
    const errorEl = document.getElementById("signup-error");
    if (errorEl) {
      errorEl.textContent = "Signup error: " + (err?.message || err);
      errorEl.classList.remove("hidden");
    }
  } finally {
    if (signupSucceeded) {
      setTimeout(resetSignupButton, 10000);
    } else {
      resetSignupButton();
    }
  }
};

// Change Password for ANY logged-in user (Admin, Front Desk, Housekeeping, Guest)
window.openChangePasswordModal = function () {
  if (!appState.user) return;
  const isGuest = appState.user.role === "guest";

  openModal(`
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <div>
          <h3 class="text-base font-bold text-slate-900 dark:text-white">Change Password</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400">
            ${isGuest
              ? `Linked Gmail: <span class="font-mono">${appState.user.email || "None"}</span> • PH SIM: <span class="font-mono">${appState.user.phone || "None"}</span>`
              : `Account: <span class="font-mono font-semibold">${appState.user.username}</span>`}
          </p>
        </div>
        <button type="button" id="close-cp-modal" class="text-xs text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer">✕</button>
      </div>

      <form id="change-password-form" class="space-y-3">
        <div>
          <label class="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Current Password</label>
          <input id="cp-current" type="password" required
            class="w-full px-3.5 py-2 rounded-lg bg-obsidian border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">New Password</label>
          <input id="cp-new" type="password" required minlength="6"
            class="w-full px-3.5 py-2 rounded-lg bg-obsidian border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Confirm New Password</label>
          <input id="cp-confirm" type="password" required minlength="6"
            class="w-full px-3.5 py-2 rounded-lg bg-obsidian border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500" />
        </div>
        <p id="cp-error" class="hidden text-xs text-rose-500 bg-rose-500/10 border border-rose-500/30 rounded-lg p-2"></p>
        <div class="flex justify-end gap-2 pt-2">
          <button type="button" id="cancel-cp-modal" class="px-3.5 py-2 rounded-lg bg-slate-200 dark:bg-slate-800 text-xs font-semibold cursor-pointer">Cancel</button>
          <button type="submit" class="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer">Save Password</button>
        </div>
      </form>
    </div>
  `);

  document.getElementById("close-cp-modal").onclick = closeModal;
  document.getElementById("cancel-cp-modal").onclick = closeModal;

  document.getElementById("change-password-form").onsubmit = async (e) => {
    e.preventDefault();
    const cur = document.getElementById("cp-current").value.trim();
    const next = document.getElementById("cp-new").value.trim();
    const conf = document.getElementById("cp-confirm").value.trim();
    const errEl = document.getElementById("cp-error");
    errEl.classList.add("hidden");

    const hashedCur = await hashPassword(cur);
    if (appState.user.password !== hashedCur && appState.user.password !== cur) {
      errEl.textContent = "Current password is incorrect.";
      errEl.classList.remove("hidden");
      return;
    }
    if (next.length < 6) {
      errEl.textContent = "New password must be at least 6 characters.";
      errEl.classList.remove("hidden");
      return;
    }
    if (next !== conf) {
      errEl.textContent = "New passwords do not match.";
      errEl.classList.remove("hidden");
      return;
    }

    const hashedNext = await hashPassword(next);
    await updateRecord("staff_users", appState.user.id, { password: hashedNext });
    appState.user.password = hashedNext;
    localStorage.setItem(SESSION_KEY, JSON.stringify(appState.user));

    await createRecord("audit_logs", {
      action: "Changed Own Password",
      target: appState.user.username,
      details: `Role: ${ROLE_LABELS[appState.user.role] || appState.user.role}`,
      actorName: appState.user.name,
      actorUsername: appState.user.username,
      actorRole: ROLE_LABELS[appState.user.role] || appState.user.role,
      createdAt: new Date().toISOString()
    });

    closeModal();
    alert("Password updated successfully.");
  };
};

// Forgot password? (verify via gmail or +63) -> Modify account & password
window.openGuestPasswordReset = function () {
  let activeOtp = "";
  let matchedGuest = null;

  openModal(`
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <div>
          <h3 class="text-base font-bold text-slate-900 dark:text-white">Account &amp; Password Recovery</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400">Verify using your registered <span class="font-mono">@gmail.com</span> or <span class="font-mono">+63</span> SIM number.</p>
        </div>
        <button type="button" id="close-gpr-modal" class="text-xs text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer">✕</button>
      </div>

      <!-- STEP 1: ENTER GMAIL OR +63 NUMBER -->
      <div id="gpr-step-1" class="space-y-3">
        <div>
          <label class="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Registered Gmail or +63 Mobile Number</label>
          <input id="gpr-contact" type="text" placeholder="you@gmail.com or +639171234567"
            class="w-full px-3.5 py-2 rounded-lg bg-obsidian border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500" />
        </div>
        <p id="gpr-err-1" class="hidden text-xs text-rose-500 bg-rose-500/10 border border-rose-500/30 rounded-lg p-2"></p>
        <button type="button" id="gpr-send-btn"
          class="w-full py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer">
          Send 6-Digit Verification Code
        </button>
      </div>

      <!-- STEP 2: VERIFY OTP & MODIFY ACCOUNT / PASSWORD -->
      <form id="gpr-step-2" class="hidden space-y-3">
        <p id="gpr-sent-info" class="text-xs text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-2.5"></p>

        <div>
          <label class="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">6-Digit Verification Code</label>
          <input id="gpr-otp" type="text" maxlength="6" required placeholder="123456"
            class="w-full px-3.5 py-2 rounded-lg bg-obsidian border border-slate-300 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-sky-500" />
        </div>

        <div class="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <p class="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Modify Account &amp; Password</p>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label class="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Full Name</label>
              <input id="gpr-edit-name" type="text" required
                class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500" />
            </div>
            <div>
              <label class="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Username</label>
              <input id="gpr-edit-username" type="text" required
                class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500" />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label class="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Gmail (@gmail.com)</label>
              <input id="gpr-edit-email" type="email" required
                class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500" />
            </div>
            <div>
              <label class="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">PH Mobile (+63)</label>
              <input id="gpr-edit-phone" type="tel" required
                class="w-full px-3 py-2 rounded-lg bg-obsidian border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500" />
            </div>
          </div>

          <div>
            <label class="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              New Password <span class="text-slate-400">(leave blank to keep current password)</span>
            </label>
            <input id="gpr-new-pass" type="password" minlength="6" placeholder="Enter new password"
              class="w-full px-3.5 py-2 rounded-lg bg-obsidian border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500" />
          </div>
        </div>

        <p id="gpr-err-2" class="hidden text-xs text-rose-500 bg-rose-500/10 border border-rose-500/30 rounded-lg p-2"></p>

        <button type="submit"
          class="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer">
          Verify &amp; Save Account Changes
        </button>
      </form>
    </div>
  `);

  document.getElementById("close-gpr-modal").onclick = closeModal;

  document.getElementById("gpr-send-btn").onclick = async () => {
    const rawInput = document.getElementById("gpr-contact").value.trim();
    const err1 = document.getElementById("gpr-err-1");
    err1.classList.add("hidden");

    const isGmail = isValidGmail(rawInput);
    const normalizedPhone = normalizePhPhone(rawInput);

    if (!isGmail && !normalizedPhone) {
      err1.textContent = "Enter a valid @gmail.com address or Philippine +63 number (+639XXXXXXXXX).";
      err1.classList.remove("hidden");
      return;
    }

    matchedGuest = (appState.staffUsers || []).find((u) => {
      if (u.role !== "guest") return false;
      if (isGmail) return String(u.email || "").trim().toLowerCase() === rawInput.toLowerCase();
      return normalizePhPhone(u.phone) === normalizedPhone;
    });

    if (!matchedGuest) {
      err1.textContent = "No guest account found with that Gmail or +63 number.";
      err1.classList.remove("hidden");
      return;
    }

    activeOtp = String(Math.floor(100000 + Math.random() * 900000));
    const sentInfo = document.getElementById("gpr-sent-info");

    if (isGmail && EMAILJS_CONFIG.serviceId !== "YOUR_EMAILJS_SERVICE_ID") {
      try {
        await fetch("https://api.emailjs.com/api/v1.0/email/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            service_id: EMAILJS_CONFIG.serviceId,
            template_id: EMAILJS_CONFIG.templateId,
            user_id: EMAILJS_CONFIG.publicKey,
            template_params: {
              to_email: matchedGuest.email,
              guest_name: matchedGuest.name || matchedGuest.username,
              otp_code: activeOtp
            }
          })
        });
        sentInfo.textContent = `Verification code sent to ${matchedGuest.email}.`;
      } catch {
        sentInfo.textContent = `Verification code for ${matchedGuest.email}: ${activeOtp}`;
      }
    } else {
      const targetLabel = isGmail ? matchedGuest.email : normalizedPhone;
      sentInfo.textContent = `Verification code for ${targetLabel}: ${activeOtp}`;
    }

    document.getElementById("gpr-edit-name").value = matchedGuest.name || "";
    document.getElementById("gpr-edit-username").value = matchedGuest.username || "";
    document.getElementById("gpr-edit-email").value = matchedGuest.email || "";
    document.getElementById("gpr-edit-phone").value = matchedGuest.phone || "";

    document.getElementById("gpr-step-1").classList.add("hidden");
    document.getElementById("gpr-step-2").classList.remove("hidden");
  };

  document.getElementById("gpr-step-2").onsubmit = async (e) => {
    e.preventDefault();
    const enteredOtp = document.getElementById("gpr-otp").value.trim();
    const newName = document.getElementById("gpr-edit-name").value.trim();
    const newUsername = document.getElementById("gpr-edit-username").value.trim();
    const newEmail = document.getElementById("gpr-edit-email").value.trim();
    const rawNewPhone = document.getElementById("gpr-edit-phone").value.trim();
    const newPass = document.getElementById("gpr-new-pass").value.trim();
    const err2 = document.getElementById("gpr-err-2");
    err2.classList.add("hidden");

    if (enteredOtp !== activeOtp) {
      err2.textContent = "Invalid 6-digit verification code.";
      err2.classList.remove("hidden");
      return;
    }

    if (!newName || !newUsername) {
      err2.textContent = "Full name and username cannot be empty.";
      err2.classList.remove("hidden");
      return;
    }

    if (!isValidGmail(newEmail)) {
      err2.textContent = "Email must be a valid @gmail.com address.";
      err2.classList.remove("hidden");
      return;
    }

    const formattedPhone = normalizePhPhone(rawNewPhone);
    if (!formattedPhone) {
      err2.textContent = "Mobile number must be a valid Philippine +63 number (+639XXXXXXXXX).";
      err2.classList.remove("hidden");
      return;
    }

    const usernameTaken = (appState.staffUsers || []).some(
      (u) =>
        u.id !== matchedGuest.id &&
        String(u.username || "").trim().toLowerCase() === newUsername.toLowerCase()
    );
    if (usernameTaken) {
      err2.textContent = "That username is already taken by another account.";
      err2.classList.remove("hidden");
      return;
    }

    const updates = {
      name: newName,
      username: newUsername,
      email: newEmail,
      phone: formattedPhone
    };

    if (newPass) {
      updates.password = await hashPassword(newPass);
    }

    await updateRecord("staff_users", matchedGuest.id, updates);

    await createRecord("audit_logs", {
      action: "Verified Guest Account Update",
      target: newUsername,
      details: newPass ? "Updated account details & password via OTP" : "Updated account details via OTP",
      actorName: newName,
      actorUsername: newUsername,
      actorRole: ROLE_LABELS.guest,
      createdAt: new Date().toISOString()
    });

    closeModal();
    alert(`Account "${newUsername}" updated successfully. You can now sign in.`);
  };
};

window.doLogout = function () {
  appState.user = null;
  appState.searchQuery = "";
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem("hotel_session_user");
  localStorage.removeItem(ACTIVE_MODULE_KEY);

  document.getElementById("app-shell")?.classList.add("hidden");
  document.getElementById("login-view")?.classList.remove("hidden");

  const passInput = document.getElementById("login-password");
  if (passInput) passInput.value = "";
};

async function bootstrap() {
  const modalBackdrop = document.getElementById("modal-backdrop");
  if (modalBackdrop) {
    modalBackdrop.addEventListener("click", (e) => {
      if (e.target === modalBackdrop) closeModal();
    });
  }

  const savedRaw =
    localStorage.getItem(SESSION_KEY) ||
    localStorage.getItem("hotel_session_user");
  if (savedRaw) {
    try {
      const parsed = JSON.parse(savedRaw);
      if (parsed && parsed.username) {
        enterAppShell(parsed);
      }
    } catch {
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem("hotel_session_user");
    }
  }

  await ensureSeedData();

  const badge = document.getElementById("db-mode-badge");
  if (badge) {
    badge.textContent = isFirebaseConfigured ? "Firebase Live" : "Local Storage";
  }

  const collections = [
    ["rooms", "rooms"],
    ["bookings", "bookings"],
    ["folio_items", "folioItems"],
    ["payments", "payments"],
    ["guest_requests", "guestRequests"],
    ["audit_logs", "auditLogs"],
    ["staff_users", "staffUsers"],
    ["settings", "settings"]
  ];

  collections.forEach(([colName, stateKey]) => {
    subscribeCollection(colName, (items) => {
      appState[stateKey] = Array.isArray(items) ? items : [];

      if (stateKey === "staffUsers" && appState.user && appState.staffUsers.length > 0) {
        const refreshed = appState.staffUsers.find(
          (u) => u.id === appState.user.id || u.username === appState.user.username
        );
        if (refreshed) {
          if (refreshed.active === false) {
            window.doLogout();
            return;
          }
          appState.user = refreshed;
          localStorage.setItem(SESSION_KEY, JSON.stringify(refreshed));
          const nameEl = document.getElementById("current-user-name");
          if (nameEl) nameEl.textContent = refreshed.name || refreshed.username;
        }
      }

      if (appState.user) {
        renderActiveModule();
      }
    });
  });
}

bootstrap();
