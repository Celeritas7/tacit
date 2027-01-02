import { SUPABASE_URL, SUPABASE_KEY } from "./config.js";
import { entries, titleFor, PAGE } from "./entries.js";
import { MANAGER_TIP } from "./tips.js";

const app = document.querySelector("#app");
const notice = document.querySelector("#notice");

const LOGO = `<svg class="logo" viewBox="0 0 64 64" aria-hidden="true">
  <circle cx="32" cy="32" r="25" fill="none" stroke="currentColor" stroke-width="3"/>
  <circle cx="32" cy="32" r="5" fill="currentColor"/></svg>`;

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// A storage key of its own keeps tacit's sign-in separate from the other apps
// on the same GitHub Pages address: signing out here leaves them signed in.
const client = window.supabase?.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { flowType: "pkce", storageKey: "tacit-auth" },
});
const log = client && entries(client);

let user = null;
let shown = "";      // address of the screen on display
let visit = 0;       // goes up with every screen, so a slow reply can't draw over a newer one
let unsaved = false; // the form has changes that aren't saved

const themePicker = () => `<fieldset class="theme"><legend>Appearance</legend>${
  [["auto", "Auto"], ["light", "Light"], ["dark", "Dark"]].map(([id, name]) =>
    `<label><input type="radio" name="theme" value="${id}"${window.tacitTheme.get() === id ? " checked" : ""}><span>${name}</span></label>`).join("")
}</fieldset>`;

function showSignIn(message = "") {
  app.innerHTML = `<main class="gate">
    ${LOGO}
    <h1>tacit</h1>
    <p class="tagline">Knows. Never says.</p>
    ${message ? `<p class="error" role="alert">${escapeHtml(message)}</p>` : ""}
    <button class="primary" id="sign-in" type="button">Continue with Google</button>
    <p class="note">Your entries are private to your account.</p>
  </main>`;
  document.querySelector("#sign-in").addEventListener("click", signIn);
}

const header = (link) => `<header>${LOGO}<span class="name">tacit</span>${link}</header>`;
const backLink = (href, name) => `<a class="link" href="${href}">${name}</a>`;
const when = (iso) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

function draw(html) {
  app.innerHTML = html;
  scrollTo(0, 0);
  app.querySelector("h1")?.focus();
}

function say(text) {
  notice.textContent = text;
  clearTimeout(say.timer);
  say.timer = setTimeout(() => { notice.textContent = ""; }, 4000);
}

function explain(error) {
  // Postgres or its API doesn't know a column yet.
  if (["42703", "PGRST204"].includes(error?.code)) return "The database update for this version hasn't been run yet (sql/01-log-fields.sql).";
  return "Check your connection and try again.";
}

/* ---------- Your log ---------- */
const card = (e) => {
  const gist = [e.what_i_said, e.how_it_went, e.what_happened].find(Boolean);
  return `<li><a class="card" href="#/entry/${e.id}">
    <span class="when">${escapeHtml(when(e.occurred_at))}</span>
    <strong>${escapeHtml(e.title)}</strong>
    ${gist && gist !== e.title ? `<span class="gist">${escapeHtml(gist)}</span>` : ""}
  </a></li>`;
};

async function showHome(mine) {
  draw(`${header(`<a class="link" href="#/settings">Settings</a>`)}
  <main class="with-bar">
    <a class="card tip-link" href="#/tip"><span class="when">${MANAGER_TIP.name}</span><strong>${MANAGER_TIP.title}</strong></a>
    <h1 tabindex="-1">Your log</h1>
    <div id="list"><p class="note">Loading…</p></div>
  </main>
  <nav class="bar"><a class="primary" href="#/log">Log what happened</a></nav>`);
  const list = app.querySelector("#list");

  async function more(from) {
    let rows;
    try { rows = await log.page(from); } catch (error) {
      if (mine !== visit) return;
      const retry = `<div class="retry"><p class="error" role="alert">Couldn't load your entries. ${explain(error)}</p><button type="button">Try again</button></div>`;
      if (from) list.insertAdjacentHTML("beforeend", retry); else list.innerHTML = retry;
      list.querySelector(".retry button").onclick = () => { list.querySelector(".retry").remove(); more(from); };
      return;
    }
    if (mine !== visit) return;
    if (!from) list.innerHTML = rows.length ? `<ul class="entries"></ul>` : `<p>Nothing logged yet. Write down the next conversation while it's fresh. A few words are enough.</p>`;
    list.querySelector("ul")?.insertAdjacentHTML("beforeend", rows.map(card).join(""));
    if (rows.length === PAGE) {
      list.insertAdjacentHTML("beforeend", `<button type="button" class="older">Show older</button>`);
      list.querySelector(".older").onclick = (e) => { e.currentTarget.remove(); more(from + PAGE); };
    }
  }
  await more(0);
}

