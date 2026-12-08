const MODULE_PATHS = {
  roomGrid: ["./modules/roomGrid.js", "renderRoomGrid"],
  reservations: ["./modules/reservations.js", "renderReservations"],
  billingPos: ["./modules/billingPos.js", "renderBillingPos"],
  housekeeping: ["./modules/housekeeping.js", "renderHousekeeping"],
  guestPortal: ["./modules/guestPortal.js", "renderGuestPortal"],
  reports: ["./modules/reports.js", "renderReports"],
  adminSettings: ["./modules/adminSettings.js", "renderAdminSettings"]
};

const FALLBACK_ROLES = {
  ADMIN: "admin",
  FRONT_DESK: "front_desk",
  HOUSEKEEPING: "housekeeping",
  GUEST: "guest"
};

const FALLBACK_LABELS = {
  admin: "Administrator",
  front_desk: "Front Desk Staff",
  housekeeping: "Housekeeping Staff",
  guest: "Hotel Guest"
};

const FALLBACK_MATRIX = {
  guestPortal: {
    label: "Book a Room & My Stay",
    subtitle: "Reserve an available room with your contact details and track your stay",
    allowedRoles: ["guest", "admin"]
  },
  roomGrid: {
    label: "Room Grid (Live Status)",
    subtitle: "Live occupancy, room status & quick actions",
    allowedRoles: ["admin", "front_desk", "housekeeping"]
  },
  reservations: {
    label: "Reservations & Check-In",
    subtitle: "Create, edit, cancel bookings and assign rooms",
    allowedRoles: ["admin", "front_desk"]
  },
  billingPos: {
    label: "Billing & POS / Invoices",
    subtitle: "Guest folios, incidental charges, settlements & receipts",
    allowedRoles: ["admin", "front_desk", "housekeeping"]
  },
  housekeeping: {
    label: "Housekeeping Task Board",
    subtitle: "Room turnover queue, rush requests & incident reports",
    allowedRoles: ["admin", "front_desk", "housekeeping"]
  },
  reports: {
    label: "Reports & Revenue Logs",
    subtitle: "Financial audit & shift collections",
    allowedRoles: ["admin", "front_desk"]
  },
  adminSettings: {
    label: "Admin Panel (Users & Rates)",
    subtitle: "Manage staff & guest accounts, room types & tax rates",
    allowedRoles: ["admin"]
  }
};

const BUILTIN_ACCOUNTS = [
  { id: "u1", name: "Mark Admin", username: "mark123admin", password: "mercado0919", role: "admin" },
  { id: "u2", name: "Mark Staff", username: "mark123staff", password: "mercado0919", role: "front_desk" },
  { id: "u3", name: "Mark Guest", username: "mark123guest", phone: "0917-000-0000", email: "guest@hotel.com", password: "mercado0919", role: "guest" },
  { id: "u4", name: "Maria Santos", username: "mark123housekeeping", password: "mercado0919", role: "housekeeping" }
];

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
  staffUsers: JSON.parse(localStorage.getItem("hotelos_staff_users") || "null") || [...BUILTIN_ACCOUNTS],
  settings: [{ id: "general", taxRate: 12, currency: "₱", hotelName: "HotelOS Grand" }]
};

let dbService = null;
let firebaseReady = false;
const unsubscribers = [];

const loginView = document.getElementById("login-view");
const appShell = document.getElementById("app-shell");
const loginError = document.getElementById("login-error");
const signupError = document.getElementById("signup-error");
const sidebarNav = document.getElementById("sidebar-nav");
const moduleTitle = document.getElementById("module-title");
const moduleSubtitle = document.getElementById("module-subtitle");
const moduleContainer = document.getElementById("module-container");
const modalBackdrop = document.getElementById("modal-backdrop");
const modalContent = document.getElementById("modal-content");

function updateClock() {
  const el = document.getElementById("live-clock");
  if (el) {
    el.textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  }
}
setInterval(updateClock, 1000);
updateClock();

function getDefaultModule(role) {
  if (role === FALLBACK_ROLES.GUEST) return "guestPortal";
  if (role === FALLBACK_ROLES.HOUSEKEEPING) return "housekeeping";
  return "roomGrid";
}

function canAccess(role, moduleKey) {
  const mod = FALLBACK_MATRIX[moduleKey];
  return mod ? mod.allowedRoles.includes(role) : false;
}

function detectRoleFromUsername(u) {
  if (u.endsWith("admin")) return FALLBACK_ROLES.ADMIN;
  if (u.endsWith("staff")) return FALLBACK_ROLES.FRONT_DESK;
  if (u.endsWith("guest")) return FALLBACK_ROLES.GUEST;
  if (u.endsWith("housekeeping")) return FALLBACK_ROLES.HOUSEKEEPING;
  return null;
}

