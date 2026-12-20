import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyD-Z7AGEPSP44qp65DH-9ZfBg-Snbo8w1A",
  authDomain: "tribunal-dos-aleatorios.firebaseapp.com",
  projectId: "tribunal-dos-aleatorios",
  storageBucket: "tribunal-dos-aleatorios.firebasestorage.app",
  messagingSenderId: "174170280261",
  appId: "1:174170280261:web:73fd6d62c68a1681dbae2c"
};

const app = initializeApp(firebaseConfig);

// Exportados para que script.js possa autenticar usuários e acessar o Firestore.
export const auth = getAuth(app);
export const db = getFirestore(app);
