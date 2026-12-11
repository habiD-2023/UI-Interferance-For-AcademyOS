// AcademyOS: shared interface helpers for pages that use Firebase.
// Importing this file also switches on the theme toggle, the avatar menu and the academy name in the header.

import { session } from "./guard.js";
export const whenUser = session; // resolves with { uid, name, email, role } once the login is verified

export const $ = (s, r) => (r || document).querySelector(s);
export const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function toast(text, type) {
  const box = el("div", "", text);
  box.setAttribute("role", "status");
  box.style.cssText = "position:fixed;right:20px;bottom:20px;z-index:80;max-width:340px;padding:12px 16px;border-radius:8px;color:#fff;font-size:14px;font-weight:700;box-shadow:0 4px 14px rgba(0,0,0,.15);background:" + (type === "error" ? "#c0392b" : "#248453");
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 4200);
}

export function currentUser() {
  try { return JSON.parse(localStorage.getItem("academyos_current")); } catch (e) { return null; }
}
export const isAdmin = () => (currentUser() || {}).role === "admin";

export function friendlyError(err) {
  const code = err && err.code;
  if (code === "permission-denied") return "You don't have permission to do this. Ask an administrator.";
  if (code === "unavailable") return "No connection to the database. Try again in a moment.";
  return "Something went wrong. Please try again.";
}

/* ---------- Dialog (popup) ---------- */
export function openDialog(titleText, build, opener) {
  const returnTo = opener || document.activeElement;
  const backdrop = el("div", "modal-backdrop");
  const box = el("div", "modal modal-wide");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-labelledby", "dialog-title");
  const title = el("h2", "", titleText);
  title.id = "dialog-title";
  box.appendChild(title);
  backdrop.appendChild(box);
  document.body.appendChild(backdrop);
  document.body.style.overflow = "hidden";

  function close() {
    document.removeEventListener("keydown", onKey);
    document.body.style.overflow = "";
    backdrop.remove();
    if (returnTo && returnTo.focus) returnTo.focus();
  }
  function onKey(e) {
    if (e.key === "Escape") { close(); return; }
    if (e.key !== "Tab") return;
    const items = $$("input:not(:disabled), select:not(:disabled), button:not(:disabled)", box);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  document.addEventListener("keydown", onKey);
  backdrop.addEventListener("mousedown", (e) => { if (e.target === backdrop) close(); });
  const focusEl = build(box, close);
  if (focusEl) focusEl.focus();
  return { close };
}

/* ---------- Form dialog ----------
   cfg: { title, fields:[{id,label,type,options,placeholder,value,required,readOnly,attrs}],
          extra:[{label,className,onClick(close)}], validate(values) -> {field,message}|null (may be async),
          save(values) -> promise, onChange(name,inputs,hint) }                                          */
export function openForm(cfg, opener) {
  return openDialog(cfg.title, (box, close) => {
    const form = el("form");
    form.noValidate = true;
    const error = el("p", "form-error");
    error.setAttribute("role", "alert");
    const grid = el("div", "form-grid");
    const hint = el("p", "modal-hint");
    const inputs = {};

    cfg.fields.forEach((f) => {
      const wrap = el("div", "form-field");
      const label = el("label", "", f.label);
      const id = "form-" + f.id;
      label.htmlFor = id;
      let input;
      if (f.type === "select") {
        input = el("select");
        if (f.placeholder) { const ph = el("option", "", f.placeholder); ph.value = ""; input.appendChild(ph); }
        const options = f.value && f.options.indexOf(f.value) === -1 ? [f.value].concat(f.options) : f.options;
        options.forEach((o) => { const op = el("option", "", o); op.value = o; input.appendChild(op); });
      } else {
        input = el("input");
        input.type = f.type || "text";
        if (f.placeholder) input.placeholder = f.placeholder;
      }
      Object.keys(f.attrs || {}).forEach((a) => input.setAttribute(a, f.attrs[a]));
      input.id = id;
      input.name = f.id;
      if (f.value !== undefined && f.value !== null) input.value = f.value;
      if (f.readOnly) input.disabled = true;
      inputs[f.id] = input;
      wrap.appendChild(label);
      wrap.appendChild(input);
      grid.appendChild(wrap);
    });

    const actions = el("div", "form-actions");
    (cfg.extra || []).forEach((b, i) => {
      const btn = el("button", b.className || "cancel-button", b.label);
      btn.type = "button";
      if (i === 0) btn.style.marginRight = "auto";
      btn.addEventListener("click", () => b.onClick(close));
      actions.appendChild(btn);
    });
    const cancel = el("button", "cancel-button", "Cancel");
    cancel.type = "button";
    const save = el("button", "add-button", cfg.submitLabel || "Save");
    save.type = "submit";
    actions.appendChild(cancel);
    actions.appendChild(save);
    [error, grid, hint, actions].forEach((n) => form.appendChild(n));
    box.appendChild(form);

    const fail = (message, field) => { error.textContent = message; error.classList.add("show"); if (field && inputs[field]) inputs[field].focus(); };
    cancel.addEventListener("click", close);
    const onField = (e) => { error.classList.remove("show"); if (cfg.onChange && e.target.name) cfg.onChange(e.target.name, inputs, hint); };
    form.addEventListener("input", onField);
    form.addEventListener("change", onField);

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const v = {};
      for (const f of cfg.fields) {
        v[f.id] = inputs[f.id].value.trim();
        if (f.required && !f.readOnly && !v[f.id]) {
          return fail((f.type === "select" ? "Please select " : "Please enter ") + f.label.replace(/\s*\(.*\)/, "").toLowerCase() + ".", f.id);
        }
      }
      save.disabled = true;
      save.textContent = "Saving...";
      try {
        const problem = cfg.validate ? await cfg.validate(v) : null;
        if (problem) { fail(problem.message, problem.field); }
        else { await cfg.save(v); close(); return; }
      } catch (err) {
        console.error(err);
        fail(friendlyError(err));
      }
      save.disabled = false;
      save.textContent = cfg.submitLabel || "Save";
    });

    return $$("input:not(:disabled), select:not(:disabled)", form)[0] || cancel;
  }, opener);
}

