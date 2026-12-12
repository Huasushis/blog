(() => {
  const find = selector => document.querySelector(selector);
  const icon = name => {
    const el = document.createElement("i");
    el.className = "icon";
    el.style.setProperty("--svg", "url(/assets/icons/" + name + ".svg)");
    el.setAttribute("aria-hidden", "true");
    return el;
  };
  const nameButton = (button, name, symbol) => {
    button.title = name;
    button.setAttribute("aria-label", name);
    button.replaceChildren(icon(symbol));
  };
  document.addEventListener("keydown", e => {
    if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey &&
        !e.target.closest("input,textarea,select,[contenteditable]") && !find("dialog[open]")) {
      e.preventDefault();
      if (find("#query")) find("#query").focus();
      else location.assign("/Search/");
    }
  });
  const theme = find("#theme"), root = document.documentElement;
  const label = () => root.dataset.theme === "dark" ?
    nameButton(theme, "切换日间模式", "sun") : nameButton(theme, "切换夜间模式", "moon");
  label();
  theme.addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    try { localStorage.setItem("palette", root.dataset.theme); } catch {}
    label();
  });
  const up = find("#up");
  const observer = new IntersectionObserver(([entry]) => up.hidden = entry.isIntersecting);
  observer.observe(find(".sky"));

  for (const shelf of document.querySelectorAll(".shelf")) {
    const buttons = [...shelf.parentElement.querySelectorAll("[data-turn]")];
    let frame = 0;
    function sync() {
      frame = 0;
      buttons[0].parentElement.hidden = shelf.scrollWidth <= shelf.clientWidth + 2;
      buttons[0].disabled = shelf.scrollLeft < 2;
      buttons[1].disabled = shelf.scrollLeft + shelf.clientWidth >= shelf.scrollWidth - 2;
    }
    buttons.forEach(button => button.addEventListener("click", () => {
      if (shelf.children.length < 2) return;
      const step = shelf.children[1].getBoundingClientRect().left - shelf.children[0].getBoundingClientRect().left;
      const columns = Math.max(1, Math.round((shelf.clientWidth + parseFloat(getComputedStyle(shelf).gap)) / step));
      shelf.scrollBy({ left: Number(button.dataset.turn) * step * columns,
        behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "instant" : "smooth" });
    }));
    shelf.addEventListener("scroll", () => { frame ||= requestAnimationFrame(sync); }, {passive:true});
    new ResizeObserver(sync).observe(shelf);
    sync();
  }
  const filters = [...document.querySelectorAll("button[data-year]")];
  function filter() {
    if (location.pathname === "/Archive/" && /^#\d{4}(-\d{2})?$/.test(location.hash)) {
      location.replace("/Archive/high-school/" + location.hash);
      return;
    }
    if (!filters.length) return;
    const month = find("#month"), hash = location.hash.slice(1);
    month.value = [...month.options].some(o => o.value === hash) ? hash : "";
    const selected = filters.find(b => b.dataset.year === (month.value ? hash.slice(0,4) : hash)) ?? filters[0];
    filters.forEach(b => b.setAttribute("aria-pressed", String(b === selected)));
    document.querySelectorAll(".grid .album").forEach(a => {
      a.hidden = month.value ? a.dataset.month !== month.value :
        Boolean(selected.dataset.year && selected.dataset.year !== a.dataset.year);
    });
  }
  filters.forEach(b => b.addEventListener("click", () => { location.hash = b.dataset.year; filter(); }));
  find("#month")?.addEventListener("change", e => {
    location.hash = e.target.value || filters.find(b => b.getAttribute("aria-pressed") === "true")?.dataset.year || "";
    filter();
  });
  window.addEventListener("hashchange", filter);
  filter();
  const query = find("#query");
  if (!query) return;
  const scope = find("#scope"), status = find("#search-status"), hits = find("#search-results");
  const params = new URLSearchParams(location.search);
  query.value = params.get("q") || "";
  scope.value = params.get("scope") || "";
  if (scope.selectedIndex === -1) scope.selectedIndex = 0;
  let catalog;
  function search() {
    if (!catalog) return;
    const url = new URL(location.href);
    for (const [key, value] of [["scope",scope.value],["q",query.value]]) {
      if (value) url.searchParams.set(key,value);
      else url.searchParams.delete(key);
    }
    history.replaceState(null, "", url);
    const terms = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matched = catalog.filter(p => (!scope.value ||
      (p.pack ? scope.value === "Archive" || scope.value === "pack-" + p.pack : p.section === scope.value)) &&
      terms.every(t => p.index.includes(t)));
    const fragment = document.createDocumentFragment();
    for (const p of matched) {
      const a = document.createElement("a"), text = document.createElement("span"), small = document.createElement("small");
      a.href = p.url;
      if (p.cover) {
        const img = new Image();
        img.alt = "";
        img.loading = "lazy";
        img.src = p.cover;
        a.append(img);
      } else a.append(icon(p.section === "Muse" ? "feather-pointed" : "book-open"));
      text.textContent = p.title;
      small.textContent = p.date.slice(0,10) + " · " + (p.packTitle || p.category);
      text.append(small);
      a.append(text, icon("arrow-right"));
      fragment.append(a);
    }
    hits.replaceChildren(fragment);
    status.textContent = matched.length + " 篇";
  }
  find("#clear").addEventListener("click", () => { query.value = ""; query.focus(); search(); });
  query.addEventListener("input", search);
  scope.addEventListener("change", search);
  status.textContent = "搜索索引加载中…";
  fetch("/search.json").then(r => { if (!r.ok) throw Error(); return r.json(); }).then(data => {
    catalog = data.map(p => ({...p, index:[p.title,p.description,p.text,p.category,p.packTitle,...(p.tags||[])].join(" ").toLowerCase()}));
    search();
  }).catch(() => status.textContent = "搜索索引加载失败，请刷新重试。");
})();
