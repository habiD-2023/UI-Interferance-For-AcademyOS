// AcademyOS: Students page, saved in Firebase Firestore (collection "students").
// Replaces the old localStorage code for this page.
import { watch, exists, create, update, remove, settle } from "./data.js";
import { $, $$, el, toast, openDialog, openForm, whenUser } from "./ui.js";

const GRADES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => "Grade " + n);
const SECTIONS = ["A", "B", "C", "D"];
const STATUSES = ["Active", "Inactive"];
const phonePattern = /^03\d{2}-?\d{7}$/;
let canEdit = false; // set once the login is verified: only admins can change students (the database rules say the same)

const searchBox = $("#stu-search");
const classFilter = $("#stu-class");
const statusFilter = $("#stu-status");
const tbody = $(".students-table tbody");
const countText = $(".students-heading p");
const addButton = $$(".add-button").find((b) => /add student/i.test(b.textContent));

let students = [];
let state = "loading"; // loading | ready | denied | error

/* ---------- Helpers ---------- */
const toId = (roll) => roll.trim().toUpperCase().replace(/[\/\s]+/g, "-");
const byName = (a, b) => String(a.name).localeCompare(String(b.name));
const classText = (s) => (s.section ? s.className + " \u00b7 " + s.section : s.className || "");

function nextRoll() {
  let max = 0;
  students.forEach((s) => { const m = /^STU-(\d+)$/i.exec(s.id); if (m) max = Math.max(max, parseInt(m[1], 10)); });
  return "STU-" + String(max + 1).padStart(3, "0");
}
function savedMessage(result, done) {
  toast(result === "queued" ? "Saved on this device. It will sync when you are back online." : done);
}

/* ---------- Table ---------- */
function messageRow(text) {
  const tr = el("tr");
  const td = el("td", "", text);
  td.colSpan = 5;
  td.style.textAlign = "center";
  td.style.padding = "28px 12px";
  tr.appendChild(td);
  return tr;
}

function render() {
  const term = searchBox.value.trim().toLowerCase();
  const cls = classFilter.value;
  const status = statusFilter.value;
  const shown = students
    .filter((s) => (!term || String(s.name).toLowerCase().includes(term) || String(s.id).toLowerCase().includes(term))
      && (!cls || /^all/i.test(cls) || s.className === cls)
      && (!status || status === "All" || s.status === status))
    .sort(byName);

  tbody.textContent = "";
  if (state === "loading") tbody.appendChild(messageRow("Loading students..."));
  else if (state === "denied") tbody.appendChild(messageRow("You don't have permission to see students. Ask an administrator to approve your account."));
  else if (state === "error") tbody.appendChild(messageRow("Could not load students. Check your connection and refresh the page."));
  else if (!students.length) tbody.appendChild(messageRow(canEdit ? "No students yet. Click \"+ Add student\" to add the first one." : "No students have been added yet."));
  else if (!shown.length) tbody.appendChild(messageRow("No students match your search or filters."));
  else shown.forEach((s) => tbody.appendChild(studentRow(s)));

  if (countText && state === "ready") {
    const total = students.length === 1 ? "1 student" : students.length + " students";
    countText.textContent = shown.length === students.length ? total : "Showing " + shown.length + " of " + total;
  }
}

function studentRow(s) {
  const tr = el("tr");
  tr.appendChild(el("td", "", s.name));
  tr.appendChild(el("td", "", s.id));
  tr.appendChild(el("td", "", classText(s)));
  const statusCell = el("td");
  statusCell.appendChild(el("span", "student-status" + (s.status === "Inactive" ? " inactive" : ""), s.status || "Active"));
  tr.appendChild(statusCell);
  const actions = el("td");
  const view = el("a", "row-action", "View");
  view.href = "#";
  view.dataset.action = "view";
  view.dataset.id = s.id;
  view.setAttribute("aria-label", "View " + s.name);
  actions.appendChild(view);
  if (canEdit) {
    actions.appendChild(document.createTextNode(" \u00a0 "));
    const edit = el("a", "row-action", "Edit");
    edit.href = "#";
    edit.dataset.action = "edit";
    edit.dataset.id = s.id;
    edit.setAttribute("aria-label", "Edit " + s.name);
    actions.appendChild(edit);
  }
  tr.appendChild(actions);
  return tr;
}

/* ---------- View ---------- */
function openView(s, opener) {
  openDialog("Student details", (box, close) => {
    const list = el("dl", "detail-list");
    [["Full name", s.name], ["Roll number", s.id], ["Class", s.className], ["Section", s.section],
      ["Guardian name", s.guardian], ["Contact number", s.phone], ["Status", s.status || "Active"]].forEach(([label, value]) => {
      list.appendChild(el("dt", "", label));
      list.appendChild(el("dd", value ? "" : "muted", value || "Not provided"));
    });
    const actions = el("div", "form-actions");
    const closeBtn = el("button", "cancel-button", "Close");
    closeBtn.type = "button";
    closeBtn.addEventListener("click", close);
    actions.appendChild(closeBtn);
    if (canEdit) {
      const editBtn = el("button", "add-button", "Edit student");
      editBtn.type = "button";
      editBtn.addEventListener("click", () => { close(); openEdit(s, opener); });
      actions.appendChild(editBtn);
    }
    box.appendChild(list);
    box.appendChild(actions);
    return closeBtn;
  }, opener);
}

