// Sign-in is handled by Firebase Authentication. No passwords are stored in the database.
import { getApp, initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
  getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut,
  sendPasswordResetEmail, updatePassword, reauthenticateWithCredential, EmailAuthProvider, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import "./db.js";

export const ADMIN_EMAIL = "markharbor97@gmail.com";
const auth = () => getAuth(getApp());

export const watchLogin = (callback) => onAuthStateChanged(auth(), callback);
export const signIn = (email, password) => signInWithEmailAndPassword(auth(), email, password);
export const register = (email, password) => createOrReuse(auth(), email, password);
// If the login already exists, the right password lets us finish creating its profile.
async function createOrReuse(target, email, password) {
  try {
    return (await createUserWithEmailAndPassword(target, email, password)).user;
  } catch (err) {
    if (err?.code !== "auth/email-already-in-use") throw err;
    try {
      return (await signInWithEmailAndPassword(target, email, password)).user;
    } catch {
      throw new Error("This email already has a login. Use its password, or reset it with Forgot password.");
    }
  }
}
export const logOut = () => signOut(auth());
export const sendReset = (email) => sendPasswordResetEmail(auth(), email);

export async function verifyPassword(password) {
  const user = auth().currentUser;
  if (!user) return false;
  try {
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
    return true;
  } catch {
    return false;
  }
}
export const changePassword = (next) => updatePassword(auth().currentUser, next);

// A second app instance, so creating a staff login does not sign the admin out.
let second;
export async function createStaffLogin(email, password) {
  second ||= getAuth(initializeApp(getApp().options, "staff-creator"));
  const user = await createOrReuse(second, email, password);
  await signOut(second);
  return user.uid;
}
