// Resolve the saved palette before painting the sky, including on deep links.
try {
  if (localStorage.getItem("palette") === "dark") document.documentElement.dataset.theme = "dark";
} catch { /* Storage can be disabled. */ }
