(() => {
  const article = document.querySelector("article, .reading-page");
  if (!article) return;
  const notes = [];
  const seenNotes = new Set();
  const dialog = document.createElement("dialog");
  dialog.className = "note-dialog";
  dialog.setAttribute("aria-label", "脚注与图片预览");
  const close = document.createElement("button");
  close.setAttribute("aria-label", "关闭");
  close.className = "ui-close";
  close.innerHTML = '<span class="ui-icon ui-icon-close" aria-hidden="true"></span>';
  const dialogHead = document.createElement("div");
  dialogHead.className = "dialog-head";
  const noteTitle = document.createElement("h2");
  noteTitle.textContent = "脚注";
  dialogHead.append(noteTitle, close);
  const noteContent = document.createElement("div");
  noteContent.className = "note-content";
  dialog.append(dialogHead, noteContent);
  document.body.append(dialog);
  close.addEventListener("click", () => dialog.close());
  for (const reference of article.querySelectorAll(".footnote-ref-link")) {
    const note = document.getElementById(reference.hash.slice(1));
    if (!note?.classList.contains("marginnote")) continue;
    if (!seenNotes.has(note)) {
      article.append(note);
      notes.push({reference, note});
      seenNotes.add(note);
    }
    reference.addEventListener("click", event => {
      event.preventDefault();
      noteTitle.textContent = "脚注 " + reference.textContent.replace(/[\[\]]/g, "").split(":")[0];
      noteContent.replaceChildren(...Array.from(note.childNodes).map(n => n.cloneNode(true)));
      for (const element of noteContent.querySelectorAll("[id]")) element.removeAttribute("id");
      dialog.showModal();
    });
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
    if (!matchMedia("(min-width:1200px)").matches) return;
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
  for (const image of article.querySelectorAll("img")) {
    image.addEventListener("load", placeNotes);
    if (image.closest("a")) continue;
    image.tabIndex = 0;
    image.setAttribute("role","button");
    image.setAttribute("aria-label", image.alt || "放大图片");
    image.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        image.click();
      }
    });
    image.addEventListener("click", () => {
      noteTitle.textContent = "图片";
      const full = image.cloneNode();
      full.removeAttribute("id");
      full.removeAttribute("role");
      full.removeAttribute("tabindex");
      full.style.cssText="width:100%;height:auto";
      noteContent.replaceChildren(full);
      dialog.showModal();
    });
  }
})();
