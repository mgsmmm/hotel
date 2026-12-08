import { db, isFirebaseConfigured } from "../config/firebase.js";
import {
  collection,
  doc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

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

window.addEventListener("storage", (e) => {
  if (e.key && e.key.startsWith(STORAGE_PREFIX)) {
    const col = e.key.slice(STORAGE_PREFIX.length);
    if (listeners[col]) {
      const updated = readLocal(col);
      listeners[col].forEach((cb) => cb(updated));
    }
  }
});

export async function ensureSeedData() {
  if (isFirebaseConfigured && db) {
    try {
      const roomsSnap = await getDocs(collection(db, "rooms"));
      if (roomsSnap.empty) {
        for (const r of DEFAULT_DATA.rooms) {
          await setDoc(doc(db, "rooms", r.id), r);
        }
      }
      const usersSnap = await getDocs(collection(db, "staff_users"));
      if (usersSnap.empty) {
        for (const u of DEFAULT_DATA.staff_users) {
          await setDoc(doc(db, "staff_users", u.id), u);
        }
      }
      const settingsSnap = await getDocs(collection(db, "settings"));
      if (settingsSnap.empty) {
        for (const s of DEFAULT_DATA.settings) {
          await setDoc(doc(db, "settings", s.id), s);
        }
      }
      return;
    } catch (err) {
      console.warn("Firestore seed fallback to local:", err);
    }
  }

  Object.keys(DEFAULT_DATA).forEach((col) => {
    if (!localStorage.getItem(STORAGE_PREFIX + col)) {
      writeLocal(col, DEFAULT_DATA[col], false);
    }
  });
}

export function subscribeCollection(col, callback) {
  if (isFirebaseConfigured && db) {
    try {
      return onSnapshot(
        collection(db, col),
        (snapshot) => {
          const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
          callback(items);
        },
        (err) => {
          console.warn(`Firestore listener error on ${col}:`, err);
          callback(readLocal(col));
        }
      );
    } catch (err) {
      console.warn(`Firestore subscribe fallback on ${col}:`, err);
    }
  }

  if (!listeners[col]) listeners[col] = [];
  listeners[col].push(callback);
  callback(readLocal(col));

  return () => {
    listeners[col] = listeners[col].filter((fn) => fn !== callback);
  };
}

export async function createRecord(col, data) {
  if (isFirebaseConfigured && db) {
    try {
      const clean = { ...data };
      delete clean.id;
      const ref = await addDoc(collection(db, col), clean);
      return { id: ref.id, ...clean };
    } catch (err) {
      console.warn(`Firestore create fallback on ${col}:`, err);
    }
  }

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
  if (isFirebaseConfigured && db) {
    try {
      await updateDoc(doc(db, col, id), patch);
      return;
    } catch (err) {
      console.warn(`Firestore update fallback on ${col}:`, err);
    }
  }

  const items = readLocal(col);
  const updated = items.map((item) => (item.id === id ? { ...item, ...patch } : item));
  writeLocal(col, updated, true);
}

export async function deleteRecord(col, id) {
  if (isFirebaseConfigured && db) {
    try {
      await deleteDoc(doc(db, col, id));
      return;
    } catch (err) {
      console.warn(`Firestore delete fallback on ${col}:`, err);
    }
  }

  const items = readLocal(col);
  const filtered = items.filter((item) => item.id !== id);
  writeLocal(col, filtered, true);
}
