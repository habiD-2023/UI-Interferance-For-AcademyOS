// AcademyOS: real login and signup with Firebase Authentication + Firestore.
// Used by login.html and signup.html:  <script type="module" src="auth.js"></script>
import { auth, db } from "./firebase.js";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";
import { doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";

const phonePattern = /^03\d{2}-?\d{7}$/;
const $ = (id) => document.getElementById(id);

const MESSAGES = {
  "auth/invalid-credential": "Incorrect email or password.",
  "auth/wrong-password": "Incorrect email or password.",
  "auth/user-not-found": "Incorrect email or password.",
  "auth/invalid-email": "Enter a valid email address.",
  "auth/email-already-in-use": "An account with this email already exists. Please log in.",
  "auth/weak-password": "Password must be at least 8 characters.",
  "auth/too-many-requests": "Too many attempts. Please wait a few minutes and try again.",
  "auth/network-request-failed": "No internet connection. Check your network and try again.",
  "permission-denied": "The database refused this request. Check the Firestore security rules.",
};
const friendly = (err) => MESSAGES[err && err.code] || MESSAGES[String(err && err.code).replace("firestore/", "")] || "Something went wrong. Please try again.";

function showError(form, message, field) {
  const box = form.querySelector(".form-error");
  if (box) { box.textContent = message; box.classList.add("show"); }
  if (field) field.focus();
}
function clearError(form) {
  const box = form.querySelector(".form-error");
  if (box) box.classList.remove("show");
}
function setBusy(form, busy) {
  const button = form.querySelector('button[type="submit"]');
  if (!button) return;
  if (busy) { button.dataset.label = button.textContent; button.textContent = "Please wait..."; }
  else if (button.dataset.label) button.textContent = button.dataset.label;
  button.disabled = busy;
}
function saveSession(user, profile) {
  try {
    localStorage.setItem("academyos_current", JSON.stringify({ uid: user.uid, name: profile.name || user.displayName || user.email, email: user.email, role: profile.role }));
    localStorage.setItem("academyos_role", profile.role);
  } catch (e) { /* ignore */ }
}
async function loadProfile(uid) {
  const snap = await getDoc(doc(db, "users", uid));
  return snap.exists() ? snap.data() : null;
}
const homeFor = (role) => (role === "teacher" ? "pages/teacher-dashboard.html" : "index.html");

/* ---------- Login ---------- */
const loginForm = $("login-form");
if (loginForm) {
  loginForm.addEventListener("input", () => clearError(loginForm));
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = $("email").value.trim();
    const password = $("password").value;
    setBusy(loginForm, true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      const profile = await loadProfile(cred.user.uid);
      if (!profile) {
        await signOut(auth);
        showError(loginForm, "This account has no profile yet. Please ask an administrator.");
      } else if (profile.role !== "admin" && profile.role !== "teacher") {
        await signOut(auth);
        showError(loginForm, "Your account is waiting for approval by an administrator.");
      } else {
        saveSession(cred.user, profile);
        window.location.href = homeFor(profile.role);
        return;
      }
    } catch (err) {
      showError(loginForm, friendly(err), $("email"));
    }
    setBusy(loginForm, false);
  });

  // Already signed in? Go straight to the app.
  onAuthStateChanged(auth, async (user) => {
    if (!user || loginForm.dataset.busy) return;
    try {
      const profile = await loadProfile(user.uid);
      if (profile && (profile.role === "admin" || profile.role === "teacher")) {
        saveSession(user, profile);
        window.location.replace(homeFor(profile.role));
      }
    } catch (e) { /* stay on the login page */ }
  });
}

/* ---------- Sign up ---------- */
const signupForm = $("signup-form");
if (signupForm) {
  signupForm.addEventListener("input", () => clearError(signupForm));
  signupForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("signup-name").value.trim();
    const email = $("signup-email").value.trim();
    const phone = $("signup-phone").value.trim();
    const password = $("signup-password").value;

    if (name.length < 3) return showError(signupForm, "Please enter your full name.", $("signup-name"));
    if (phone && !phonePattern.test(phone)) return showError(signupForm, "Enter a valid phone number, for example 0300-1234567.", $("signup-phone"));
    if (password.length < 8) return showError(signupForm, "Password must be at least 8 characters.", $("signup-password"));
    if (password !== $("signup-confirm").value) return showError(signupForm, "The two passwords do not match.", $("signup-confirm"));

    setBusy(signupForm, true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: name });
      // Every new account starts as "pending". Only an administrator can approve it.
      await setDoc(doc(db, "users", cred.user.uid), { name, email, phone, role: "pending", createdAt: serverTimestamp() });
      await signOut(auth);
      try { localStorage.setItem("academyos_flash", "Account created. An administrator must approve it before you can log in."); } catch (err) { /* ignore */ }
      window.location.href = "login.html";
      return;
    } catch (err) {
      showError(signupForm, friendly(err));
    }
    setBusy(signupForm, false);
  });
}
