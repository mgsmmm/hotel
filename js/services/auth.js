import { ROLES, ROLE_LABELS } from "../config/permissions.js";

const SESSION_KEY = "hotelos_current_user";

const DEMO_ACCOUNTS = {
  [ROLES.ADMIN]: { id: "u1", name: "Admin Manager", email: "admin@hotel.com", role: ROLES.ADMIN },
  [ROLES.FRONT_DESK]: { id: "u2", name: "Alex Rivera", email: "frontdesk@hotel.com", role: ROLES.FRONT_DESK },
  [ROLES.HOUSEKEEPING]: { id: "u3", name: "Maria Santos", email: "housekeeping@hotel.com", role: ROLES.HOUSEKEEPING }
};

export function getCurrentUser() {
  const raw = sessionStorage.getItem(SESSION_KEY);
  return raw ? JSON.parse(raw) : null;
}

export function loginWithDemoRole(role) {
  const user = DEMO_ACCOUNTS[role];
  if (!user) throw new Error("Invalid role selected.");
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(user));
  return user;
}

export function loginWithCredentials(email, password, staffUsers = []) {
  const normalized = email.trim().toLowerCase();
  if (!password || password.length < 4) {
    throw new Error("Password must be at least 4 characters.");
  }

  const matched =
    staffUsers.find((u) => u.email.toLowerCase() === normalized) ||
    Object.values(DEMO_ACCOUNTS).find((u) => u.email === normalized);

  if (!matched) {
    throw new Error("Account not found. Try admin@hotel.com, frontdesk@hotel.com, or housekeeping@hotel.com.");
  }

  sessionStorage.setItem(SESSION_KEY, JSON.stringify(matched));
  return matched;
}

export function logoutUser() {
  sessionStorage.removeItem(SESSION_KEY);
}

export function getRoleDisplayName(role) {
  return ROLE_LABELS[role] || role;
}
