import { isFirebaseConfigured } from "./config/firebase.js";
import {
  ROLES,
  PERMISSION_MATRIX,
  canAccessModule,
  getDefaultModuleForRole
} from "./config/permissions.js";
import { ensureSeedData, subscribeCollection, createRecord } from "./services/db.js";
import {
  DEFAULT_ACCOUNTS,
  getCurrentUser,
  loginWithCredentials,
  setSessionUser,
  logoutUser,
  getRoleDisplayName
} from "./services/auth.js";

const MODULE_PATHS = {
  roomGrid: ["./modules/roomGrid.js", "renderRoomGrid"],
  reservations: ["./modules/reservations.js", "renderReservations"],
  billingPos: ["./modules/billingPos.js", "renderBillingPos"],
  housekeeping: ["./modules/housekeeping.js", "renderHousekeeping"],
  guestPortal: ["./modules/guestPortal.js", "renderGuestPortal"],
  reports: ["./modules/reports.js", "renderReports"],
  adminSettings: ["./modules/adminSettings.js", "renderAdminSettings"]
};

const appState = {
  user: null,
  activeModule: "roomGrid",
  activeParams: {},
  rooms: [
    { id: "r101", roomNumber: "101", type: "Standard", rate: 2500, status: "available", rush: false, assignedTo: "" },
    { id: "r102", roomNumber: "102", type: "Standard", rate: 2500, status: "occupied", rush: false, assignedTo: "" },
    { id: "r103", roomNumber: "103", type: "Deluxe", rate: 3800, status: "dirty", rush: true, assignedTo: "Maria Santos" },
    { id: "r201", roomNumber: "201", type: "Deluxe", rate: 3800, status: "available", rush: false, assignedTo: "" },
    { id: "r202", roomNumber: "202", type: "Suite", rate: 6200, status: "occupied", rush: false, assignedTo: "" },
    { id: "r203", roomNumber: "203", type: "Suite", rate: 6200, status: "maintenance", rush: false, assignedTo: "Maria Santos" }
  ],
  bookings: [],
  folioItems: [],
  payments: [],
  staffUsers: [],
  settings: [{ id: "general", taxRate: 12, currency: "₱", hotelName: "HotelOS Grand" }]
};

const unsubscribers = [];

const loginView = document.getElementById("login-view");
const appShell = document.getElementById("app-shell");
const tabSignin = document.getElementById("tab-signin");
const tabSignup = document.getElementById("tab-signup");
const loginForm = document.getElementById("login-form");
const signupForm = document.getElementById("signup-form");
const loginError = document.getElementById("login-error");
const signupError = document.getElementById("signup-error");
const sidebarNav = document.getElementById("sidebar-nav");
const moduleTitle = document.getElementById("module-title");
const moduleSubtitle = document.getElementById("module-subtitle");
const moduleContainer = document.getElementById("module-container");
const modalBackdrop = document.getElementById("modal-backdrop");
const modalContent = document.getElementById("modal-content");

// Live Clock
function updateClock() {
  const el = document.getElementById("live-clock");
  if (!el) return;
  el.textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}
setInterval(updateClock, 1000);
updateClock();

// Auth Tabs Switcher (Sign In vs Create Guest Account)
if (tabSignin && tabSignup) {
  tabSignin.addEventListener("click", () => {
    tabSignin.className = "py-2 rounded-lg bg-sky-500/15 text-sky-300 border border-sky-500/30 text-xs font-semibold transition cursor-pointer";
    tabSignup.className = "py-2 rounded-lg text-slate-400 hover:text-slate-200 border border-transparent text-xs font-semibold transition cursor-pointer";
    loginForm.classList.remove("hidden");
    signupForm.classList.add("hidden");
    loginError.classList.add("hidden");
  });

  tabSignup.addEventListener("click", () => {
    tabSignup.className = "py-2 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-xs font-semibold transition cursor-pointer";
    tabSignin.className = "py-2 rounded-lg text-slate-400 hover:text-slate-200 border border-transparent text-xs font-semibold transition cursor-pointer";
    signupForm.classList.remove("hidden");
    loginForm.classList.add("hidden");
    signupError.classList.add("hidden");
  });
}

