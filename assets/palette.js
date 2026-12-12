// Resolve the saved palette before painting the sky, including on deep links.
try {
  if (localStorage.getItem("palette") === "dark") document.documentElement.dataset.theme = "dark";
} catch { /* Storage can be disabled. */ }

// Only preview builds offer alternatives. A direct link keeps its layout while browsing.
if (document.querySelector('meta[name="view-preview"]')) {
  try {
    const view = new URLSearchParams(location.search).get("view");
    if (/^[abcd]$/.test(view)) sessionStorage.setItem("view-v3", view);
    const variant = sessionStorage.getItem("view-v3") || "a";
    document.documentElement.dataset.view = variant;
    if (["c","d"].includes(variant)) document.documentElement.classList.add("horizontal");
    if (["b","d"].includes(variant)) document.documentElement.classList.add("rows");
  } catch {}
}
