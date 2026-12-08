import { isFirebaseConfigured } from "./config/firebase.js";
import {
  PERMISSION_MATRIX,
  canAccessModule,
  getDefaultModuleForRole
} from "./config/permissions.js";
import { ensureSeedData, subscribeCollection } from "./services/db.js";
import {
  getCurrentUser,
  loginWithDemoRole,
  loginWithCredentials,
  logoutUser,
  getRoleDisplayName
} from "./services/auth.js";

import { renderRoomGrid } from "./modules/roomGrid.js";
import { renderReservations } from "./modules/reservations.js";
import { renderBillingPos } from "./modules/billingPos.js";
import { renderHousekeeping } from "./modules/housekeeping.js";
import { renderGuestPortal } from "./modules/guestPortal.js";
import { renderReports } from "./modules/reports.js";
import { renderAdminSettings } from "./modules/adminSettings.js";

const MODULE_RENDERERS = {
  roomGrid: renderRoomGrid,
  reservations: renderReservations,
  billingPos: renderBillingPos,
  housekeeping: renderHousekeeping,
  guestPortal: renderGuestPortal,
  reports: renderReports,
  adminSettings: renderAdminSettings
};

const appState = {
  user: null,
  activeModule: "roomGrid",
  activeParams: {},
  rooms: [],
  bookings: [],
  folioItems: [],
  payments: [],
  staffUsers: [],
  settings: []
};

const unsubscribers = [];

const loginView = document.getElementById("login-view");
const appShell = document.getElementById("app-shell");
const loginForm = document.getElementById("login-form");
const loginError = document.getElementById("login-error");
const sidebarNav = document.getElementById("sidebar-nav");
const moduleTitle = document.getElementById("module-title");
const moduleSubtitle = document.getElementById("module-subtitle");
const moduleContainer = document.getElementById("module-container");
const modalBackdrop = document.getElementById("modal-backdrop");
const modalContent = document.getElementById("modal-content");

const helpers = {
  navigateTo(moduleKey, params = {}) {
    if (!appState.user) return;
    if (!canAccessModule(appState.user.role, moduleKey)) {
      alert("Access Denied: Your role does not have permission for this module.");
      return;
    }
    appState.activeModule = moduleKey;
    appState.activeParams = params;
    renderSidebar();
    renderActiveModule();
  },
  openModal(html) {
    modalContent.innerHTML = html;
    modalBackdrop.classList.remove("hidden");
    modalBackdrop.classList.add("flex");
  },
  closeModal() {
    modalBackdrop.classList.add("hidden");
    modalBackdrop.classList.remove("flex");
    modalContent.innerHTML = "";
  }
};

modalBackdrop.addEventListener("click", (e) => {
  if (e.target === modalBackdrop) helpers.closeModal();
});

function startRealtimeSubscriptions() {
  stopRealtimeSubscriptions();

  const collections = [
    ["rooms", "rooms"],
    ["bookings", "bookings"],
    ["folio_items", "folioItems"],
    ["payments", "payments"],
    ["staff_users", "staffUsers"],
    ["settings", "settings"]
  ];

  collections.forEach(([colName, stateKey]) => {
    const unsub = subscribeCollection(colName, (items) => {
      appState[stateKey] = items;
      if (appState.user) {
        renderActiveModule();
      }
    });
    unsubscribers.push(unsub);
  });
}

function stopRealtimeSubscriptions() {
  while (unsubscribers.length > 0) {
    const fn = unsubscribers.pop();
    if (typeof fn === "function") fn();
  }
}

function renderSidebar() {
  const role = appState.user.role;
  const entries = Object.entries(PERMISSION_MATRIX).filter(([key]) =>
    canAccessModule(role, key)
  );

  sidebarNav.innerHTML = entries
    .map(([key, config]) => {
      const isActive = appState.activeModule === key;
      return `
        <button data-nav-module="${key}"
          class="w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-medium transition flex items-center justify-between ${
            isActive
              ? "bg-sky-500/15 text-sky-300 border border-sky-500/30"
              : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200 border border-transparent"
          }">
          <span>${config.label}</span>
          ${isActive ? `<span class="w-1.5 h-1.5 rounded-full bg-sky-400"></span>` : ""}
        </button>
      `;
    })
    .join("");

  sidebarNav.onclick = (e) => {
    const btn = e.target.closest("button[data-nav-module]");
    if (btn) {
      helpers.navigateTo(btn.dataset.navModule);
    }
  };
}

function renderActiveModule() {
  if (!appState.user) return;
  const key = appState.activeModule;
  const config = PERMISSION_MATRIX[key];
  const renderer = MODULE_RENDERERS[key];

  if (!config || !renderer || !canAccessModule(appState.user.role, key)) {
    const fallback = getDefaultModuleForRole(appState.user.role);
    appState.activeModule = fallback;
    renderSidebar();
    return renderActiveModule();
  }

  moduleTitle.textContent = config.label;
  moduleSubtitle.textContent = config.subtitle;
  renderer(moduleContainer, appState, helpers, appState.activeParams);
}

function enterApp(user) {
  appState.user = user;
  appState.activeModule = getDefaultModuleForRole(user.role);
  appState.activeParams = {};

  document.getElementById("current-user-name").textContent = user.name;
  document.getElementById("current-user-role-badge").textContent = getRoleDisplayName(user.role);

  const dbBadge = document.getElementById("db-mode-badge");
  if (isFirebaseConfigured) {
    dbBadge.textContent = "Firebase Live";
    dbBadge.className =
      "ml-2 text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30";
  } else {
    dbBadge.textContent = "Local Demo Mode";
    dbBadge.className =
      "ml-2 text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30";
  }

  loginView.classList.add("hidden");
  appShell.classList.remove("hidden");

  renderSidebar();
  renderActiveModule();
}

// Attach Auth Handlers IMMEDIATELY so login never waits on network calls
loginForm.addEventListener("submit", (e) => {
  e.preventDefault();
  loginError.classList.add("hidden");
  const username = document.getElementById("login-username").value;
  const password = document.getElementById("login-password").value;

  try {
    const user = loginWithCredentials(username, password, appState.staffUsers);
    enterApp(user);
  } catch (err) {
    loginError.textContent = err.message;
    loginError.classList.remove("hidden");
  }
});

document.querySelectorAll(".demo-login-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const user = loginWithDemoRole(btn.dataset.demoRole);
    enterApp(user);
  });
});

document.getElementById("logout-btn").addEventListener("click", () => {
  logoutUser();
  appState.user = null;
  appShell.classList.add("hidden");
  loginView.classList.remove("hidden");
});

// Restore session immediately if already logged in
const existingUser = getCurrentUser();
if (existingUser) {
  enterApp(existingUser);
}

// Initialize DB sync in background
async function initDatabase() {
  try {
    await ensureSeedData();
    startRealtimeSubscriptions();
  } catch (err) {
    console.error("Firestore init error (check Firestore Rules):", err);
    const dbBadge = document.getElementById("db-mode-badge");
    if (dbBadge) {
      dbBadge.textContent = "Check Firestore Rules";
      dbBadge.className =
        "ml-2 text-[10px] px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30";
    }
  }
}

initDatabase();
