// firebase-config.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDbv1SY9gnhIOoLB7hcfWRpBoe3MVCkaLY",
  authDomain: "yussef-store.firebaseapp.com",
  databaseURL: "https://yussef-store-default-rtdb.firebaseio.com",
  projectId: "yussef-store",
  storageBucket: "yussef-store.firebasestorage.app",
  messagingSenderId: "386746937494",
  appId: "1:386746937494:web:e36b5c078f4825dca992b7",
  measurementId: "G-4XZ6PYY5CS"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