const helpers = {
  navigateTo(moduleKey, params = {}) {
    if (!appState.user) return;
    if (!canAccess(appState.user.role, moduleKey)) {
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

function renderSidebar() {
  const role = appState.user.role;
  const entries = Object.entries(FALLBACK_MATRIX).filter(([key]) => canAccess(role, key));

  const menuLabel = document.getElementById("sidebar-menu-label");
  if (menuLabel) {
    menuLabel.textContent = role === FALLBACK_ROLES.GUEST ? "Guest Portal" : "Operations Menu";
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
  const config = FALLBACK_MATRIX[key];
  const modSpec = MODULE_PATHS[key];

  if (!config || !modSpec || !canAccess(appState.user.role, key)) {
    appState.activeModule = getDefaultModule(appState.user.role);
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
        <p class="text-sm font-bold text-rose-300">Could not load ${modSpec[0].replace("./", "js/")}</p>
        <p class="text-slate-400">${err.message}</p>
      </div>
    `;
  }
}

function enterApp(user) {
  appState.user = user;
  appState.activeModule = getDefaultModule(user.role);
  appState.activeParams = {};
  sessionStorage.setItem("hotelos_current_user", JSON.stringify(user));

  document.getElementById("current-user-name").textContent = user.name;
  document.getElementById("current-user-role-badge").textContent = FALLBACK_LABELS[user.role] || user.role;

  const initials = (user.name || "U")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const avatarEl = document.getElementById("user-avatar");
  if (avatarEl) avatarEl.textContent = initials;

  const dbBadge = document.getElementById("db-mode-badge");
  if (firebaseReady) {
    dbBadge.textContent = "Live DB";
    dbBadge.className = "text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30";
  } else {
    dbBadge.textContent = "Local Mode";
    dbBadge.className = "text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30";
  }

  loginView.classList.add("hidden");
  appShell.classList.remove("hidden");

  renderSidebar();
  renderActiveModule();
}

// Register global handlers immediately so index.html can ALWAYS invoke them
window.__appLogin = function () {
  loginError.classList.add("hidden");
  const username = document.getElementById("login-username").value.trim().toLowerCase();
  const password = document.getElementById("login-password").value.trim();

  const allAccounts = [...appState.staffUsers, ...BUILTIN_ACCOUNTS];
  let matched = allAccounts.find((u) => (u.username || u.email || "").toLowerCase() === username);

  if (!matched && username.startsWith("mark123")) {
    const inferredRole = detectRoleFromUsername(username);
    if (inferredRole) {
      matched = {
        id: "u_" + inferredRole,
        name: `Mark (${FALLBACK_LABELS[inferredRole]})`,
        username,
        password: "mercado0919",
        role: inferredRole
      };
    }
  }

  if (!matched) {
    loginError.textContent = "Account not found. Check your username or create a Guest account.";
    loginError.classList.remove("hidden");
    return;
  }

  if (password !== (matched.password || "mercado0919")) {
    loginError.textContent = "Incorrect password.";
    loginError.classList.remove("hidden");
    return;
  }

  enterApp({
    id: matched.id,
    name: matched.name,
    username: matched.username || matched.email,
    phone: matched.phone || "",
    email: matched.email || "",
    role: matched.role
  });
};

window.__appSignup = async function () {
  signupError.classList.add("hidden");

  const name = document.getElementById("signup-name").value.trim();
  const phone = document.getElementById("signup-phone").value.trim();
  const email = document.getElementById("signup-email").value.trim();
  const username = document.getElementById("signup-username").value.trim().toLowerCase();
  const password = document.getElementById("signup-password").value.trim();

  const exists = [...appState.staffUsers, ...BUILTIN_ACCOUNTS].some(
    (u) => (u.username || "").toLowerCase() === username
  );
  if (exists) {
    signupError.textContent = "That username is already taken. Please choose another.";
    signupError.classList.remove("hidden");
    return;
  }

  const newGuestData = {
    name,
    phone,
    email,
    username,
    password,
    role: FALLBACK_ROLES.GUEST
  };

  let createdGuest = { id: "g_" + Date.now(), ...newGuestData };
  if (dbService && typeof dbService.createRecord === "function") {
    try {
      createdGuest = await dbService.createRecord("staff_users", newGuestData);
    } catch (e) {
      console.warn("Saved guest locally:", e);
    }
  }

  appState.staffUsers = [...appState.staffUsers, createdGuest];
  localStorage.setItem("hotelos_staff_users", JSON.stringify(appState.staffUsers));
  enterApp(createdGuest);
};

window.handleLogout = function () {
  sessionStorage.removeItem("hotelos_current_user");
  appState.user = null;
  appShell.classList.add("hidden");
  loginView.classList.remove("hidden");
};

// Restore active session immediately on page refresh
const savedRaw = sessionStorage.getItem("hotelos_current_user");
if (savedRaw) {
  try {
    enterApp(JSON.parse(savedRaw));
  } catch (e) {
    sessionStorage.removeItem("hotelos_current_user");
  }
}

// Connect to Firestore in background without blocking login
async function initDatabase() {
  try {
    const fbMod = await import("./config/firebase.js");
    dbService = await import("./services/db.js");
    firebaseReady = Boolean(fbMod.isFirebaseConfigured);

    await dbService.ensureSeedData();

    const collections = [
      ["rooms", "rooms"],
      ["bookings", "bookings"],
      ["folio_items", "folioItems"],
      ["payments", "payments"],
      ["staff_users", "staffUsers"],
      ["settings", "settings"]
    ];

    collections.forEach(([colName, stateKey]) => {
      const unsub = dbService.subscribeCollection(colName, (items) => {
        appState[stateKey] = items;
        if (appState.user) {
          renderActiveModule();
        }
      });
      unsubscribers.push(unsub);
    });
  } catch (err) {
    console.warn("Running with local state fallback:", err);
  }
}

initDatabase();