/* ---------- Shared header behaviour ---------- */
function initTheme() {
  const root = document.documentElement;
  let saved = "light";
  try { saved = localStorage.getItem("academyos_theme") || "light"; } catch (e) { /* ignore */ }
  root.dataset.theme = saved;
  const label = () => $$(".theme-toggle").forEach((b) => b.setAttribute("aria-label", root.dataset.theme === "dark" ? "Switch to light theme" : "Switch to dark theme"));
  label();
  $$(".theme-toggle").forEach((btn) => btn.addEventListener("click", () => {
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try { localStorage.setItem("academyos_theme", next); } catch (e) { /* ignore */ }
    label();
    if ($("canvas")) location.reload();
  }));
}

function fillUser(user, menu) {
  if (!user || !user.name) return;
  const nameEl = $("[data-user-name]", menu), roleEl = $("[data-user-role]", menu), initialsEl = $("[data-user-initials]", menu);
  if (nameEl) nameEl.textContent = user.name;
  if (roleEl) roleEl.textContent = user.role === "teacher" ? "Teacher" : "Administrator";
  if (initialsEl) {
    const parts = user.name.trim().split(/\s+/);
    initialsEl.textContent = (parts[0].charAt(0) + (parts.length > 1 ? parts[parts.length - 1].charAt(0) : "")).toUpperCase();
  }
}

function initUserMenu() {
  const menu = $(".user-menu");
  if (!menu) return;
  const button = $(".avatar-button", menu), dropdown = $(".user-dropdown", menu);
  if (!button || !dropdown) return;
  fillUser(currentUser(), menu);
  session.then((user) => fillUser(user, menu));
  const setOpen = (open) => { dropdown.hidden = !open; button.setAttribute("aria-expanded", open ? "true" : "false"); };
  button.addEventListener("click", (e) => { e.stopPropagation(); setOpen(dropdown.hidden); });
  document.addEventListener("click", (e) => { if (!menu.contains(e.target)) setOpen(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !dropdown.hidden) { setOpen(false); button.focus(); } });
}

function initBranding() {
  let name = "";
  try { name = (((JSON.parse(localStorage.getItem("academyos_settings")) || {}).academy) || {}).name || ""; } catch (e) { /* ignore */ }
  if (name) $$("[data-academy-name], .brand-text").forEach((n) => { n.textContent = name; });
}

initTheme();
initUserMenu();
initBranding();