/* ---------- Add ---------- */
function openAdd(opener) {
  openForm({
    title: "Add student",
    fields: [
      { id: "name", label: "Full name", placeholder: "e.g. Ayesha Khan", required: true },
      { id: "roll", label: "Roll number", placeholder: "e.g. STU-001", value: nextRoll(), required: true },
      { id: "className", label: "Class", type: "select", options: GRADES, placeholder: "Select a class", required: true },
      { id: "section", label: "Section", type: "select", options: SECTIONS, placeholder: "Select a section", required: true },
      { id: "guardian", label: "Guardian name", placeholder: "e.g. Ahmed Khan", required: true },
      { id: "phone", label: "Contact number", type: "tel", placeholder: "03XX-XXXXXXX", required: true },
    ],
    async validate(v) {
      if (v.name.length < 3) return { field: "name", message: "Please enter the student's full name." };
      if (!phonePattern.test(v.phone)) return { field: "phone", message: "Enter a valid contact number, for example 0300-1234567." };
      if (await exists("students", toId(v.roll))) return { field: "roll", message: "This roll number is already used." };
      return null;
    },
    async save(v) {
      const result = await settle(create("students", toId(v.roll), {
        name: v.name, rollNumber: v.roll.trim(), className: v.className, section: v.section,
        guardian: v.guardian, phone: v.phone, status: "Active",
      }));
      savedMessage(result, "Student added.");
    },
  }, opener);
}

/* ---------- Edit ---------- */
function openEdit(s, opener) {
  openForm({
    title: "Edit student",
    submitLabel: "Save changes",
    fields: [
      { id: "name", label: "Full name", value: s.name, required: true },
      { id: "roll", label: "Roll number", value: s.id, readOnly: true },
      { id: "className", label: "Class", type: "select", options: GRADES, value: s.className, required: true },
      { id: "section", label: "Section", type: "select", options: SECTIONS, value: s.section, required: true },
      { id: "guardian", label: "Guardian name", value: s.guardian || "" },
      { id: "phone", label: "Contact number", type: "tel", placeholder: "03XX-XXXXXXX", value: s.phone || "" },
      { id: "status", label: "Status", type: "select", options: STATUSES, value: s.status || "Active", required: true },
    ],
    extra: [{
      label: "Delete student",
      className: "danger-button",
      onClick: async (close) => {
        if (!window.confirm("Delete " + s.name + "? This cannot be undone.")) return;
        try {
          const result = await settle(remove("students", s.id));
          close();
          savedMessage(result, "Student deleted.");
        } catch (err) { toast("Could not delete the student.", "error"); }
      },
    }],
    validate(v) {
      if (v.name.length < 3) return { field: "name", message: "Please enter the student's full name." };
      if (v.phone && !phonePattern.test(v.phone)) return { field: "phone", message: "Enter a valid contact number, for example 0300-1234567." };
      return null;
    },
    async save(v) {
      const result = await settle(update("students", s.id, {
        name: v.name, className: v.className, section: v.section, guardian: v.guardian, phone: v.phone, status: v.status,
      }));
      savedMessage(result, "Student updated.");
    },
  }, opener);
}

/* ---------- Start ---------- */
async function main() {
  const user = await whenUser; // waits until the login and role are verified
  canEdit = user.role === "admin";

  // Class filter: the list of classes comes from the code, not from the HTML
  if (classFilter) {
    classFilter.textContent = "";
    ["All classes"].concat(GRADES).forEach((g) => { const o = el("option", "", g); o.value = g; classFilter.appendChild(o); });
  }
  if (!canEdit && addButton) addButton.style.display = "none";
  if (addButton) addButton.addEventListener("click", (e) => { e.preventDefault(); openAdd(addButton); });

  tbody.addEventListener("click", (e) => {
    const link = e.target.closest("a[data-action]");
    if (!link) return;
    e.preventDefault();
    const s = students.find((x) => x.id === link.dataset.id);
    if (!s) return;
    if (link.dataset.action === "view") openView(s, link); else if (canEdit) openEdit(s, link);
  });

  [searchBox, classFilter, statusFilter].forEach((f) => f && f.addEventListener(f === searchBox ? "input" : "change", render));
  render();

  watch("students",
    (list) => { students = list.map((s) => ({ ...s, status: s.status || "Active" })); state = "ready"; render(); },
    (err) => { state = err && err.code === "permission-denied" ? "denied" : "error"; render(); });
}

if (tbody && searchBox) main();
