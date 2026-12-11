// AcademyOS: small helpers around Firestore, shared by every page that stores data.
import { db, auth } from "./firebase.js";
import {
  collection, doc, getDoc, setDoc, updateDoc, deleteDoc, onSnapshot, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";

// Live list of a collection. onData gets an array like [{ id, ...fields }] and runs again on every change.
export function watch(name, onData, onError) {
  return onSnapshot(
    collection(db, name),
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    (err) => { if (onError) onError(err); else console.error(name, err); }
  );
}

export async function exists(name, id) {
  return (await getDoc(doc(db, name, id))).exists();
}

export function create(name, id, data) {
  return setDoc(doc(db, name, id), { ...data, createdAt: serverTimestamp(), createdBy: (auth.currentUser && auth.currentUser.uid) || null });
}

export function update(name, id, data) {
  return updateDoc(doc(db, name, id), { ...data, updatedAt: serverTimestamp() });
}

export function remove(name, id) {
  return deleteDoc(doc(db, name, id));
}

// With offline storage on, a write is saved on this device straight away but the server's reply can take a while.
// This waits up to 4 seconds: "saved" means the server confirmed, "queued" means it will sync when the connection is back.
// Real errors (for example permission-denied) still throw.
export function settle(promise, ms = 4000) {
  return Promise.race([
    promise.then(() => "saved"),
    new Promise((resolve) => setTimeout(() => resolve("queued"), ms)),
  ]);
}
