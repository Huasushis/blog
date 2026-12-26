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

  const filters = [...document.querySelectorAll("button[data-year]")];
  function filter() {
    if (location.pathname === "/Archive/" && /^#\d{4}(-\d{2})?$/.test(location.hash)) {
      const period = location.hash.slice(1);
      const packs = [...document.querySelectorAll(".pack[data-months]")].filter(a =>
        a.dataset.months.split(" ").some(month => month.startsWith(period)));
      if (packs.length === 1) location.replace(packs[0].pathname + location.hash);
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
  function highlight(node, raw, pattern) {
    if (!pattern) { node.textContent = raw; return; }
    let pos = 0;
    for (const match of raw.matchAll(pattern)) {
      node.append(raw.slice(pos, match.index));
      const tag = document.createElement("mark");
      tag.textContent = match[0];
      node.append(tag);
      pos = match.index + match[0].length;
    }
    node.append(raw.slice(pos));
  }
  function excerpts(body, terms) {
    if (!terms.length || !body) return [];
    const lower = body.toLowerCase();
    const intervals = [];
    const hits = terms.map(t => [lower.indexOf(t), t.length]).filter(([i])=>i>=0).sort((a,b)=>a[0]-b[0]);
    for (const [i, length] of hits) {
      const last = intervals[intervals.length-1];
      if (last && i < last[1]+22) last[1] = Math.max(last[1],i+length+28);
      else if (intervals.length<2) intervals.push([Math.max(0,i-32),i+length+(hits.length>1?35:72)]);
      else break;
    }
    return intervals.map(([a,b])=>{
      if (a && /[\uDC00-\uDFFF]/.test(body[a])) a--;
      if (/[\uDC00-\uDFFF]/.test(body[b])) b++;
      return (a ? "…" : "") + body.slice(a,b).trim() + (b<body.length ? "…" : "");
    });
  }
  function search() {
    if (!catalog) return;
    const url = new URL(location.href);
    for (const [key, value] of [["scope",scope.value],["q",query.value]]) {
      if (value) url.searchParams.set(key,value);
      else url.searchParams.delete(key);
    }
    history.replaceState(null, "", url);
    const terms = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const escaped = [...new Set(terms)].sort((a,b)=>b.length-a.length).map(t=>t.replace(/[.*+?^\x24{}()|[\]\\]/g,"\\$&"));
    const pattern = escaped.length ? new RegExp(escaped.join("|"), "giu") : null;
    const withinScope = p => {
      if (!scope.value) return true;
      if (scope.value.startsWith("series-")) return p.series?.some(s => "series-" + s.slug === scope.value);
      return p.pack ? scope.value === "Archive" || scope.value === "pack-" + p.pack : p.section === scope.value;
    };
    const matched = catalog.filter(p => withinScope(p) && terms.every(t => p.index.includes(t)));
    if (scope.value.startsWith("series-")) {
      const chapter = p => p.series.find(s => "series-" + s.slug === scope.value).chapter;
      if (matched.length && chapter(matched[0])) matched.sort((a,b) => chapter(a) - chapter(b));
      else matched.sort((a,b) => Date.parse(b.date) - Date.parse(a.date));
    }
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
      highlight(text, p.title, pattern);
      small.textContent = p.date.slice(0,10) + " · " + (p.packTitle || p.category);
      text.append(small);
      const passages = excerpts(p.text, terms);
      if (!passages.length && terms.length) passages.push(...excerpts(p.description, terms));
      for (const part of passages) {
        const passage = document.createElement("span");
        passage.className = "passage";
        highlight(passage, part, pattern);
        text.append(passage);
      }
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
  fetch("/search.json", {cache:"no-cache"}).then(r => { if (!r.ok) throw Error(); return r.json(); }).then(data => {
    catalog = data.map(p => ({...p, text:(p.text||"").replace(/\s+/g," "), index:[p.title,p.description,p.text,p.category,p.packTitle,...(p.series||[]).map(s=>s.title),...(p.tags||[])].join(" ").toLowerCase()}));
    search();
  }).catch(() => status.textContent = "搜索索引加载失败，请刷新重试。");
})();
