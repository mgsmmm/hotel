import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
  getFirestore,
  collection,
  doc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  writeBatch
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDYhCsiWTutqQvn6hRpkCVsy3kGqcduqeM",
  authDomain: "hotel-19ba8.firebaseapp.com",
  projectId: "hotel-19ba8",
  storageBucket: "hotel-19ba8.firebasestorage.app",
  messagingSenderId: "742225407019",
  appId: "1:742225407019:web:758df0b99840e5b35c4e6e",
  measurementId: "G-VZXDF8GLSS"
};

let app = null;
export let db = null;
export let isFirebaseConfigured = false;

try {
  app = initializeApp(firebaseConfig);
  db = getFirestore(app);
  isFirebaseConfigured = true;
} catch (err) {
  console.warn("Firebase init fallback to localStorage:", err);
  isFirebaseConfigured = false;
}

const STORAGE_PREFIX = "hotelos_col_";
const listeners = {};
const CURRENT_YEAR = new Date().getFullYear();
const DEFAULT_ADMIN_PASSWORD = `admin${CURRENT_YEAR}`;

export async function hashPassword(plain) {
  const text = String(plain || "").trim();
  if (!text) return "";
  if (/^[a-f0-9]{64}$/i.test(text)) return text.toLowerCase();

  const encoded = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export const ROOM_CATEGORY_INFO = {
  "Standard Room": {
    rate: 2500,
    description: "Budget-friendly option with essential amenities and standard views."
  },
  "Superior Room": {
    rate: 3200,
    description: "Positioned between Standard and Deluxe in size, comfort, and view."
  },
  "Deluxe Room": {
    rate: 3800,
    description: "Larger layout on a higher floor offering city or garden views."
  },
  "Executive / Club Room": {
    rate: 4800,
    description: "Business-ready room with dedicated workspace and executive lounge access (free breakfast & evening snacks)."
  },
  "Family Room": {
    rate: 5500,
    description: "Spacious multi-bed setup designed to comfortably sleep parents and kids together."
  },
  "Junior Suite / Studio": {
    rate: 6800,
    description: "Oversized single room with a distinct sitting/lounge area and compact kitchenette."
  },
  "Suite": {
    rate: 9500,
    description: "Separate living room and bedroom area (One-Bedroom, Executive, and Presidential tiers)."
  }
};

export function generateHotelRooms() {
  const list = [];

  for (let i = 1; i <= 25; i++) {
    const num = String(100 + i);
    list.push({
      id: `r${num}`,
      roomNumber: num,
      floor: 1,
      type: "Standard Room",
      description: ROOM_CATEGORY_INFO["Standard Room"].description,
      rate: 2500,
      status: "available",
      rush: false,
      assignedTo: ""
    });
  }
  for (let i = 1; i <= 25; i++) {
    const num = String(200 + i);
    list.push({
      id: `r${num}`,
      roomNumber: num,
      floor: 2,
      type: "Standard Room",
      description: ROOM_CATEGORY_INFO["Standard Room"].description,
      rate: 2500,
      status: "available",
      rush: false,
      assignedTo: ""
    });
  }

  for (let i = 1; i <= 15; i++) {
    const num = String(300 + i);
    list.push({
      id: `r${num}`,
      roomNumber: num,
      floor: 3,
      type: "Superior Room",
      description: ROOM_CATEGORY_INFO["Superior Room"].description,
      rate: 3200,
      status: "available",
      rush: false,
      assignedTo: ""
    });
  }

  for (let i = 1; i <= 15; i++) {
    const num = String(400 + i);
    list.push({
      id: `r${num}`,
      roomNumber: num,
      floor: 4,
      type: "Deluxe Room",
      description: ROOM_CATEGORY_INFO["Deluxe Room"].description,
      rate: 3800,
      status: "available",
      rush: false,
      assignedTo: ""
    });
  }

  for (let i = 1; i <= 10; i++) {
    const num = String(500 + i);
    list.push({
      id: `r${num}`,
      roomNumber: num,
      floor: 5,
      type: "Executive / Club Room",
      description: ROOM_CATEGORY_INFO["Executive / Club Room"].description,
      rate: 4800,
      status: "available",
      rush: false,
      assignedTo: ""
    });
  }

  for (let i = 1; i <= 10; i++) {
    const num = String(600 + i);
    list.push({
      id: `r${num}`,
      roomNumber: num,
      floor: 6,
      type: "Family Room",
      description: ROOM_CATEGORY_INFO["Family Room"].description,
      rate: 5500,
      status: "available",
      rush: false,
      assignedTo: ""
    });
  }

  for (let i = 1; i <= 10; i++) {
    const num = String(700 + i);
    list.push({
      id: `r${num}`,
      roomNumber: num,
      floor: 7,
      type: "Junior Suite / Studio",
      description: ROOM_CATEGORY_INFO["Junior Suite / Studio"].description,
      rate: 6800,
      status: "available",
      rush: false,
      assignedTo: ""
    });
  }

  for (let i = 1; i <= 10; i++) {
    const num = String(800 + i);
    const subTier =
      i <= 5 ? "One-Bedroom Suite" : i <= 8 ? "Executive Suite" : "Presidential Suite";
    const rate = i <= 5 ? 9500 : i <= 8 ? 13000 : 18000;
    list.push({
      id: `r${num}`,
      roomNumber: num,
      floor: 8,
      type: "Suite",
      subTier,
      description: `${subTier} — Separate living area and bedroom with panoramic city views.`,
      rate,
      status: "available",
      rush: false,
      assignedTo: ""
    });
  }

  return list;
}

export const DEFAULT_STAFF_USERS = [
  {
    id: "u1",
    name: "Mark Admin",
    username: "mark123admin",
    password: DEFAULT_ADMIN_PASSWORD,
    role: "admin",
    active: true
  }
];

const DEFAULT_DATA = {
  rooms: generateHotelRooms(),
  bookings: [],
  folio_items: [],
  payments: [],
  guest_requests: [],
  audit_logs: [],
  staff_users: DEFAULT_STAFF_USERS,
  settings: [
    { id: "general", taxRate: 12, currency: "₱", hotelName: "Hotel MS" }
  ]
};

function readLocal(col) {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + col);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (col === "rooms" && (!Array.isArray(parsed) || parsed.length < 120)) {
        const freshRooms = generateHotelRooms();
        writeLocal("rooms", freshRooms, false);
        return freshRooms;
      }
      return parsed;
    }
  } catch (e) {
    console.warn("Storage read error:", e);
  }
  const seed = col === "rooms" ? generateHotelRooms() : DEFAULT_DATA[col] ? [...DEFAULT_DATA[col]] : [];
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
      if (roomsSnap.size < 120) {
        const batch = writeBatch(db);
        const fullRooms = generateHotelRooms();
        const validIds = new Set(fullRooms.map((r) => r.id));

        roomsSnap.docs.forEach((d) => {
          if (!validIds.has(d.id)) {
            batch.delete(d.ref);
          }
        });

        for (const r of fullRooms) {
          batch.set(doc(db, "rooms", r.id), r, { merge: true });
        }
        await batch.commit();
      }

      const usersSnap = await getDocs(collection(db, "staff_users"));
      if (usersSnap.empty) {
        for (const u of DEFAULT_STAFF_USERS) {
          const hashed = await hashPassword(u.password);
          await setDoc(doc(db, "staff_users", u.id), { ...u, password: hashed });
        }
      } else {
        for (const d of usersSnap.docs) {
          const data = d.data();
          if (data.password && !/^[a-f0-9]{64}$/i.test(data.password)) {
            const hashed = await hashPassword(data.password);
            await updateDoc(doc(db, "staff_users", d.id), { password: hashed });
          }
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

  for (const col of Object.keys(DEFAULT_DATA)) {
    const items = readLocal(col);
    if (col === "staff_users") {
      let changed = false;
      for (const u of items) {
        if (u.password && !/^[a-f0-9]{64}$/i.test(u.password)) {
          u.password = await hashPassword(u.password);
          changed = true;
        }
      }
      if (changed) writeLocal("staff_users", items, false);
    }
  }
}

// Strips characters that could turn saved text into HTML.
export function clean(value) {
  if (typeof value === "string") return value.replace(/[<>"]/g, "");
  if (Array.isArray(value)) return value.map(clean);
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clean(v)]));
  }
  return value;
}

