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
import { renderRequests } from "./modules/request.js";
import { renderReports } from "./modules/reports.js";
import { renderAdminSettings } from "./modules/adminSettings.js";
import { renderGuestPortal } from "./modules/guestPortal.js";

const SESSION_KEY = "hotelos_session_user";
const ACTIVE_MODULE_KEY = "hotelos_active_module";

const TEXTBEE_CONFIG = {
  apiKey: "txb_x3quJDVDlTyNwLAcjiPwKsXD59lAUwFk",
  deviceId: ""
};

const GMAIL_OTP_WEBHOOK_URL = "https://script.google.com/macros/s/AKfycbwgmKcZ5kV0rGjIGm5REvR3iMh4j1wqUZ5xTGA_5gf8LdsN4TcYyCH8-kPzjJFMc2jn/exec";

const MODULE_SEARCH_PLACEHOLDERS = {
  roomGrid: "Search rooms, floor, type, or guest...",
  reservations: "Search guest, booking ID, or room...",
  billingPos: "Search folios, guests, or charges...",
  housekeeping: "Search room number or status...",
  request: "Search room, guest, or request...",
  reports: "Search receipts, logs, or staff...",
  adminSettings: "Search users, roles, or rates...",
  guestPortal: "Search rooms or bookings..."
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
    { id: "request", label: "Guest Requests", title: "Guest Requests", subtitle: "Log and manage guest service requests & add-ons" },
    { id: "reports", label: "Reports & Revenue Logs", title: "Reports & Revenue Logs", subtitle: "Collected revenue, payment receipts & staff activity audit logs" },
    { id: "adminSettings", label: "Admin Panel (Users & Rates)", title: "Admin Panel", subtitle: "Manage room rates, tier previews, hotel tax settings & user accounts" },
    { id: "guestPortal", label: "Book a Room & My Stay", title: "Book a Room & My Stay", subtitle: "Preview room categories, reserve a room & track stay charges" }
  ],
  front_desk: [
    { id: "roomGrid", label: "Room Grid (Live Status)", title: "Room Grid", subtitle: "Live occupancy, room status & quick actions" },
    { id: "reservations", label: "Reservations & Check-In", title: "Reservations & Check-In", subtitle: "Manage incoming bookings, walk-ins & room assignments" },
    { id: "billingPos", label: "Billing & POS / Invoices", title: "Billing & POS / Invoices", subtitle: "Guest folios, incidental charges & payment settlement" },
    { id: "housekeeping", label: "Housekeeping Task Board", title: "Housekeeping Task Board", subtitle: "Monitor room readiness and flag rush cleans" },
    { id: "request", label: "Guest Requests", title: "Guest Requests", subtitle: "Log and manage guest service requests & add-ons" },
    { id: "reports", label: "Reports & Revenue Logs", title: "Reports & Revenue Logs", subtitle: "Payment receipts & staff activity audit logs" }
  ],
  housekeeping: [
    { id: "housekeeping", label: "Housekeeping Task Board", title: "Housekeeping Task Board", subtitle: "Clean dirty rooms, clear rush queue & report maintenance" },
    { id: "request", label: "Guest Requests", title: "Guest Requests", subtitle: "View and fulfill room service & housekeeping requests" },
    { id: "roomGrid", label: "Room Grid (Live Status)", title: "Room Grid", subtitle: "View current room occupancy and status across floors" }
  ],
  guest: [
    { id: "guestPortal", label: "Book a Room & My Stay", title: "Book a Room & My Stay", subtitle: "Reserve a room with your contact details and view your stay" }
  ]
};

const appState = {
  user: null,
  activeModule: localStorage.getItem(ACTIVE_MODULE_KEY) || "roomGrid",
  searchQuery: "",
  moduleParams: {},
  rooms: [],
  roomPreviews: [],
  bookings: [],
  folioItems: [],
  payments: [],
  guestRequests: [],
  auditLogs: [],
  staffUsers: [],
  settings: []
};

function parseStrict11DigitPhPhone(raw) {
  const cleaned = String(raw || "").trim();
  if (/^09\d{9}$/.test(cleaned)) {
    return {
      local11: cleaned,
      intl13: `+63${cleaned.slice(1)}`
    };
  }
  const digits = cleaned.replace(/\D/g, "");
  if (/^639\d{9}$/.test(digits)) {
    return {
      local11: `0${digits.slice(2)}`,
      intl13: `+${digits}`
    };
  }
  return null;
}

function isValidGmail(email) {
  return /^[a-zA-Z0-9._%+-]+@[^\s@]+\.[a-z]{2,}$/i.test(String(email || "").trim());
}

