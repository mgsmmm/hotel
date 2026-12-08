import { firestore, isFirebaseConfigured } from "../config/firebase.js";
import {
  collection,
  doc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

const LOCAL_PREFIX = "hotelos_";

const SEED_DATA = {
  rooms: [
    { id: "r101", roomNumber: "101", type: "Standard", rate: 2500, status: "available", rush: false, assignedTo: "" },
    { id: "r102", roomNumber: "102", type: "Standard", rate: 2500, status: "occupied", rush: false, assignedTo: "" },
    { id: "r103", roomNumber: "103", type: "Deluxe", rate: 3800, status: "dirty", rush: true, assignedTo: "Maria Santos" },
    { id: "r201", roomNumber: "201", type: "Deluxe", rate: 3800, status: "available", rush: false, assignedTo: "" },
    { id: "r202", roomNumber: "202", type: "Suite", rate: 6200, status: "occupied", rush: false, assignedTo: "" },
    { id: "r203", roomNumber: "203", type: "Suite", rate: 6200, status: "maintenance", rush: false, assignedTo: "Maria Santos" }
  ],
  bookings: [
    {
      id: "b1",
      roomId: "r102",
      roomNumber: "102",
      guestName: "Carlos Mendoza",
      guestPhone: "0917-555-0102",
      checkIn: "2026-12-07",
      checkOut: "2026-12-10",
      nights: 3,
      status: "checked_in"
    },
    {
      id: "b2",
      roomId: "r202",
      roomNumber: "202",
      guestName: "Elena Reyes",
      guestPhone: "0918-555-0202",
      checkIn: "2026-12-08",
      checkOut: "2026-12-09",
      nights: 1,
      status: "checked_in"
    }
  ],
  folio_items: [
    {
      id: "f1",
      bookingId: "b1",
      roomNumber: "102",
      description: "Room Charge (3 Nights @ ₱2,500)",
      amount: 7500,
      category: "room_charge",
      addedBy: "Front Desk",
      voided: false,
      createdAt: new Date().toISOString()
    },
    {
      id: "f2",
      bookingId: "b1",
      roomNumber: "102",
      description: "Minibar: 2x Bottled Water & Snacks",
      amount: 320,
      category: "food_minibar",
      addedBy: "Housekeeping (Maria)",
      voided: false,
      createdAt: new Date().toISOString()
    },
    {
      id: "f3",
      bookingId: "b2",
      roomNumber: "202",
      description: "Suite Rate (1 Night @ ₱6,200)",
      amount: 6200,
      category: "room_charge",
      addedBy: "Front Desk",
      voided: false,
      createdAt: new Date().toISOString()
    }
  ],
  payments: [],
  staff_users: [
    { id: "u1", name: "Mark Admin", username: "mark123admin", password: "mercado0919", role: "admin" },
    { id: "u2", name: "Mark Staff", username: "mark123staff", password: "mercado0919", role: "front_desk" },
    { id: "u3", name: "Mark Guest", username: "mark123guest", password: "mercado0919", role: "guest" },
    { id: "u4", name: "Maria Santos", username: "mark123housekeeping", password: "mercado0919", role: "housekeeping" }
  ],
  settings: [
    { id: "general", taxRate: 12, currency: "₱", hotelName: "HotelOS Grand" }
  ]
};

const localListeners = {};
function notifyLocal(colName) {
  const data = getLocalCollection(colName);
  (localListeners[colName] || []).forEach((cb) => cb(data));
}

function getLocalCollection(colName) {
  const raw = localStorage.getItem(LOCAL_PREFIX + colName);
  if (!raw) {
    const initial = SEED_DATA[colName] || [];
    localStorage.setItem(LOCAL_PREFIX + colName, JSON.stringify(initial));
    return initial;
  }
  return JSON.parse(raw);
}

function setLocalCollection(colName, items) {
  localStorage.setItem(LOCAL_PREFIX + colName, JSON.stringify(items));
  notifyLocal(colName);
}

export async function ensureSeedData() {
  if (!isFirebaseConfigured) {
    Object.keys(SEED_DATA).forEach((col) => getLocalCollection(col));
    return;
  }
  const roomsSnap = await getDocs(collection(firestore, "rooms"));
  if (roomsSnap.empty) {
    for (const [colName, items] of Object.entries(SEED_DATA)) {
      for (const item of items) {
        const { id, ...data } = item;
        await setDoc(doc(firestore, colName, id), data);
      }
    }
  }
}

export function subscribeCollection(colName, callback) {
  if (!isFirebaseConfigured) {
    if (!localListeners[colName]) localListeners[colName] = [];
    localListeners[colName].push(callback);
    callback(getLocalCollection(colName));
    return () => {
      localListeners[colName] = localListeners[colName].filter((fn) => fn !== callback);
    };
  }
  return onSnapshot(collection(firestore, colName), (snapshot) => {
    const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    callback(list);
  });
}

export async function createRecord(colName, data) {
  if (!isFirebaseConfigured) {
    const items = getLocalCollection(colName);
    const newItem = {
      id: "id_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      ...data
    };
    items.push(newItem);
    setLocalCollection(colName, items);
    return newItem;
  }
  const docRef = await addDoc(collection(firestore, colName), data);
  return { id: docRef.id, ...data };
}

export async function updateRecord(colName, id, updates) {
  if (!isFirebaseConfigured) {
    const items = getLocalCollection(colName).map((item) =>
      item.id === id ? { ...item, ...updates } : item
    );
    setLocalCollection(colName, items);
    return;
  }
  await updateDoc(doc(firestore, colName, id), updates);
}

export async function deleteRecord(colName, id) {
  if (!isFirebaseConfigured) {
    const items = getLocalCollection(colName).filter((item) => item.id !== id);
    setLocalCollection(colName, items);
    return;
  }
  await deleteDoc(doc(firestore, colName, id));
}
