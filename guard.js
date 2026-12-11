// AcademyOS: protects every app page. Load it on index.html and every page in /pages:
//   <script type="module" src="guard.js"></script>        (root pages)
//   <script type="module" src="../guard.js"></script>     (pages inside /pages)
import { auth, db } from "./firebase.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";

const inPages = /\/pages\//i.test(location.pathname);
const base = inPages ? "../" : "";
const page = location.pathname.split("/").pop() || "index.html";
const TEACHER_PAGES = ["teacher-dashboard.html", "students.html", "attendance.html", "academics.html", "settings.html"];
const teacherHome = inPages ? "teacher-dashboard.html" : "pages/teacher-dashboard.html";

document.documentElement.style.visibility = "hidden"; // nothing is shown until the user is checked
const reveal = () => { document.documentElement.style.visibility = ""; };
const toLogin = () => window.location.replace(base + "login.html");
const clearSession = () => { try { localStorage.removeItem("academyos_current"); localStorage.removeItem("academyos_role"); } catch (e) { /* ignore */ } };
const cachedSession = () => { try { return JSON.parse(localStorage.getItem("academyos_current")); } catch (e) { return null; } };

// Pages import this to wait until the user (and their role) has been verified: const user = await session;
let resolveSession;
export const session = new Promise((resolve) => { resolveSession = resolve; });

onAuthStateChanged(auth, async (user) => {
  if (!user) { clearSession(); toLogin(); return; }

  let profile = null;
  let lookupFailed = false;
  try {
    const snap = await getDoc(doc(db, "users", user.uid));
    profile = snap.exists() ? snap.data() : null;
  } catch (e) {
    lookupFailed = true; // for example no internet
  }
  if (lookupFailed) {
    const cached = cachedSession();
    if (cached && cached.uid === user.uid) profile = cached;
  }

  if (!profile || (profile.role !== "admin" && profile.role !== "teacher")) {
    try { await signOut(auth); } catch (e) { /* ignore */ }
    clearSession();
    toLogin();
    return;
  }

  const verified = { uid: user.uid, name: profile.name || user.displayName || user.email, email: user.email, role: profile.role };
  try {
    localStorage.setItem("academyos_current", JSON.stringify(verified));
    localStorage.setItem("academyos_role", profile.role);
  } catch (e) { /* ignore */ }
  resolveSession(verified);

  if (profile.role === "teacher") {
    if (!TEACHER_PAGES.includes(page)) { window.location.replace(teacherHome); return; }
    document.querySelectorAll(".sidebar .nav-link, .brand").forEach((link) => {
      const file = (link.getAttribute("href") || "").split("/").pop();
      if (file === "index.html") link.setAttribute("href", teacherHome);
      else if (link.classList.contains("nav-link") && file && !TEACHER_PAGES.includes(file)) link.remove();
    });
  }
  reveal();
});

// Logout: really sign out of Firebase, then go to the login page.
document.addEventListener("click", async (e) => {
  const button = e.target.closest("[data-logout]");
  if (!button) return;
  e.preventDefault();
  e.stopPropagation();
  try { await signOut(auth); } catch (err) { /* ignore */ }
  clearSession();
  window.location.href = base + "login.html";
}, true);
