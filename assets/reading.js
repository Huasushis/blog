(() => {
  const article = document.querySelector("article, .reading-page");
  if (!article) return;
  const notes = [];
  // Keep the published fragments usable with or without the reader script.
  const wide = matchMedia("(min-width:1200px)");
  // Only bare URL lists get a compact presentation. Keep prose, named links
  // and the desktop DOM intact, including any listeners on the original nodes.
  function compactSources(note) {
    const original = [...note.childNodes];
    const back = note.querySelector(":scope > .footnote-back");
    const sources = [];
    function isSource(node) {
      if (node === back) return true;
      if (node.nodeType === Node.TEXT_NODE) return /^[\s,;，；、]*$/.test(node.data);
      if (node.nodeName === "BR") return true;
      if (node.nodeName === "P") return [...node.childNodes].every(isSource);
      if (node.nodeName !== "A" || !/^https?:$/.test(node.protocol) || node.childElementCount) return false;
      const url = node.getAttribute("href");
      const label = node.textContent.trim();
      if (label !== url && label !== "<" + url + ">") return false;
      sources.push(node);
      return true;
    }
    if (!back || !original.every(isSource) || !sources.length) return;
    const rows = sources.map(link => {
      const row = link.cloneNode(false);
      row.classList.add("note-source");
      row.title = link.href;
      row.textContent = link.host.replace(/^www\./i, "") + " ↗";
      const path = document.createElement("small");
      path.textContent = link.pathname + link.search + link.hash;
      row.append(path);
      return row;
    });
    note.replaceChildren(back, ...rows);
    return () => note.replaceChildren(...original);
  }
  function showMobileNote(reference, note) {
    const sheet = document.createElement("dialog");
    sheet.className = "note-sheet";
    sheet.setAttribute("aria-label", reference.getAttribute("aria-label"));
    const close = document.createElement("button");
    close.className = "ui-close";
    close.setAttribute("aria-label", "关闭脚注");
    close.innerHTML = '<span class="ui-icon ui-icon-close" aria-hidden="true"></span>';
    const slot = document.createComment("note");
    const restore = compactSources(note);
    const dismiss = () => sheet.close();
    close.addEventListener("click", dismiss);
    sheet.addEventListener("click", event => {
      if (event.target === sheet && event.clientY < sheet.getBoundingClientRect().top) dismiss();
      if (event.target.closest(".footnote-back")) {
        event.preventDefault();
        dismiss();
      }
    });
    sheet.addEventListener("close", () => {
      wide.removeEventListener("change", dismiss);
      restore?.();
      slot.replaceWith(note);
      sheet.remove();
      reference.removeAttribute("aria-expanded");
      reference.focus({preventScroll:true});
      if (wide.matches) placeNotes();
    }, {once:true});
    wide.addEventListener("change", dismiss);
    reference.setAttribute("aria-expanded", "true");
    note.replaceWith(slot);
    sheet.append(close, note);
    article.append(sheet);
    sheet.showModal();
  }
  const destinations = new Set();
  let lit, timer;
  function reveal(target) {
    if (lit) lit.classList.remove("note-highlight");
    clearTimeout(timer);
    lit = target;
    target.classList.add("note-highlight");
    timer = setTimeout(() => target.classList.remove("note-highlight"), 1900);
    target.focus({preventScroll: true});
    const box = target.getBoundingClientRect();
    const margin = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    // Do not move the paragraph if its sidenote is already in view.
    // Jump across long articles without animating through every screen.
    const visible = box.top >= margin && box.bottom <= innerHeight - 12;
    const block = box.height > innerHeight - margin - 24 ? "start" : visible ? "nearest" : "center";
    target.scrollIntoView({block, inline: "nearest", behavior: "instant"});
  }

  for (const reference of article.querySelectorAll(".footnote-ref-link")) {
    const note = document.getElementById(reference.hash.slice(1));
    if (!note?.classList.contains("marginnote")) continue;
    destinations.add(reference);
    if (destinations.has(note)) continue;
    destinations.add(note);
    note.tabIndex = -1;
    if (note.parentElement !== article) article.append(note);
    notes.push({reference, note});
  }
  if (destinations.size) {
    const destination = hash => {
      const target = document.getElementById(hash.slice(1));
      return destinations.has(target) ? target : null;
    };
    article.addEventListener("click", event => {
      if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const link = event.target.closest(".footnote-ref-link, .footnote-back");
      if (!link) return;
      const target = destination(link.hash);
      if (!target) return;
      event.preventDefault();
      // A repeated note should return to the reference the reader actually used.
      if (link.matches(".footnote-ref-link")) {
        const back = target.querySelector(".footnote-back");
        if (back) back.setAttribute("href", "#" + link.id);
        if (!wide.matches) return showMobileNote(link, target);
      }
      if (location.hash !== link.hash) history.pushState(null, "", link.hash);
      reveal(target);
    });
    const followHash = () => {
      const target = destination(location.hash);
      if (!target) return;
      if (!wide.matches && target.matches(".marginnote")) {
        const ref = notes.find(item => item.note === target).reference;
        reveal(ref);
        showMobileNote(ref, target);
      } else reveal(target);
    };
    window.addEventListener("hashchange", followHash);
    window.addEventListener("load", () => {
      if (!location.hash || article.querySelector(".note-sheet[open]")) return;
      placeNotes();
      followHash();
    }, {once: true});
  }
  // Unnumbered Typst margin notes keep their inline position on small screens.
  // Their preceding anchors retain the author’s placement in the desktop margin.
  for (const note of article.querySelectorAll(".marginnote:not([id])")) {
    const reference = document.createElement("span");
    reference.className = "margin-anchor";
    note.before(reference);
    notes.push({ reference, note });
  }
  notes.sort((a,b) => a.reference.compareDocumentPosition(b.reference) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
  function placeNotes() {
    if (!notes.length || !wide.matches) return;
    let bottom = 0;
    const top = article.getBoundingClientRect().top;
    const positions = notes.map(({reference,note}) => [reference.getBoundingClientRect().top - top, note.offsetHeight]);
    for (const [i,{note}] of notes.entries()) {
      const y = Math.max(positions[i][0], i ? bottom + 12 : 0);
      note.style.setProperty("--note-top", y + "px");
      bottom = y + positions[i][1];
    }
    article.style.setProperty("--notes-height", bottom + "px");
  }
  for (const table of article.querySelectorAll("table")) {
    if (table.closest("pre,figure.highlight,.table-scroll")) continue;
    const wrapper = document.createElement("div");
    wrapper.className = "table-scroll";
    wrapper.tabIndex = 0;
    wrapper.setAttribute("role","region");
    wrapper.setAttribute("aria-label","可横向滚动的表格");
    table.before(wrapper);
    wrapper.append(table);
  }
  const headings = Array.from(article.querySelectorAll("h2,h3,h4"));
  if (headings.length > 3) {
    const tools = document.createElement("div");
    tools.className = "reading-tools";
    const toc = document.createElement("details");
    const label = document.createElement("summary");
    label.innerHTML = '<i class="icon" style="--svg:url(/assets/icons/list.svg)" aria-hidden="true"></i>目录<i class="icon" style="--svg:url(/assets/icons/chevron-down.svg)" aria-hidden="true"></i>';
    const list = document.createElement("ol");
    headings.forEach((heading, i) => {
      heading.id ||= "section-" + i;
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = "#" + heading.id;
      link.textContent = heading.textContent;
      item.append(link);
      list.append(item);
    });
    toc.append(label,list);
    tools.append(toc);
    article.prepend(tools);
    toc.addEventListener("toggle",placeNotes);
  }
  if (notes.length) new ResizeObserver(placeNotes).observe(article.querySelector("section") || article);
  window.addEventListener("resize",placeNotes);
  window.addEventListener("load",placeNotes);
  document.fonts.ready.then(placeNotes);
  article.addEventListener("load", placeNotes, true);
})();
