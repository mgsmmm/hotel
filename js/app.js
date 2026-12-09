import {
  ensureSeedData,
  subscribeCollection,
  createRecord,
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
      phone,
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