function evaluateGuestPassword(pw) {
  const value = String(pw || "");
  const checks = {
    minLength: value.length >= 8,
    hasUpper: /[A-Z]/.test(value),
    hasLower: /[a-z]/.test(value),
    hasNumber: /\d/.test(value),
    hasSpecial: /[^A-Za-z0-9]/.test(value)
  };
  const missing = [];
  if (!checks.minLength) missing.push("8+ characters");
  if (!checks.hasUpper) missing.push("1 uppercase letter");
  if (!checks.hasLower) missing.push("1 lowercase letter");
  if (!checks.hasNumber) missing.push("1 number");
  if (!checks.hasSpecial) missing.push("1 special character");

  return {
    valid: missing.length === 0,
    checks,
    missing
  };
}

function clearSignupFields() {
  const form = document.getElementById("signup-form");
  if (form && typeof form.reset === "function") {
    form.reset();
  }
  ["signup-name", "signup-phone", "signup-email", "signup-username", "signup-password"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });
  const privacyEl = document.getElementById("signup-privacy");
  if (privacyEl) privacyEl.checked = false;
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

  const allowed = getAllowedModules(appState.user.role);
  if (!allowed.some((m) => m.id === appState.activeModule)) {
    appState.activeModule = allowed[0].id;
  }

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
      if (uName !== username && String(u?.email || "").trim().toLowerCase() !== username) return false;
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

  try {
    const name = (document.getElementById("signup-name")?.value || "").trim();
    const phone = (document.getElementById("signup-phone")?.value || "").trim();
    const email = (document.getElementById("signup-email")?.value || "").trim();
    const username = email.toLowerCase();
    const password = (document.getElementById("signup-password")?.value || "").trim();
    const agreedPrivacy = Boolean(document.getElementById("signup-privacy")?.checked);
    const errorEl = document.getElementById("signup-error");

    if (errorEl) errorEl.classList.add("hidden");

    if (!name || !phone || !email || !username || !password) {
      if (errorEl) {
        errorEl.textContent = "Please fill in all fields to create your guest account.";
        errorEl.classList.remove("hidden");
      }
      return;
    }

    if (!agreedPrivacy) {
      if (errorEl) {
        errorEl.textContent = "Please agree to the Privacy Policy before creating your guest account.";
        errorEl.classList.remove("hidden");
      }
      return;
    }

    if (!isValidGmail(email)) {
      if (errorEl) {
        errorEl.textContent = "Please use a valid email email address.";
        errorEl.classList.remove("hidden");
      }
      return;
    }

    const parsedPhone = parseStrict11DigitPhPhone(phone);
    if (!parsedPhone) {
      if (errorEl) {
        errorEl.textContent = "Please enter a valid 11-digit Philippine mobile number (09XXXXXXXXX).";
        errorEl.classList.remove("hidden");
      }
      return;
    }

    const pwCheck = evaluateGuestPassword(password);
    if (!pwCheck.valid) {
      if (errorEl) {
        errorEl.textContent = `Password needs at least: ${pwCheck.missing.join(", ")}.`;
        errorEl.classList.remove("hidden");
      }
      return;
    }

    const existingUsers =
      Array.isArray(appState.staffUsers) && appState.staffUsers.length > 0
        ? appState.staffUsers
        : DEFAULT_STAFF_USERS;

    const usernameTaken = existingUsers.some(
      (u) => String(u.username || "").trim().toLowerCase() === username.toLowerCase()
    );
    if (usernameTaken) {
      if (errorEl) {
        errorEl.textContent = "That username is already taken. Please choose another.";
        errorEl.classList.remove("hidden");
      }
      return;
    }

    const emailBound = existingUsers.some(
      (u) => String(u.email || "").trim().toLowerCase() === email.toLowerCase()
    );
    if (emailBound) {
      if (errorEl) {
        errorEl.textContent = "That email address is already bound to an account.";
        errorEl.classList.remove("hidden");
      }
      return;
    }

    const phoneBound = existingUsers.some((u) => {
      const storedParsed = parseStrict11DigitPhPhone(u.phone);
      return storedParsed && storedParsed.local11 === parsedPhone.local11;
    });
    if (phoneBound) {
      if (errorEl) {
        errorEl.textContent = "That mobile number is already bound to an account.";
        errorEl.classList.remove("hidden");
      }
      return;
    }

    const hashed = await hashPassword(password);
    const newGuest = {
      name,
      phone: parsedPhone.intl13,
      email,
      username,
      password: hashed,
      role: "guest",
      active: true,
      createdAt: new Date().toISOString()
    };

    const created = await createRecord("staff_users", newGuest);
    if (created && !appState.staffUsers.some((u) => u.id === created.id || u.username === created.username)) {
      appState.staffUsers.push(created);
    }

    clearSignupFields();

    const loginUserEl = document.getElementById("login-username");
    const loginPassEl = document.getElementById("login-password");
    if (loginUserEl) loginUserEl.value = username;
    if (loginPassEl) loginPassEl.value = "";

    alert(`Guest account "${username}" created. Please sign in with your username and password.`);
  } catch (err) {
    console.error("Signup error:", err);
    const errorEl = document.getElementById("signup-error");
    if (errorEl) {
      errorEl.textContent = "Signup error: " + (err?.message || err);
      errorEl.classList.remove("hidden");
    }
  } finally {
    resetSignupButton();
  }
};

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
          <input id="cp-new" type="password" required minlength="${isGuest ? 8 : 6}"
            class="w-full px-3.5 py-2 rounded-lg bg-obsidian border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Confirm New Password</label>
          <input id="cp-confirm" type="password" required minlength="${isGuest ? 8 : 6}"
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
    if (isGuest) {
      const pwCheck = evaluateGuestPassword(next);
      if (!pwCheck.valid) {
        errEl.textContent = `Guest password needs at least: ${pwCheck.missing.join(", ")}.`;
        errEl.classList.remove("hidden");
        return;
      }
    } else if (next.length < 6) {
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

window.openGuestPasswordReset = function () {
  let activeOtp = "";
  let verificationChannel = "";
  let matchedGuest = null;

  openModal(`
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <div>
          <h3 class="text-base font-bold text-slate-900 dark:text-white">Reset Password</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400">Receive a live 6-digit PIN via <span class="font-mono">email</span> or signed-up 11-digit <span class="font-mono">09XXXXXXXXX</span> SMS.</p>
        </div>
        <button type="button" id="close-gpr-modal" class="text-xs text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer">✕</button>
      </div>

      <div id="gpr-step-1" class="space-y-3">
        <div>
          <label class="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Registered Gmail or 11-Digit Mobile Number (09XXXXXXXXX)</label>
          <input id="gpr-contact" type="text" placeholder="you@example.com or 09171234567"
            class="w-full px-3.5 py-2 rounded-lg bg-obsidian border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500" />
        </div>
        <p id="gpr-err-1" class="hidden text-xs text-rose-500 bg-rose-500/10 border border-rose-500/30 rounded-lg p-2"></p>
        <button type="button" id="gpr-send-btn"
          class="w-full py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer">
          Send 6-Digit PIN
        </button>
      </div>

      <form id="gpr-step-2" class="hidden space-y-3">
        <p id="gpr-sent-info" class="text-xs text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-2.5"></p>

        <div>
          <label class="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">6-Digit PIN</label>
          <input id="gpr-otp" type="text" maxlength="6" inputmode="numeric" required placeholder="000000"
            class="w-full px-3.5 py-2 rounded-lg bg-obsidian border border-slate-300 dark:border-slate-700 text-sm font-mono tracking-widest text-slate-900 dark:text-white focus:outline-none focus:border-sky-500" />
        </div>

        <div>
          <div class="flex items-center justify-between mb-1">
            <label class="block text-xs font-medium text-slate-600 dark:text-slate-400">New Password</label>
            <button type="button" id="gpr-toggle-pass"
              class="text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:underline cursor-pointer">
              Show password
            </button>
          </div>
          <input id="gpr-new-pass" type="password" required minlength="8" placeholder="8+ chars, A-Z, a-z, 0-9, symbol"
            class="w-full px-3.5 py-2 rounded-lg bg-obsidian border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500" />
          <p id="gpr-pass-confirm" class="hidden mt-1.5 text-[11px] font-medium"></p>
        </div>

        <p id="gpr-err-2" class="hidden text-xs text-rose-500 bg-rose-500/10 border border-rose-500/30 rounded-lg p-2"></p>

        <button type="submit" id="gpr-save-btn"
          class="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer">
          Verify PIN &amp; Reset Password
        </button>
      </form>
    </div>
  `);

  document.getElementById("close-gpr-modal").onclick = closeModal;

  const newPassInput = document.getElementById("gpr-new-pass");
  const togglePassBtn = document.getElementById("gpr-toggle-pass");
  const passConfirmEl = document.getElementById("gpr-pass-confirm");

  togglePassBtn.onclick = () => {
    const showing = newPassInput.type === "text";
    newPassInput.type = showing ? "password" : "text";
    togglePassBtn.textContent = showing ? "Show password" : "Hide password";
  };

  newPassInput.oninput = () => {
    const val = newPassInput.value;
    if (!val) {
      passConfirmEl.classList.add("hidden");
      return;
    }
    const status = evaluateGuestPassword(val);
    passConfirmEl.classList.remove("hidden");
    if (status.valid) {
      passConfirmEl.textContent = "✓ Strong password (8+ chars, uppercase, lowercase, number, special char).";
      passConfirmEl.className = "mt-1.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400";
    } else {
      passConfirmEl.textContent = `Missing: ${status.missing.join(", ")}.`;
      passConfirmEl.className = "mt-1.5 text-[11px] font-medium text-amber-600 dark:text-amber-400";
    }
  };

  document.getElementById("gpr-send-btn").onclick = async () => {
    const sendBtn = document.getElementById("gpr-send-btn");
    const rawInput = document.getElementById("gpr-contact").value.trim();
    const err1 = document.getElementById("gpr-err-1");
    err1.classList.add("hidden");

    const isGmail = isValidGmail(rawInput);
    const parsed11 = !isGmail ? parseStrict11DigitPhPhone(rawInput) : null;

    if (!isGmail && !parsed11) {
      err1.textContent = "Enter a valid email address or a valid 11-digit number starting with 09 (09XXXXXXXXX).";
      err1.classList.remove("hidden");
      return;
    }

    const usersPool =
      Array.isArray(appState.staffUsers) && appState.staffUsers.length > 0
        ? appState.staffUsers
        : DEFAULT_STAFF_USERS;

    matchedGuest = usersPool.find((u) => {
      if (u.role !== "guest") return false;
      if (isGmail) {
        return String(u.email || "").trim().toLowerCase() === rawInput.toLowerCase();
      }
      const storedParsed = parseStrict11DigitPhPhone(u.phone);
      return storedParsed && storedParsed.local11 === parsed11.local11;
    });

    if (!matchedGuest) {
      err1.textContent = isGmail
        ? "No signed-up guest account found with that email address."
        : `The number ${parsed11.local11} is not signed up on any guest account.`;
      err1.classList.remove("hidden");
      return;
    }

    sendBtn.disabled = true;
    sendBtn.textContent = "Sending PIN...";

    try {
      const sentInfo = document.getElementById("gpr-sent-info");
      activeOtp = String(Math.floor(100000 + Math.random() * 900000));

      if (isGmail) {
        if (
          !GMAIL_OTP_WEBHOOK_URL ||
          GMAIL_OTP_WEBHOOK_URL === "PASTE_YOUR_APPS_SCRIPT_WEB_APP_URL_HERE"
        ) {
          throw new Error("Paste your Google Apps Script Web App URL into GMAIL_OTP_WEBHOOK_URL in js/app.js.");
        }

        verificationChannel = "gmail";

        const res = await fetch(GMAIL_OTP_WEBHOOK_URL, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({
            to_email: matchedGuest.email,
            guest_name: matchedGuest.name || matchedGuest.username,
            otp_code: activeOtp
          })
        });

        if (!res.ok) {
          throw new Error("Failed to send Gmail PIN: " + (await res.text()));
        }

        const result = await res.json().catch(() => ({}));
        if (result.ok === false) {
          throw new Error(result.error || "Failed to send Gmail PIN.");
        }

        sentInfo.textContent = `Live 6-digit PIN sent to ${matchedGuest.email}. If not shown, check your Spam folder.`;
      } else {
        verificationChannel = "sms";

        const smsPayload = {
          recipients: [parsed11.local11],
          message: `Hotel MS Password Reset PIN: ${activeOtp}`
        };
        if (String(TEXTBEE_CONFIG.deviceId || "").trim()) {
          smsPayload.deviceId = String(TEXTBEE_CONFIG.deviceId).trim();
        }

        const smsRes = await fetch(
          "https://api.textbee.dev/api/v1/gateway/send-sms",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-api-key": TEXTBEE_CONFIG.apiKey
            },
            body: JSON.stringify(smsPayload)
          }
        );

        if (!smsRes.ok) {
          const errText = await smsRes.text();
          throw new Error("Failed to send SMS: " + errText);
        }

        sentInfo.textContent = `Live 6-digit SMS PIN sent to ${parsed11.local11}. Check your phone messages.`;
      }

      document.getElementById("gpr-step-1").classList.add("hidden");
      document.getElementById("gpr-step-2").classList.remove("hidden");
    } catch (err) {
      err1.textContent = err?.message || "Failed to send 6-digit PIN.";
      err1.classList.remove("hidden");
    } finally {
      sendBtn.disabled = false;
      sendBtn.textContent = "Send 6-Digit PIN";
    }
  };

  document.getElementById("gpr-step-2").onsubmit = async (e) => {
    e.preventDefault();
    const saveBtn = document.getElementById("gpr-save-btn");
    const enteredOtp = document.getElementById("gpr-otp").value.trim();
    const newPass = newPassInput.value;
    const err2 = document.getElementById("gpr-err-2");
    err2.classList.add("hidden");

    const pwStatus = evaluateGuestPassword(newPass);
    if (!pwStatus.valid) {
      err2.textContent = `Password needs at least: ${pwStatus.missing.join(", ")}.`;
      err2.classList.remove("hidden");
      return;
    }

    saveBtn.disabled = true;
    saveBtn.textContent = "Verifying PIN...";

    try {
      if (!activeOtp || enteredOtp !== activeOtp) {
        throw new Error("Invalid 6-digit PIN.");
      }

      const hashed = await hashPassword(newPass);
      await updateRecord("staff_users", matchedGuest.id, { password: hashed });

      await createRecord("audit_logs", {
        action: "Reset Guest Password",
        target: matchedGuest.username,
        details: `Verified 6-digit PIN via ${verificationChannel === "sms" ? "SMS" : "Gmail"}`,
        actorName: matchedGuest.name || matchedGuest.username,
        actorUsername: matchedGuest.username,
        actorRole: ROLE_LABELS.guest,
        createdAt: new Date().toISOString()
      });

      closeModal();
      alert(`Password confirmed and updated for "${matchedGuest.username}". You can now sign in with your new password.`);
    } catch (err) {
      err2.textContent = err?.message || "Invalid 6-digit PIN.";
      err2.classList.remove("hidden");
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = "Verify PIN & Reset Password";
    }
  };
};

