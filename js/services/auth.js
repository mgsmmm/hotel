import { ROLES, ROLE_LABELS } from "../config/permissions.js";

const SESSION_KEY = "hotelos_current_user";

export const DEFAULT_ACCOUNTS = {
  [ROLES.ADMIN]: {
    id: "u1",
    name: "Mark Admin",
    username: "mark123admin",
    password: "mercado0919",
    role: ROLES.ADMIN
  },
  [ROLES.FRONT_DESK]: {
    id: "u2",
    name: "Mark Staff",
    username: "mark123staff",
    password: "mercado0919",
    role: ROLES.FRONT_DESK
  },
  [ROLES.GUEST]: {
    id: "u3",
    name: "Mark Guest",
    username: "mark123guest",
    password: "mercado0919",
    role: ROLES.GUEST
  },
  [ROLES.HOUSEKEEPING]: {
    id: "u4",
    name: "Maria Santos",
    username: "mark123housekeeping",
    password: "mercado0919",
    role: ROLES.HOUSEKEEPING
  }
};

export function getCurrentUser() {
  const raw = sessionStorage.getItem(SESSION_KEY);
  return raw ? JSON.parse(raw) : null;
}

export function loginWithDemoRole(role) {
  const user = DEFAULT_ACCOUNTS[role];
  if (!user) throw new Error("Invalid role selected.");
  const safeUser = { id: user.id, name: user.name, username: user.username, role: user.role };
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(safeUser));
  return safeUser;
}

export function loginWithCredentials(usernameInput, passwordInput, staffUsers = []) {
  const normalized = usernameInput.trim().toLowerCase();
  const password = passwordInput.trim();

  const allAccounts = [
    ...staffUsers,
    ...Object.values(DEFAULT_ACCOUNTS)
  ];

  const matched = allAccounts.find(
    (u) => (u.username || u.email || "").toLowerCase() === normalized
  );

  if (!matched) {
    throw new Error("Invalid username. Try mark123admin, mark123staff, or mark123guest.");
  }

  const expectedPassword = matched.password || "mercado0919";
  if (password !== expectedPassword) {
    throw new Error("Incorrect password.");
  }

  const safeUser = {
    id: matched.id,
    name: matched.name,
    username: matched.username || matched.email,
    role: matched.role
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