/* ---------- One entry ---------- */
const FAILURE = { yes: "Yes", partly: "Partly", no: "No" };
const FIELDS = [
  ["who", "Who"], ["place", "Where"], ["what_happened", "What happened"],
  ["what_i_said", "What I said"], ["how_it_went", "How it went"], ["how_i_felt", "How I felt"],
];

async function load(mine, id) {
  draw(`${header(backLink("#/", "Your log"))}<main><p class="note">Loading…</p></main>`);
  const fail = (text) => { app.querySelector("main").innerHTML = `<h1 tabindex="-1">Can't show this entry</h1><p class="error" role="alert">${text}</p>`; };
  try {
    const entry = await log.get(id);
    if (mine !== visit) return null;
    if (!entry) fail("It may have been deleted.");
    return entry;
  } catch (error) {
    if (mine === visit) fail(explain(error));
    return null;
  }
}

async function showEntry(mine, id) {
  const e = await load(mine, id);
  if (!e) return;
  const rows = FIELDS.map(([key, name]) => [name, e[key]]);
  rows.push(["How strong", e.intensity && `${e.intensity} of 5`], ["Did I call it my failure?", FAILURE[e.called_failure]], ["Next time I would", e.next_time]);
  draw(`${header(backLink("#/", "Your log"))}
  <main>
    <h1 tabindex="-1">${escapeHtml(e.title)}</h1>
    <p class="note">${escapeHtml(when(e.occurred_at))}</p>
    <dl>${rows.filter(([, value]) => value).map(([name, value]) => `<div><dt>${name}</dt><dd>${escapeHtml(value)}</dd></div>`).join("")}</dl>
    <a class="button" href="#/entry/${e.id}/edit">Edit</a>
    <button id="delete" class="danger" type="button">Delete</button>
  </main>`);
  app.querySelector("#delete").onclick = async (event) => {
    if (!confirm("Delete this entry? This can't be undone.")) return;
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await log.remove(e.id);
      say("Entry deleted");
      if (mine === visit) location.hash = "#/";
    } catch (error) {
      button.disabled = false;
      say(`Not deleted. ${explain(error)}`);
    }
  };
}

