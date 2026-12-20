import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCRb5y5zs1zNQYbvsJ9al9cagfIzxWfDdE",
  authDomain: "tribunal-dos-aleatorios.firebaseapp.com",
  projectId: "tribunal-dos-aleatorios",
  storageBucket: "tribunal-dos-aleatorios.firebasestorage.app",
  messagingSenderId: "174170280261",
  appId: "1:174170280261:web:492c26d42c584035dbae2c"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
