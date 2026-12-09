import * as db from "./services/db.js";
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

const FALLBACK_USERS = [
  { id: "admin-mark", username: "mark123admin", password: "mercado0919", name: "Mark Admin", role: "admin", active: true },
  { id: "admin-default", username: "admin", password: "123", name: "Mark Admin", role: "admin", active: true },
  { id: "fd-default", username: "frontdesk", password: "123", name: "Front Desk Staff", role: "front_desk", active: true },
  { id: "hk-default", username: "housekeeping", password: "123", name: "Housekeeping Staff", role: "housekeeping", active: true },
  { id: "guest-default", username: "guest", password: "123", name: "Sample Guest", phone: "0917-000-0000", email: "guest@email.com", role: "guest", active: true }
];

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
  users: [],
  settings: []
};

async function sha256Hex(text) {
  try {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return "";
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

  const titleEl = document.getElementById("module-title");
  const subEl = document.getElementById("module-subtitle");
  const actionsEl = document.getElementById("header-actions");
  if (titleEl) titleEl.textContent = target.title;
  if (subEl) subEl.textContent = target.subtitle;
  if (actionsEl) actionsEl.innerHTML = "";

  renderSidebar();
  renderActiveModule();
}

function getMergedUsers() {
  const map = new Map();
  FALLBACK_USERS.forEach((u) => map.set(u.username.toLowerCase(), u));
  [...(appState.users || []), ...(appState.staffUsers || [])].forEach((u) => {
    if (u?.username) map.set(String(u.username).trim().toLowerCase(), u);
  });
  return Array.from(map.values());
}

function renderActiveModule() {
  const container = document.getElementById("module-container");
  if (!container || !appState.user) return;

  const mergedUsers = getMergedUsers();
  const stateView = {
    ...appState,
    staffUsers: appState.staffUsers.length ? appState.staffUsers : mergedUsers,
    users: appState.users.length ? appState.users : mergedUsers
  };

  const helpers = {
    navigateTo,
    openModal,
    closeModal,
    logActivity: async (action, target, details = "") => {
      if (!appState.user) return;
      await db.createRecord("audit_logs", {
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
        await db.clearCollection("bookings");
        await db.clearCollection("folio_items");
        await db.clearCollection("payments");
        await db.clearCollection("audit_logs");

        if (includeAccounts) {
          await db.clearCollection("staff_users");
          await db.clearCollection("users");
        }

        await db.resetAllRooms();

        appState.bookings = [];
        appState.folioItems = [];
        appState.payments = [];
        appState.auditLogs = [];
        if (includeAccounts) {
          appState.staffUsers = [];
          appState.users = [];
        }

        const savedTheme = localStorage.getItem("hotel_theme");
        const savedUser = localStorage.getItem("hotel_session_user");
        localStorage.clear();
        if (savedTheme) localStorage.setItem("hotel_theme", savedTheme);

        if (includeAccounts) {
          alert("All system data and custom accounts have been wiped.");
          window.location.reload();
        } else {
          if (savedUser) localStorage.setItem("hotel_session_user", savedUser);
          alert("All bookings, payments, and logs have been cleared, and all rooms are now Available.");
          renderActiveModule();
        }
      } catch (err) {
        console.error("Reset error:", err);
        alert("Failed to clear data: " + (err?.message || err));
      }
    }
  };

  switch (appState.activeModule) {
    case "roomGrid":
      renderRoomGrid(container, stateView, helpers);
      break;
    case "reservations":
      renderReservations(container, stateView, helpers, appState.moduleParams);
      break;
    case "billingPos":
      renderBillingPos(container, stateView, helpers, appState.moduleParams);
      break;
    case "housekeeping":
      renderHousekeeping(container, stateView, helpers);
      break;
    case "reports":
      renderReports(container, stateView, helpers);
      break;
    case "adminSettings":
      renderAdminSettings(container, stateView, helpers);
      break;
    case "guestPortal":
    default:
      renderGuestPortal(container, stateView, helpers);
      break;
  }
}

function enterAppShell(user) {
  appState.user = user;
  localStorage.setItem("hotel_session_user", JSON.stringify(user));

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
  try {
    const username = (document.getElementById("login-username")?.value || "").trim().toLowerCase();
    const password = (document.getElementById("login-password")?.value || "").trim();
    document.getElementById("login-error")?.classList.add("hidden");

    if (!username || !password) {
      showLoginError("Please enter both username and password.");
      return;
    }

    const hashedInput = await sha256Hex(password);
    const allRecords = [
      ...(appState.users || []),
      ...(appState.staffUsers || []),
      ...FALLBACK_USERS
    ];

    const matchedUser = allRecords.find((u) => {
      const uName = String(u?.username || "").trim().toLowerCase();
      if (uName !== username) return false;
      const stored = String(u.password ?? u.passwordHash ?? u.pass ?? u.hash ?? "");
      return stored === password || (hashedInput && stored === hashedInput);
    });

    if (!matchedUser) {
      showLoginError("Invalid username or password.");
      return;
    }

    if (matchedUser.active === false || matchedUser.status === "disabled") {
      showLoginError("This account has been deactivated by an administrator.");
      return;
    }

    enterAppShell(matchedUser);
  } catch (err) {
    console.error("Login error:", err);
    showLoginError("Login error: " + (err?.message || err));
  }
};

window.doSignup = async function () {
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

    const exists = getMergedUsers().some(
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

    const created = (await db.createRecord("staff_users", newGuest)) || newGuest;
    enterAppShell(created);
  } catch (err) {
    console.error("Signup error:", err);
    const errorEl = document.getElementById("signup-error");
    if (errorEl) {
      errorEl.textContent = "Signup error: " + (err?.message || err);
      errorEl.classList.remove("hidden");
    }
  }
};

window.doLogout = function () {
  appState.user = null;
  localStorage.removeItem("hotel_session_user");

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

  const dbStatus = await db.initDatabase();
  const badge = document.getElementById("db-mode-badge");
  if (badge) {
    badge.textContent = dbStatus?.mode === "firebase" ? "Firebase Live" : "Ready";
  }

  const collections = [
    ["rooms", "rooms"],
    ["bookings", "bookings"],
    ["folio_items", "folioItems"],
    ["payments", "payments"],
    ["audit_logs", "auditLogs"],
    ["staff_users", "staffUsers"],
    ["users", "users"],
    ["settings", "settings"]
  ];

  collections.forEach(([colName, stateKey]) => {
    db.subscribeCollection(colName, (items) => {
      appState[stateKey] = Array.isArray(items) ? items : [];

      if ((stateKey === "staffUsers" || stateKey === "users") && appState.user) {
        const refreshed = appState[stateKey].find(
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
  });

  const savedRaw = localStorage.getItem("hotel_session_user");
  if (savedRaw) {
    try {
      const parsed = JSON.parse(savedRaw);
      if (parsed && parsed.username) {
        enterAppShell(parsed);
      }
    } catch {
      localStorage.removeItem("hotel_session_user");
    }
  }
}

bootstrap();
