const STORAGE_PREFIX = "hotelos_col_";
const listeners = {};

const DEFAULT_DATA = {
  rooms: [
    { id: "r101", roomNumber: "101", type: "Standard", rate: 2500, status: "available", rush: false, assignedTo: "" },
    { id: "r102", roomNumber: "102", type: "Standard", rate: 2500, status: "occupied", rush: false, assignedTo: "" },
    { id: "r103", roomNumber: "103", type: "Deluxe", rate: 3800, status: "dirty", rush: true, assignedTo: "Maria Santos" },
    { id: "r201", roomNumber: "201", type: "Deluxe", rate: 3800, status: "available", rush: false, assignedTo: "" },
    { id: "r202", roomNumber: "202", type: "Suite", rate: 6200, status: "occupied", rush: false, assignedTo: "" },
    { id: "r203", roomNumber: "203", type: "Suite", rate: 6200, status: "maintenance", rush: false, assignedTo: "Maria Santos" }
  ],
  bookings: [],
  folio_items: [],
  payments: [],
  staff_users: [
    { id: "u1", name: "Mark Admin", username: "mark123admin", password: "mercado0919", role: "admin" },
    { id: "u2", name: "Mark Staff", username: "mark123staff", password: "mercado0919", role: "front_desk" },
    { id: "u3", name: "Mark Guest", username: "mark123guest", phone: "0917-000-0000", email: "guest@hotel.com", password: "mercado0919", role: "guest" },
    { id: "u4", name: "Maria Santos", username: "mark123housekeeping", password: "mercado0919", role: "housekeeping" }
  ],
  settings: [
    { id: "general", taxRate: 12, currency: "₱", hotelName: "HotelOS Grand" }
  ]
};

function readLocal(col) {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + col);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.warn("Storage read error:", e);
  }
  const seed = DEFAULT_DATA[col] ? [...DEFAULT_DATA[col]] : [];
  writeLocal(col, seed, false);
  return seed;
}

function writeLocal(col, items, notify = true) {
  localStorage.setItem(STORAGE_PREFIX + col, JSON.stringify(items));
  if (notify && listeners[col]) {
    listeners[col].forEach((cb) => cb(items));
  }
}

export async function ensureSeedData() {
  Object.keys(DEFAULT_DATA).forEach((col) => {
    if (!localStorage.getItem(STORAGE_PREFIX + col)) {
      writeLocal(col, DEFAULT_DATA[col], false);
    }
  });
}

export function subscribeCollection(col, callback) {
  if (!listeners[col]) listeners[col] = [];
  listeners[col].push(callback);
  callback(readLocal(col));

  return () => {
    listeners[col] = listeners[col].filter((fn) => fn !== callback);
  };
}

export async function createRecord(col, data) {
  const items = readLocal(col);
  const newItem = {
    id: data.id || `${col}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    ...data
  };
  items.push(newItem);
  writeLocal(col, items, true);
  return newItem;
}

export async function updateRecord(col, id, patch) {
  const items = readLocal(col);
  const updated = items.map((item) => (item.id === id ? { ...item, ...patch } : item));
  writeLocal(col, updated, true);
}

export async function deleteRecord(col, id) {
  const items = readLocal(col);
  const filtered = items.filter((item) => item.id !== id);
  writeLocal(col, filtered, true);
}
