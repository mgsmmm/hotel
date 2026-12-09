import { db, isFirebaseConfigured } from "../config/firebase.js";
import {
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

const STORAGE_PREFIX = "hotelos_col_";
const listeners = {};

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

function generateHotelRooms() {
  const list = [];

  // 1. 50 Standard Rooms: Floor 1 (101-125) & Floor 2 (201-225)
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

  // 2. 15 Superior Rooms: Floor 3 (301-315)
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

  // 3. 15 Deluxe Rooms: Floor 4 (401-415)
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

  // 4. 10 Executive / Club Rooms: Floor 5 (501-510)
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

  // 5. 10 Family Rooms: Floor 6 (601-610)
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

  // 6. 10 Junior Suite / Studio Rooms: Floor 7 (701-710)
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

  // 7. 10 Suites (One-Bedroom, Executive, Presidential): Floor 8 (801-810)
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

const DEFAULT_DATA = {
  rooms: generateHotelRooms(),
  bookings: [],
  folio_items: [],
  payments: [],
  audit_logs: [],
  staff_users: [
    { id: "u1", name: "Mark Admin", username: "mark123admin", password: "mercado0919", role: "admin" },
    { id: "u2", name: "Mark Staff", username: "mark123staff", password: "mercado0919", role: "front_desk" },
    { id: "u3", name: "Mark Guest", username: "mark123guest", phone: "0917-000-0000", email: "guest@hotel.com", password: "mercado0919", role: "guest" },
    { id: "u4", name: "Maria Santos", username: "mark123housekeeping", password: "mercado0919", role: "housekeeping" }
  ],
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
      const [roomsSnap, bookingsSnap] = await Promise.all([
        getDocs(collection(db, "rooms")),
        getDocs(collection(db, "bookings"))
      ]);

      const activeBookedRoomIds = new Set(
        bookingsSnap.docs
          .map((d) => d.data())
          .filter((b) => b.status === "reserved" || b.status === "checked_in")
          .map((b) => b.roomId)
      );

      const batch = writeBatch(db);
      let needsCommit = false;

      if (roomsSnap.size < 120) {
        // Delete any non-standard placeholder room docs (e.g. random auto-IDs from temporary seed)
        const validIds = new Set(DEFAULT_DATA.rooms.map((r) => r.id));
        roomsSnap.docs.forEach((d) => {
          if (!validIds.has(d.id)) {
            batch.delete(d.ref);
            needsCommit = true;
          }
        });

        for (const r of DEFAULT_DATA.rooms) {
          batch.set(doc(db, "rooms", r.id), r, { merge: true });
        }
        needsCommit = true;
      } else if (!localStorage.getItem("hotel_rooms_reset_v1")) {
        roomsSnap.docs.forEach((d) => {
          const data = d.data();
          if (data.status !== "available" && !activeBookedRoomIds.has(d.id)) {
            batch.update(doc(db, "rooms", d.id), { status: "available", rush: false, assignedTo: "" });
            needsCommit = true;
          }
        });
        localStorage.setItem("hotel_rooms_reset_v1", "1");
      }

      if (needsCommit) {
        await batch.commit();
      }

      const usersSnap = await getDocs(collection(db, "staff_users"));
      if (usersSnap.empty) {
        for (const u of DEFAULT_DATA.staff_users) {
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

export async function clearCollection(col) {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDocs(collection(db, col));
      if (!snap.empty) {
        for (let i = 0; i < snap.docs.length; i += 400) {
          const batch = writeBatch(db);
          snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
      }
    } catch (err) {
      console.warn(`Firestore clearCollection fallback on ${col}:`, err);
    }
  }
  writeLocal(col, [], true);
}

export async function resetAllRooms() {
  const fullRooms = generateHotelRooms();

  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDocs(collection(db, "rooms"));
      const batch = writeBatch(db);
      const validIds = new Set(fullRooms.map((r) => r.id));

      // Remove any stray room docs and restore all 120 canonical rooms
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
    } catch (err) {
      console.warn("Firestore resetAllRooms fallback:", err);
    }
  }

  writeLocal("rooms", fullRooms, true);
}
