import { ROLES, ROLE_LABELS } from "../config/permissions.js";

const SESSION_KEY = "hotelos_current_user";

export const DEFAULT_ACCOUNTS = [
  {
    id: "u1",
    name: "Mark Admin",
    username: "mark123admin",
    password: "mercado0919",
    role: ROLES.ADMIN
  },
  {
    id: "u2",
    name: "Mark Staff",
    username: "mark123staff",
    password: "mercado0919",
    role: ROLES.FRONT_DESK
  },
  {
    id: "u3",
    name: "Mark Guest",
    username: "mark123guest",
    phone: "0917-000-0000",
    email: "guest@hotel.com",
    password: "mercado0919",
    role: ROLES.GUEST
  },
  {
    id: "u4",
    name: "Maria Santos",
    username: "mark123housekeeping",
    password: "mercado0919",
    role: ROLES.HOUSEKEEPING
  }
];

function detectRoleFromUsername(username) {
  if (username.endsWith("admin")) return ROLES.ADMIN;
  if (username.endsWith("staff")) return ROLES.FRONT_DESK;
  if (username.endsWith("guest")) return ROLES.GUEST;
  if (username.endsWith("housekeeping")) return ROLES.HOUSEKEEPING;
  return null;
}

export function getCurrentUser() {
  const raw = sessionStorage.getItem(SESSION_KEY);
  return raw ? JSON.parse(raw) : null;
}

export function loginWithCredentials(usernameInput, passwordInput, staffUsers = []) {
  const normalized = usernameInput.trim().toLowerCase();
  const password = passwordInput.trim();

  const allAccounts = [...staffUsers, ...DEFAULT_ACCOUNTS];
  let matched = allAccounts.find(
    (u) => (u.username || u.email || "").toLowerCase() === normalized
  );

  if (!matched && normalized.startsWith("mark123")) {
    const inferredRole = detectRoleFromUsername(normalized);
    if (inferredRole) {
      matched = {
        id: "u_" + inferredRole,
        name: `Mark (${ROLE_LABELS[inferredRole]})`,
        username: normalized,
        password: "mercado0919",
        role: inferredRole
      };
    }
  }

  if (!matched) {
    throw new Error("Account not found. Check your username or create a Guest account.");
  }

  if (password !== (matched.password || "mercado0919")) {
    throw new Error("Incorrect password.");
  }

  const safeUser = {
    id: matched.id,
    name: matched.name,
    username: matched.username || matched.email,
    phone: matched.phone || "",
    email: matched.email || "",
    role: matched.role
  };

  sessionStorage.setItem(SESSION_KEY, JSON.stringify(safeUser));
  return safeUser;
}

export function setSessionUser(userObj) {
  const safeUser = {
    id: userObj.id,
    name: userObj.name,
    username: userObj.username,
    phone: userObj.phone || "",
    email: userObj.email || "",
    role: userObj.role
  };
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(safeUser));
  return safeUser;
}

export function logoutUser() {
  sessionStorage.removeItem(SESSION_KEY);
}

export function getRoleDisplayName(role) {
  return ROLE_LABELS[role] || role;
}
