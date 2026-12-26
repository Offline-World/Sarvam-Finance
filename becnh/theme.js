(function () {
  try {
    const saved = localStorage.getItem("sarvam-benchmark-theme");
    if (saved === "light" || saved === "dark") {
      document.documentElement.dataset.theme = saved;
      return;
    }
  } catch {
    // The browser's color preference still works when storage is unavailable.
  }
  document.documentElement.dataset.theme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
})();
