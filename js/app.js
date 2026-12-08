const MODULE_PATHS = {
  roomGrid: ["./modules/roomGrid.js", "renderRoomGrid"],
  reservations: ["./modules/reservations.js", "renderReservations"],
  billingPos: ["./modules/billingPos.js", "renderBillingPos"],
  housekeeping: ["./modules/housekeeping.js", "renderHousekeeping"],
  guestPortal: ["./modules/guestPortal.js", "renderGuestPortal"],
  reports: ["./modules/reports.js", "renderReports"],
  adminSettings: ["./modules/adminSettings.js", "renderAdminSettings"]
};

const ROLE_LABELS = {
  admin: "Administrator",
  front_desk: "Front Desk Staff",
  housekeeping: "Housekeeping Staff",
  guest: "Hotel Guest"
};

const PERMISSION_MATRIX = {
  guestPortal: {
    label: "Book a Room & My Stay",
    subtitle: "Reserve a room with your contact details and view your stay",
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

const DEFAULT_ACCOUNTS = [
  { id: "u1", name: "Mark Admin", username: "mark123admin", password: "mercado0919", role: "admin" },
  { id: "u2", name: "Mark Staff", username: "mark123staff", password: "mercado0919", role: "front_desk" },
  { id: "u3", name: "Mark Guest", username: "mark123guest", phone: "0917-000-0000", email: "guest@hotel.com", password: "mercado0919", role: "guest" },
  { id: "u4", name: "Maria Santos", username: "mark123housekeeping", password: "mercado0919", role: "housekeeping" }
];

const appState = {
  user: null,
  activeModule: "roomGrid",
  activeParams: {},
  rooms: [],
  bookings: [],
  folioItems: [],
  payments: [],
  staffUsers: JSON.parse(localStorage.getItem("hotelos_staff_users") || "null") || [...DEFAULT_ACCOUNTS],
  settings: [{ id: "general", taxRate: 12, currency: "₱", hotelName: "GrandStay Hotel" }]
};

let dbService = null;
let firebaseReady = false;

const loginView = document.getElementById("login-view");
const appShell = document.getElementById("app-shell");
const sidebarNav = document.getElementById("sidebar-nav");
const moduleTitle = document.getElementById("module-title");
const moduleSubtitle = document.getElementById("module-subtitle");
const moduleContainer = document.getElementById("module-container");
const modalBackdrop = document.getElementById("modal-backdrop");
const modalContent = document.getElementById("modal-content");

async function hashPassword(plain) {
  const text = String(plain || "").trim();
  if (!text) return "";
  if (/^[a-f0-9]{64}$/i.test(text)) return text.toLowerCase();

  const encoded = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function getDefaultModule(role) {
  if (role === "guest") return "guestPortal";
  if (role === "housekeeping") return "housekeeping";
  return "roomGrid";
}

function canAccess(role, moduleKey) {
  const mod = PERMISSION_MATRIX[moduleKey];
  return mod ? mod.allowedRoles.includes(role) : false;
}

function detectRoleFromUsername(u) {
  if (u.endsWith("admin")) return "admin";
  if (u.endsWith("staff")) return "front_desk";
  if (u.endsWith("guest")) return "guest";
  if (u.endsWith("housekeeping")) return "housekeeping";
  return null;
}

const helpers = {
  navigateTo(moduleKey, params = {}) {
    if (!appState.user) return;
    if (!canAccess(appState.user.role, moduleKey)) {
      alert("Access Denied: Your role cannot access this section.");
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
  const entries = Object.entries(PERMISSION_MATRIX).filter(([key]) => canAccess(role, key));

  sidebarNav.innerHTML = entries
    .map(([key, config]) => {
      const active = appState.activeModule === key;
      return `
        <button type="button" data-nav-module="${key}"
          class="w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-medium transition flex items-center justify-between cursor-pointer ${
            active
              ? "bg-sky-500/15 text-sky-300 border border-sky-500/30"
              : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200 border border-transparent"
          }">
          <span>${config.label}</span>
          ${active ? `<span class="w-1.5 h-1.5 rounded-full bg-sky-400"></span>` : ""}
        </button>
      `;
    })
    .join("");

  sidebarNav.onclick = (e) => {
    const btn = e.target.closest("button[data-nav-module]");
    if (btn) helpers.navigateTo(btn.dataset.navModule);
  };
}

async function renderActiveModule() {
  if (!appState.user) return;
  const key = appState.activeModule;
  const config = PERMISSION_MATRIX[key];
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
      <div class="p-5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
        <p class="font-bold mb-1">Missing or outdated file: ${modSpec[0].replace("./", "js/")}</p>
        <p class="text-rose-300/80">${err.message}</p>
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
  document.getElementById("current-user-role-badge").textContent = ROLE_LABELS[user.role] || user.role;

  const dbBadge = document.getElementById("db-mode-badge");
  dbBadge.textContent = firebaseReady ? "Firebase Live" : "Local Mode";

  loginView.classList.add("hidden");
  appShell.classList.remove("hidden");

  renderSidebar();
  renderActiveModule();
}

// LOGIN HANDLER (Verifies SHA-256 Password Hash)
window.doLogin = async function () {
  const errEl = document.getElementById("login-error");
  errEl.classList.add("hidden");

  const username = document.getElementById("login-username").value.trim().toLowerCase();
  const password = document.getElementById("login-password").value.trim();

  if (!username || !password) {
    errEl.textContent = "Please enter both username and password.";
    errEl.classList.remove("hidden");
    return;
  }

  let matched = appState.staffUsers.find(
    (u) => (u.username || u.email || "").toLowerCase() === username
  );
  if (!matched) {
    matched = DEFAULT_ACCOUNTS.find(
      (u) => (u.username || u.email || "").toLowerCase() === username
    );
  }

  if (!matched && username.startsWith("mark123")) {
    const inferred = detectRoleFromUsername(username);
    if (inferred) {
      matched = {
        id: "u_" + inferred,
        name: `Mark (${ROLE_LABELS[inferred]})`,
        username,
        password: "mercado0919",
        role: inferred
      };
    }
  }

  if (!matched) {
    errEl.textContent = "Invalid username/password (or please sign up).";
    errEl.classList.remove("hidden");
    return;
  }

  const storedHash = await hashPassword(matched.password || "mercado0919");
  const inputHash = await hashPassword(password);

  if (inputHash !== storedHash) {
    errEl.textContent = "Invalid username/password (or please sign up).";
    errEl.classList.remove("hidden");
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

// GUEST SIGN-UP HANDLER (Hashes Password with SHA-256)
window.doSignup = async function () {
  const errEl = document.getElementById("signup-error");
  errEl.classList.add("hidden");

  const name = document.getElementById("signup-name").value.trim();
  const phone = document.getElementById("signup-phone").value.trim();
  const email = document.getElementById("signup-email").value.trim();
  const username = document.getElementById("signup-username").value.trim().toLowerCase();
  const password = document.getElementById("signup-password").value.trim();

  if (!name || !phone || !email || !username || !password) {
    errEl.textContent = "Please fill in all fields.";
    errEl.classList.remove("hidden");
    return;
  }

  const exists = [...appState.staffUsers, ...DEFAULT_ACCOUNTS].some(
    (u) => (u.username || "").toLowerCase() === username
  );
  if (exists) {
    errEl.textContent = "That username is already taken.";
    errEl.classList.remove("hidden");
    return;
  }

  const hashedPassword = await hashPassword(password);

  const newGuest = {
    id: "g_" + Date.now(),
    name,
    phone,
    email,
    username,
    password: hashedPassword,
    role: "guest"
  };

  if (dbService && typeof dbService.createRecord === "function") {
    try {
      const saved = await dbService.createRecord("staff_users", {
        name,
        phone,
        email,
        username,
        password: hashedPassword,
        role: "guest"
      });
      newGuest.id = saved.id;
    } catch (e) {
      console.warn("Saved guest locally:", e);
    }
  }

  appState.staffUsers = [...appState.staffUsers, newGuest];
  localStorage.setItem("hotelos_staff_users", JSON.stringify(appState.staffUsers));
  enterApp(newGuest);
};

// LOGOUT HANDLER
window.doLogout = function () {
  sessionStorage.removeItem("hotelos_current_user");
  appState.user = null;
  appShell.classList.add("hidden");
  loginView.classList.remove("hidden");
};

// Restore existing session on refresh
const existing = sessionStorage.getItem("hotelos_current_user");
if (existing) {
  try {
    enterApp(JSON.parse(existing));
  } catch (e) {
    sessionStorage.removeItem("hotelos_current_user");
  }
}

// Connect to Firestore in background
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
      dbService.subscribeCollection(colName, (items) => {
        appState[stateKey] = items;
        if (appState.user) {
          const badge = document.getElementById("db-mode-badge");
          if (badge) badge.textContent = "Firebase Live";
          renderActiveModule();
        }
      });
    });
  } catch (err) {
    console.warn("Using local state fallback:", err);
  }
}

initDatabase();
