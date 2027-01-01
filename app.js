import { SUPABASE_URL, SUPABASE_KEY } from "./config.js";

const app = document.querySelector("#app");

const LOGO = `<svg class="logo" viewBox="0 0 64 64" aria-hidden="true">
  <circle cx="32" cy="32" r="25" fill="none" stroke="currentColor" stroke-width="3"/>
  <circle cx="32" cy="32" r="5" fill="currentColor"/></svg>`;

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// A storage key of its own keeps tacit's sign-in separate from the other apps
// on the same GitHub Pages address: signing out here leaves them signed in.
const client = window.supabase?.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { flowType: "pkce", storageKey: "tacit-auth" },
});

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

function showHome(user) {
  app.innerHTML = `<header>${LOGO}<span class="name">tacit</span></header>
  <main>
    <h1>You're signed in</h1>
    <p>This is the start of tacit. Logging what happened comes in the next update.</p>
    <section aria-labelledby="settings">
      <h2 id="settings">Settings</h2>
      ${themePicker()}
      <p class="note">Signed in as ${escapeHtml(user.email ?? "your account")}</p>
      <button id="sign-out" type="button">Sign out</button>
    </section>
  </main>`;
  document.querySelector("#sign-out").addEventListener("click", signOut);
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
  await client.auth.signOut({ scope: "local" });
  showSignIn();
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
  if (data.session) showHome(data.session.user);
  else if (error || returned.has("code") || returned.has("error")) showSignIn("Sign-in didn't finish. Please try again.");
  else showSignIn();

  // Covers a session that ends or is signed out in another tab.
  client.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") showSignIn();
  });
}

start().catch(() => showSignIn("Something went wrong while opening tacit. Reload the page."));
