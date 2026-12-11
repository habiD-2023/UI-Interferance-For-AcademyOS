import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";

import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";

import { getAuth } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyCsKtdLX0B7CWQzmOBCbVBkepirj5VmlJk",
  authDomain: "academyos-a96f2.firebaseapp.com",
  projectId: "academyos-a96f2",
  storageBucket: "academyos-a96f2.firebasestorage.app",
  messagingSenderId: "553222496266",
  appId: "1:553222496266:web:b1599a40a5d8451866fff3",
  measurementId: "G-NSGEC5XF74",
};

const app = initializeApp(firebaseConfig);

export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager(),
  }),
});
export const auth = getAuth(app);
console.log("AcademyOS Firebase Initialized Successfully!");