export function subscribeCollection(col, callback) {
  if (isFirebaseConfigured && db) {
    try {
      return onSnapshot(
        collection(db, col),
        (snapshot) => {
          const items = snapshot.docs.map((d) => clean({ id: d.id, ...d.data() }));
          callback(items);
        },
        (err) => {
          console.warn(`Firestore listener error on ${col}:`, err);
          callback(clean(readLocal(col)));
        }
      );
    } catch (err) {
      console.warn(`Firestore subscribe fallback on ${col}:`, err);
    }
  }

  if (!listeners[col]) listeners[col] = [];
  listeners[col].push(callback);
  callback(clean(readLocal(col)));

  return () => {
    listeners[col] = listeners[col].filter((fn) => fn !== callback);
  };
}

export async function createRecord(col, data) {
  data = clean(data);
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
  patch = clean(patch);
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

export async function clearCollection(col) {
  if (isFirebaseConfigured && db) {
    const snap = await getDocs(collection(db, col));
    if (!snap.empty) {
      for (let i = 0; i < snap.docs.length; i += 400) {
        const batch = writeBatch(db);
        snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
  }
  writeLocal(col, [], true);
}

export async function resetAllRooms() {
  const fullRooms = generateHotelRooms();

  if (isFirebaseConfigured && db) {
    const snap = await getDocs(collection(db, "rooms"));
    const batch = writeBatch(db);
    const validIds = new Set(fullRooms.map((r) => r.id));

    snap.docs.forEach((d) => {
      if (!validIds.has(d.id)) {
        batch.delete(d.ref);
      }
    });

    for (const r of fullRooms) {
      batch.set(doc(db, "rooms", r.id), {
        ...r,
        status: "available",
        rush: false,
        assignedTo: "",
        updatedBy: ""
      });
    }

    await batch.commit();
  }

  writeLocal("rooms", fullRooms, true);
}