/* ---------- The form ---------- */
const localTime = (date) => new Date(date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

const choices = (name, legend, options, current) => `<fieldset class="choices"><legend>${legend}</legend>${
  options.map(([value, label]) => `<label><input type="radio" name="${name}" value="${value}"${String(current ?? "") === value ? " checked" : ""}><span>${label}</span></label>`).join("")
}</fieldset>`;

async function showForm(mine, id) {
  const old = id ? await load(mine, id) : null;
  if (id && !old) return;
  const e = old ?? {};
  const newId = crypto.randomUUID();
  const back = id ? `#/entry/${id}` : "#/";
  const line = (name, label, hint = "") => `<label class="field"><span>${label}</span>${hint ? `<small>${hint}</small>` : ""}<input name="${name}" value="${escapeHtml(e[name] ?? "")}" autocomplete="off"></label>`;
  const area = (name, label, rows = 3) => `<label class="field"><span>${label}</span><textarea name="${name}" rows="${rows}">\n${escapeHtml(e[name] ?? "")}</textarea></label>`;

  draw(`${header(backLink(back, "Cancel"))}
  <main>
    <h1 tabindex="-1">${id ? "Edit entry" : "Log what happened"}</h1>
    <p class="note">Fill in what you can. Only one answer is needed.</p>
    <form>
      ${line("who", "Who", "Initials are enough")}
      ${line("place", "Where")}
      <label class="field"><span>When</span><input type="datetime-local" name="occurred_at" required value="${localTime(id ? new Date(e.occurred_at) : new Date())}"></label>
      ${area("what_i_said", "What I said")}
      ${area("how_it_went", "How it went")}
      ${area("how_i_felt", "How I felt", 2)}
      ${choices("intensity", "How strong was the feeling?", ["1", "2", "3", "4", "5"].map((n) => [n, n]), e.intensity)}
      <p class="scale" aria-hidden="true"><span>Mild</span><span>Very strong</span></p>
      ${choices("called_failure", "Did I call this my failure?", Object.entries(FAILURE), e.called_failure)}
      ${area("next_time", "Next time I would…", 2)}
      <p class="error" role="alert" id="problem"></p>
      <button class="primary" type="submit">Save</button>
    </form>
  </main>`);

  const form = app.querySelector("form");
  const problem = app.querySelector("#problem");
  // Tapping a chosen answer again clears it.
  form.addEventListener("pointerdown", (event) => {
    const input = event.target.closest?.(".choices label")?.querySelector("input");
    if (input) input.dataset.was = input.checked ? "1" : "";
  });
  form.addEventListener("click", (event) => {
    if (event.target.matches?.(".choices input") && event.target.dataset.was) {
      event.target.checked = false;
      event.target.dataset.was = "";
      unsaved = true;
    }
  });
  form.addEventListener("input", () => { unsaved = true; problem.textContent = ""; });

  form.onsubmit = async (event) => {
    event.preventDefault();
    const values = new FormData(form);
    const text = (name) => String(values.get(name) ?? "").trim() || null;
    const row = Object.fromEntries(["who", "place", "what_i_said", "how_it_went", "how_i_felt", "next_time"].map((name) => [name, text(name)]));
    if (!Object.values(row).some(Boolean) && !e.what_happened) {
      problem.textContent = "Write something in at least one box first.";
      return;
    }
    // Keep a title written in the old Psychology app; refresh one tacit made.
    row.title = old && old.title !== titleFor(old) ? old.title : titleFor(row);
    row.intensity = Number(text("intensity")) || null;
    row.called_failure = text("called_failure");
    row.occurred_at = new Date(values.get("occurred_at")).toISOString();

    const button = form.querySelector("[type=submit]");
    problem.textContent = "";
    button.disabled = true;
    button.textContent = "Saving…";
    try {
      await (id ? log.change(id, row) : log.add(newId, row));
      say("Saved");
      if (mine !== visit) return;
      unsaved = false;
      location.hash = back;
    } catch (error) {
      if (mine !== visit) return say("That entry wasn't saved.");
      button.disabled = false;
      button.textContent = "Save";
      problem.textContent = `Not saved. Your words are still here. ${explain(error)}`;
    }
  };
}

/* ---------- Tip card ---------- */
function showTip() {
  const tip = MANAGER_TIP;
  draw(`${header(backLink("#/", "Your log"))}
  <main class="with-bar">
    <p class="note">${tip.name}</p>
    <h1 tabindex="-1">${tip.title}</h1>
    <ol class="steps">${tip.steps.map(([name, text]) => `<li><strong>${name}</strong> ${text}</li>`).join("")}</ol>
    <h2>Short replies</h2>
    <dl>${tip.replies.map(([moment, words]) => `<div><dt>${moment}</dt><dd>“${words}”</dd></div>`).join("")}</dl>
  </main>
  <nav class="bar"><a class="primary" href="#/log">Log how it went</a></nav>`);
}

/* ---------- Settings ---------- */
function showSettings() {
  draw(`${header(backLink("#/", "Your log"))}
  <main>
    <h1 tabindex="-1">Settings</h1>
    ${themePicker()}
    <p class="note">Signed in as ${escapeHtml(user.email ?? "your account")}</p>
    <button id="sign-out" type="button">Sign out</button>
  </main>`);
  app.querySelector("#sign-out").onclick = signOut;
}

/* ---------- Moving between screens ---------- */
function route() {
  if (!user) return;
  const here = location.hash || "#/";
  if (unsaved && here !== shown) {
    if (!confirm("Leave without saving?")) return history.pushState(null, "", shown);
  }
  unsaved = false;
  shown = here;
  const mine = ++visit;
  const [, screen, id, action] = here.split("/");
  if (screen === "log") return showForm(mine);
  if (screen === "tip") return showTip();
  if (screen === "settings") return showSettings();
  if (screen === "entry" && id) return action === "edit" ? showForm(mine, id) : showEntry(mine, id);
  return showHome(mine);
}
addEventListener("hashchange", route);
addEventListener("beforeunload", (event) => { if (unsaved) event.preventDefault(); });

/* ---------- Signing in and out ---------- */
function signedOut() {
  user = null;
  unsaved = false;
  visit++;
  history.replaceState(null, "", location.pathname);
  showSignIn();
}

async function signIn(event) {
  const button = event.currentTarget;
  button.disabled = true;
  const { error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: location.origin + location.pathname },
  });
  if (error) showSignIn("Sign-in didn't start. Check your connection and try again.");
}

async function signOut() {
  // "local" ends this session only, not your other apps or devices.
  const { error } = await client.auth.signOut({ scope: "local" });
  // Offline, the library keeps the session. Remove it so this phone really is signed out.
  if (error) localStorage.removeItem("tacit-auth");
  signedOut();
}

app.addEventListener("change", (e) => {
  if (e.target.name === "theme") window.tacitTheme.set(e.target.value);
});

// Coming back with the browser's Back button can restore a page whose button is disabled.
addEventListener("pageshow", (e) => {
  const button = document.querySelector("#sign-in");
  if (e.persisted && button) button.disabled = false;
});

async function start() {
  if (!client) return showSignIn("tacit didn't load fully. Reload the page.");
  const returned = new URLSearchParams(location.search);
  const { data, error } = await client.auth.getSession();
  // Clear the one-time sign-in code (or error) from the address bar and history.
  if (returned.has("code") || returned.has("error")) {
    history.replaceState(null, "", location.pathname);
  }
  if (data.session) { user = data.session.user; route(); }
  else if (error || returned.has("code") || returned.has("error")) showSignIn("Sign-in didn't finish. Please try again.");
  else showSignIn();

  // Covers a session that ends, or changes in another tab.
  client.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT" && user) signedOut();
    else if (session && session.user.id !== user?.id) { unsaved = false; location.reload(); }
  });
}

start().catch(() => showSignIn("Something went wrong while opening tacit. Reload the page."));