// Show / Hide Password Toggles
function bindPasswordToggle(btnId, inputId) {
  const btn = document.getElementById(btnId);
  const input = document.getElementById(inputId);
  if (btn && input) {
    btn.addEventListener("click", () => {
      const isHidden = input.type === "password";
      input.type = isHidden ? "text" : "password";
      btn.textContent = isHidden ? "Hide" : "Show";
    });
  }
}
bindPasswordToggle("toggle-password-btn", "login-password");
bindPasswordToggle("toggle-signup-password-btn", "signup-password");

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

  const menuLabel = document.getElementById("sidebar-menu-label");
  if (menuLabel) {
    menuLabel.textContent = role === ROLES.GUEST ? "Guest Portal" : "Operations Menu";
  }

  sidebarNav.innerHTML = entries
    .map(([key, config]) => {
      const isActive = appState.activeModule === key;
      return `
        <button data-nav-module="${key}"
          class="w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-medium transition flex items-center justify-between cursor-pointer ${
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

async function renderActiveModule() {
  if (!appState.user) return;
  const key = appState.activeModule;
  const config = PERMISSION_MATRIX[key];
  const modSpec = MODULE_PATHS[key];

  if (!config || !modSpec || !canAccessModule(appState.user.role, key)) {
    const fallback = getDefaultModuleForRole(appState.user.role);
    appState.activeModule = fallback;
    renderSidebar();
    return renderActiveModule();
  }

  moduleTitle.textContent = config.label;
  moduleSubtitle.textContent = config.subtitle;

  try {
    const [path, exportName] = modSpec;
    const mod = await import(path);
    const renderer = mod[exportName];
    if (typeof renderer !== "function") {
      throw new Error(`Missing export ${exportName} in ${path}`);
    }
    renderer(moduleContainer, appState, helpers, appState.activeParams);
  } catch (err) {
    console.error("Module load error:", err);
    moduleContainer.innerHTML = `
      <div class="p-6 rounded-2xl bg-panel border border-rose-500/30 text-xs space-y-2">
        <p class="text-sm font-bold text-rose-300">Module File Missing: ${modSpec[0].replace("./", "js/")}</p>
        <p class="text-slate-400">Make sure <code class="text-sky-300">${modSpec[0].replace("./", "js/")}</code> exists in your GitHub repository.</p>
      </div>
    `;
  }
}

function enterApp(user) {
  appState.user = user;
  appState.activeModule = getDefaultModuleForRole(user.role);
  appState.activeParams = {};

  document.getElementById("current-user-name").textContent = user.name;
  document.getElementById("current-user-role-badge").textContent = getRoleDisplayName(user.role);

  const initials = user.name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const avatarEl = document.getElementById("user-avatar");
  if (avatarEl) avatarEl.textContent = initials || "U";

  const dbBadge = document.getElementById("db-mode-badge");
  if (isFirebaseConfigured) {
    dbBadge.textContent = "Live DB";
    dbBadge.className =
      "text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30";
  } else {
    dbBadge.textContent = "Local Mode";
    dbBadge.className =
      "text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30";
  }

  loginView.classList.add("hidden");
  appShell.classList.remove("hidden");

  renderSidebar();
  renderActiveModule();
}

// Sign In Submit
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

// Guest Sign-Up Submit
signupForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  signupError.classList.add("hidden");

  const name = document.getElementById("signup-name").value.trim();
  const phone = document.getElementById("signup-phone").value.trim();
  const email = document.getElementById("signup-email").value.trim();
  const username = document.getElementById("signup-username").value.trim().toLowerCase();
  const password = document.getElementById("signup-password").value.trim();

  const existing = [...appState.staffUsers, ...DEFAULT_ACCOUNTS].some(
    (u) => (u.username || "").toLowerCase() === username
  );

  if (existing) {
    signupError.textContent = "That username is already taken. Please choose another.";
    signupError.classList.remove("hidden");
    return;
  }

  const newGuest = await createRecord("staff_users", {
    name,
    phone,
    email,
    username,
    password,
    role: ROLES.GUEST
  });

  const sessionUser = setSessionUser(newGuest);
  enterApp(sessionUser);
});

document.getElementById("logout-btn").addEventListener("click", () => {
  logoutUser();
  appState.user = null;
  appShell.classList.add("hidden");
  loginView.classList.remove("hidden");
});

const existingUser = getCurrentUser();
if (existingUser) {
  enterApp(existingUser);
}

async function initDatabase() {
  try {
    await ensureSeedData();
    startRealtimeSubscriptions();
  } catch (err) {
    console.error("Firestore init error:", err);
  }
}

initDatabase();
