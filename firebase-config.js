import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyAZSCrA70TdZMYF3eJ_RGZc3EVJHeiGiTI",
  authDomain: "share-box-9538c.firebaseapp.com",
  projectId: "share-box-9538c",
  storageBucket: "share-box-9538c.firebasestorage.app",
  messagingSenderId: "479964387171",
  appId: "1:479964387171:web:1eb9238ba48321ff1b2556",
  databaseURL: "https://share-box-9538c-default-rtdb.asia-southeast1.firebasedatabase.app"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getDatabase(app);