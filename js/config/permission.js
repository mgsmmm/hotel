export const ROLES = {
  ADMIN: "admin",
  FRONT_DESK: "front_desk",
  HOUSEKEEPING: "housekeeping",
  GUEST: "guest"
};

export const ROLE_LABELS = {
  [ROLES.ADMIN]: "Administrator",
  [ROLES.FRONT_DESK]: "Front Desk Staff",
  [ROLES.HOUSEKEEPING]: "Housekeeping Staff",
  [ROLES.GUEST]: "Hotel Guest"
};

export const PERMISSION_MATRIX = {
  roomGrid: {
    label: "Room Grid (Live Status)",
    subtitle: "Live occupancy, room status & quick actions",
    allowedRoles: [ROLES.ADMIN, ROLES.FRONT_DESK, ROLES.HOUSEKEEPING],
    actions: {
      checkInOut: [ROLES.ADMIN, ROLES.FRONT_DESK],
      updateCleanStatus: [ROLES.ADMIN, ROLES.HOUSEKEEPING]
    }
  },
  reservations: {
    label: "Reservations & Check-In",
    subtitle: "Create, edit, cancel bookings and assign rooms",
    allowedRoles: [ROLES.ADMIN, ROLES.FRONT_DESK],
    actions: {
      manageBookings: [ROLES.ADMIN, ROLES.FRONT_DESK]
    }
  },
  billingPos: {
    label: "Billing & POS / Invoices",
    subtitle: "Guest folios, incidental charges, settlements & receipts",
    allowedRoles: [ROLES.ADMIN, ROLES.FRONT_DESK, ROLES.HOUSEKEEPING],
    actions: {
      settleBill: [ROLES.ADMIN, ROLES.FRONT_DESK],
      addRoomServiceCharge: [ROLES.ADMIN, ROLES.FRONT_DESK],
      logMinibarOrDamage: [ROLES.ADMIN, ROLES.FRONT_DESK, ROLES.HOUSEKEEPING],
      voidOrDiscount: [ROLES.ADMIN]
    }
  },
  housekeeping: {
    label: "Housekeeping Task Board",
    subtitle: "Room turnover queue, rush requests & incident reports",
    allowedRoles: [ROLES.ADMIN, ROLES.FRONT_DESK, ROLES.HOUSEKEEPING],
    actions: {
      assignTasks: [ROLES.ADMIN],
      requestRush: [ROLES.ADMIN, ROLES.FRONT_DESK],
      markRoomState: [ROLES.ADMIN, ROLES.HOUSEKEEPING]
    }
  },
  guestPortal: {
    label: "Guest Booking & Folio",
    subtitle: "Browse available rooms, book a stay & view your bill",
    allowedRoles: [ROLES.GUEST, ROLES.ADMIN],
    actions: {
      bookRoom: [ROLES.GUEST, ROLES.ADMIN]
    }
  },
  reports: {
    label: "Reports & Revenue Logs",
    subtitle: "Financial audit & shift collections",
    allowedRoles: [ROLES.ADMIN, ROLES.FRONT_DESK],
    actions: {
      fullRevenueLogs: [ROLES.ADMIN],
      shiftSummaryOnly: [ROLES.ADMIN, ROLES.FRONT_DESK]
    }
  },
  adminSettings: {
    label: "User & Rate Management",
    subtitle: "Manage staff RBAC accounts, room types & tax rates",
    allowedRoles: [ROLES.ADMIN],
    actions: {
      manageUsersAndRates: [ROLES.ADMIN]
    }
  }
};

export function canAccessModule(role, moduleKey) {
  const mod = PERMISSION_MATRIX[moduleKey];
  return mod ? mod.allowedRoles.includes(role) : false;
}

export function canPerformAction(role, moduleKey, actionKey) {
  const mod = PERMISSION_MATRIX[moduleKey];
  if (!mod || !mod.actions[actionKey]) return false;
  return mod.actions[actionKey].includes(role);
}

export function getDefaultModuleForRole(role) {
  if (role === ROLES.HOUSEKEEPING) return "housekeeping";
  if (role === ROLES.GUEST) return "guestPortal";
  return "roomGrid";
}