window.openPrivacyPolicyModal = function () {
  openModal(`
    <div class="space-y-4">
      <div class="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
        <div>
          <h3 class="text-base font-bold text-slate-900 dark:text-white">Privacy Policy</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400">Data Privacy Notice for Hotel MS accounts and reservations</p>
        </div>
        <button type="button" id="close-pp-modal" class="text-xs text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer">✕</button>
      </div>

      <div class="space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
        <div>
          <p class="font-semibold text-slate-900 dark:text-white">1. Information We Collect</p>
          <p class="mt-0.5">We collect your full name, mobile number, email address, username, reservation dates, billing/payment references, and service requests needed to manage your stay.</p>
        </div>
        <div>
          <p class="font-semibold text-slate-900 dark:text-white">2. How We Use Your Information</p>
          <p class="mt-0.5">Your details are used solely for account authentication, password recovery PIN delivery, room bookings, check-in/check-out, billing, and guest requests.</p>
        </div>
        <div>
          <p class="font-semibold text-slate-900 dark:text-white">3. Storage &amp; Access Control</p>
          <p class="mt-0.5">Records are stored in our system database and restricted by role so only authorized hotel staff and administrators can access operational records.</p>
        </div>
        <div>
          <p class="font-semibold text-slate-900 dark:text-white">4. Your Choices</p>
          <p class="mt-0.5">You may update your password anytime or contact the front desk / administrator regarding corrections or inquiries about your account records.</p>
        </div>
      </div>

      <div class="flex justify-end pt-2">
        <button type="button" id="done-pp-modal" class="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer">
          Close
        </button>
      </div>
    </div>
  `);

  document.getElementById("close-pp-modal").onclick = closeModal;
  document.getElementById("done-pp-modal").onclick = closeModal;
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
    ["room_previews", "roomPreviews"],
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

window.openTermsModal = function () {
  const d = document.createElement("dialog");
  d.style.cssText = "max-width:32rem;padding:1.5rem;border-radius:12px;color:#111;background:#fff";
  d.innerHTML = `<h3><b>Terms &amp; Refund Policy</b></h3>
  <p><b>Booking:</b> A 30% deposit reserves each room. Prices include VAT. A valid ID is required at check-in (2:00 PM).</p>
  <p><b>Refunds:</b> Cancel at least 48 hours before check-in for a full refund of what you paid. Later cancellations and no-shows forfeit the deposit. If the hotel cancels, you get a full refund.</p>
  <p><b>Discounts:</b> Senior Citizen and PWD guests get 20% off and VAT exemption with a valid ID.</p>
  <p><b>Privacy:</b> Your data is handled under the Data Privacy Act of 2012 (RA 10173). You may ask to access, correct or delete it.</p>
  <p><b>Rules:</b> Guests are liable for damage to hotel property. Payments in this system are simulated.</p>
  <form method="dialog"><button><b>Close</b></button></form>`;
  document.body.appendChild(d);
  d.onclose = () => d.remove();
  d.showModal();
};
