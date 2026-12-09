import {
  initDatabase,
  subscribeCollection,
  createRecord,
  updateRecord,
  deleteRecord
} from "./services/db.js";
import { renderRoomGrid } from "./modules/roomGrid.js";
import { renderReservations } from "./modules/reservations.js";
import { renderBillingPos } from "./modules/billingPos.js";
import { renderHousekeeping } from "./modules/housekeeping.js";
import { renderReports } from "./modules/reports.js";
import { renderAdminSettings } from "./modules/adminSettings.js";
import { renderGuestPortal } from "./modules/guestPortal.js";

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
    { id: "reports", label: "Reports & Revenue Logs", title: "Reports & Revenue Logs", subtitle: "Collected revenue, payment receipts & staff activity audit logs" },
    { id: "adminSettings", label: "Admin Panel (Users & Rates)", title: "Admin Panel", subtitle: "Manage room rates, hotel tax settings & user accounts" },
    { id: "guestPortal", label: "Book a Room & My Stay", title: "Book a Room & My Stay", subtitle: "Preview room categories, reserve a room & track stay charges" }
  ],
  front_desk: [
    { id: "roomGrid", label: "Room Grid (Live Status)", title: "Room Grid", subtitle: "Live occupancy, room status & quick actions" },
    { id: "reservations", label: "Reservations & Check-In", title: "Reservations & Check-In", subtitle: "Manage incoming bookings, walk-ins & room assignments" },
    { id: "billingPos", label: "Billing & POS / Invoices", title: "Billing & POS / Invoices", subtitle: "Guest folios, incidental charges & payment settlement" },
    { id: "housekeeping", label: "Housekeeping Task Board", title: "Housekeeping Task Board", subtitle: "Monitor room readiness and flag rush cleans" },
    { id: "reports", label: "Reports & Revenue Logs", title: "Reports & Revenue Logs", subtitle: "Payment receipts & staff activity audit logs" }
  ],
  housekeeping: [
    { id: "housekeeping", label: "Housekeeping Task Board", title: "Housekeeping Task Board", subtitle: "Clean dirty rooms, clear rush queue & report maintenance" },
    { id: "roomGrid", label: "Room Grid (Live Status)", title: "Room Grid", subtitle: "View current room occupancy and status across floors" }
  ],
  guest: [
    { id: "guestPortal", label: "Book a Room & My Stay", title: "Book a Room & My Stay", subtitle: "Reserve a room with your contact details and view your stay" }
  ]
};

const appState = {
  user: null,
  activeModule: "roomGrid",
  moduleParams: {},
  rooms: [],
  bookings: [],
  folioItems: [],
  payments: [],
  auditLogs: [],
  staffUsers: [],
  settings: []
};

const unsubscribers = [];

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
}

function enterAppShell(user) {
  appState.user = user;
  localStorage.setItem("hotelms_session_user", JSON.stringify(user));

  document.getElementById("login-view")?.classList.add("hidden");
  document.getElementById("app-shell")?.classList.remove("hidden");

  const nameEl = document.getElementById("current-user-name");
  const roleEl = document.getElementById("current-user-role-badge");
  if (nameEl) nameEl.textContent = user.name || user.username;
  if (roleEl) roleEl.textContent = ROLE_LABELS[user.role] || user.role;

  const allowed = getAllowedModules(user.role);
  const initialModule = allowed.some((m) => m.id === appState.activeModule)
    ? appState.activeModule
    : allowed[0].id;

  navigateTo(initialModule);
}

window.doLogin = async function () {
  const usernameInput = document.getElementById("login-username");
  const passwordInput = document.getElementById("login-password");
  const errorEl = document.getElementById("login-error");

  const username = (usernameInput?.value || "").trim().toLowerCase();
  const password = (passwordInput?.value || "").trim();

  if (errorEl) errorEl.classList.add("hidden");

  if (!username || !password) {
    if (errorEl) {
      errorEl.textContent = "Please enter both username and password.";
      errorEl.classList.remove("hidden");
    }
    return;
  }

  const matchedUser = appState.staffUsers.find(
    (u) =>
      String(u.username || "").trim().toLowerCase() === username &&
      String(u.password || "") === password
  );

  if (!matchedUser) {
    if (errorEl) {
      errorEl.textContent = "Invalid username or password.";
      errorEl.classList.remove("hidden");
    }
    return;
  }

  if (matchedUser.active === false) {
    if (errorEl) {
      errorEl.textContent = "This account has been deactivated by an administrator.";
      errorEl.classList.remove("hidden");
    }
    return;
  }

  enterAppShell(matchedUser);
};

window.doSignup = async function () {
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

  const exists = appState.staffUsers.some(
    (u) => String(u.username || "").trim().toLowerCase() === username.toLowerCase()
  );
  if (exists) {
    if (errorEl) {
      errorEl.textContent = "That username is already taken. Please choose another.";
      errorEl.classList.remove("hidden");
    }
    return;
  }

  const newGuest = {
    name,
    phone,
    email,
    username,
    password,
    role: "guest",
    active: true,
    createdAt: new Date().toISOString()
  };

  const created = await createRecord("staff_users", newGuest);
  enterAppShell(created || newGuest);
};

window.doLogout = function () {
  appState.user = null;
  localStorage.removeItem("hotelms_session_user");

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

  const dbStatus = await initDatabase();
  const badge = document.getElementById("db-mode-badge");
  if (badge) {
    badge.textContent = dbStatus?.mode === "firebase" ? "Firebase Live" : "Local Storage";
  }

  const collections = [
    ["rooms", "rooms"],
    ["bookings", "bookings"],
    ["folio_items", "folioItems"],
    ["payments", "payments"],
    ["audit_logs", "auditLogs"],
    ["staff_users", "staffUsers"],
    ["settings", "settings"]
  ];

  collections.forEach(([colName, stateKey]) => {
    const unsub = subscribeCollection(colName, (items) => {
      appState[stateKey] = items;

      if (stateKey === "staffUsers" && appState.user) {
        const refreshed = items.find(
          (u) => u.id === appState.user.id || u.username === appState.user.username
        );
        if (refreshed) {
          appState.user = refreshed;
          const nameEl = document.getElementById("current-user-name");
          if (nameEl) nameEl.textContent = refreshed.name || refreshed.username;
        }
      }

      if (appState.user) {
        renderActiveModule();
      }
    });
    if (typeof unsub === "function") unsubscribers.push(unsub);
  });

  // Restore saved session if still valid
  const savedRaw = localStorage.getItem("hotelms_session_user");
  if (savedRaw) {
    try {
      const parsed = JSON.parse(savedRaw);
      const validUser =
        appState.staffUsers.find(
          (u) => u.username === parsed.username && u.active !== false
        ) || parsed;
      if (validUser && validUser.username) {
        enterAppShell(validUser);
      }
    } catch {
      localStorage.removeItem("hotelms_session_user");
    }
  }
}

bootstrap();
