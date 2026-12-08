import { initializeApp } from "[https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js](https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js)";
import { getFirestore } from "[https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js](https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js)";

const firebaseConfig = {
  apiKey: "AIzaSyDYhCsiWTutqQvn6hRpkCVsy3kGqcduqeM",
  authDomain: "hotel-19ba8.firebaseapp.com",
  projectId: "hotel-19ba8",
  storageBucket: "hotel-19ba8.firebasestorage.app",
  messagingSenderId: "742225407019",
  appId: "1:742225407019:web:758df0b99840e5b35c4e6e",
  measurementId: "G-VZXDF8GLSS"
};

export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey);

const app = initializeApp(firebaseConfig);
const firestore = getFirestore(app);

export { app, firestore };
