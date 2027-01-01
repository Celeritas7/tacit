// Runs before the page is drawn, so a saved theme never flashes the wrong colours.
(() => {
  const KEY = "tacit-theme";
  const dark = matchMedia("(prefers-color-scheme: dark)");
  let choice = "auto";
  try { choice = localStorage.getItem(KEY) || "auto"; } catch { /* storage blocked: follow the phone */ }
  if (!["auto", "light", "dark"].includes(choice)) choice = "auto";

  function apply() {
    const mode = choice === "auto" ? (dark.matches ? "dark" : "light") : choice;
    document.documentElement.dataset.theme = mode;
    document.querySelector('meta[name="theme-color"]').content = mode === "dark" ? "#151918" : "#f6f4f0";
  }
  dark.addEventListener("change", apply);
  apply();

  window.tacitTheme = {
    get: () => choice,
    set(next) {
      choice = next;
      try { localStorage.setItem(KEY, next); } catch { /* lasts until the page closes */ }
      apply();
    },
  };
})();
