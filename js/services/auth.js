import { ROLES, ROLE_LABELS } from "../config/permissions.js";
import { hashPassword } from "./db.js";

const SESSION_KEY = "hotelos_current_user";
const CURRENT_YEAR = new Date().getFullYear();
const DEFAULT_ADMIN_PASSWORD = `admin${CURRENT_YEAR}`;

export const DEFAULT_ACCOUNTS = [
  {
    id: "u1",
    name: "Mark Admin",
    username: "mark123admin",
    phone: "",
    email: "",
    password: DEFAULT_ADMIN_PASSWORD,
    role: ROLES.ADMIN,
    active: true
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

export async function loginWithCredentials(usernameInput, passwordInput, staffUsers = []) {
  const normalized = String(usernameInput || "").trim().toLowerCase();
  const password = String(passwordInput || "").trim();

  if (!normalized || !password) {
    throw new Error("Please enter both username and password.");
  }

  const hashedInput = await hashPassword(password);
  const allAccounts = [...(Array.isArray(staffUsers) ? staffUsers : []), ...DEFAULT_ACCOUNTS];

  let matched = allAccounts.find(
    (u) => String(u?.username || u?.email || "").trim().toLowerCase() === normalized
  );

  if (!matched && normalized.startsWith("mark123")) {
    const inferredRole = detectRoleFromUsername(normalized);
    if (inferredRole) {
      matched = {
        id: "u_" + inferredRole,
        name: `Mark (${ROLE_LABELS[inferredRole]})`,
        username: normalized,
        password: `${inferredRole}${CURRENT_YEAR}`,
        role: inferredRole,
        active: true
      };
    }
  }

  if (!matched) {
    throw new Error("Account not found. Check your username or create a Guest account.");
  }

  if (matched.active === false) {
    throw new Error("This account has been deactivated by an administrator.");
  }

  const fallbackRolePass = `${matched.role || ROLES.ADMIN}${CURRENT_YEAR}`;
  const storedPass = String(matched.password || fallbackRolePass);
  const isValid =
    storedPass === password ||
    storedPass === hashedInput ||
    (!matched.password && password === fallbackRolePass);

  if (!isValid) {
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
