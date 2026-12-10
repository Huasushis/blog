(() => {
  const article = document.querySelector("article, .reading-page");
  if (!article) return;
  const notes = [];
  const seenNotes = new Set();
  const dialog = document.createElement("dialog");
  dialog.className = "note-dialog";
  dialog.setAttribute("aria-label", "脚注与图片预览");
  const close = document.createElement("button");
  close.className = "ui-close";
  close.innerHTML = '关闭<span class="ui-icon ui-icon-close" aria-hidden="true"></span>';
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
  function placeNotes() {
    if (!matchMedia("(min-width:1200px)").matches) return;
    let bottom = 0;
    const top = article.getBoundingClientRect().top;
    for (const {reference,note} of notes) {
      const y = Math.max(reference.getBoundingClientRect().top - top, bottom + 12);
      note.style.setProperty("--note-top", y + "px");
      bottom = y + note.offsetHeight;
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
    label.textContent = "目录";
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
    const search = document.createElement("a");
    search.href="/Search/"; search.innerHTML='<span class="ui-icon ui-icon-search" aria-hidden="true"></span>搜索';
    tools.append(toc,search);
    article.prepend(tools);
    toc.addEventListener("toggle",placeNotes);
  }
  window.addEventListener("resize",placeNotes);
  window.addEventListener("load",placeNotes);
  document.fonts.ready.then(placeNotes);
  for (const image of article.querySelectorAll("img")) {
    image.addEventListener("load", placeNotes);
    image.addEventListener("click", () => {
      noteTitle.textContent = "图片";
      const full = image.cloneNode();
      full.style.cssText="width:100%;height:auto";
      noteContent.replaceChildren(full);
      dialog.showModal();
    });
  }
  const query = document.querySelector("#query");
  if (query) {
    query.type = "text";
    query.setAttribute("role", "searchbox");
    const wrapper = document.createElement("span");
    wrapper.className = "ui-query";
    query.before(wrapper);
    wrapper.append(query);
    const clear = document.createElement("button");
    clear.className = "ui-clear";
    clear.setAttribute("aria-label", "清除搜索");
    clear.innerHTML = '<span class="ui-icon ui-icon-close" aria-hidden="true"></span>';
    clear.addEventListener("click", () => { query.value=""; query.dispatchEvent(new Event("input")); query.focus(); });
    wrapper.append(clear);
    const status=document.querySelector("#search-status"),list=document.querySelector("#search-results");
    const scope=document.querySelector("#scope");
    let catalog=[];
    function search() {
      const terms=query.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const hits=catalog.filter(p=>(!scope.value||p.section===scope.value)&&terms.every(t=>(p.title+" "+p.description+" "+p.text).toLowerCase().includes(t)));
      list.replaceChildren();
      for(const p of hits.slice(0,100)){
        const li=document.createElement("li"),a=document.createElement("a"),small=document.createElement("p");
        a.href=p.url;a.textContent=p.title;small.textContent=p.date.slice(0,10)+" · "+p.section;
        li.append(a,small);list.append(li);
      }
      status.textContent=hits.length+" 篇";
    }
    fetch("/search.json").then(r=>{if(!r.ok)throw Error();return r.json()}).then(data=>{catalog=data;search()}).catch(()=>status.textContent="搜索索引加载失败，请刷新重试。");
    query.addEventListener("input",search);scope.addEventListener("change",search);
  }
})();
