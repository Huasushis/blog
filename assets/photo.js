// Full-window photo viewer. The native modal handles focus containment and Escape.
(() => {
  const article = document.querySelector("article, .reading-page");
  if (!article) return;
  for (const image of article.querySelectorAll("img")) {
    if (image.closest("a,button")) continue;
    image.tabIndex = 0;
    image.setAttribute("role", "button");
    image.setAttribute("aria-label", image.alt ? "放大图片，" + image.alt : "放大图片");
    image.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        image.click();
      }
    });
    image.addEventListener("click", () => {
      if (image.naturalWidth && image.naturalHeight) openPhoto(image);
    });
  }

  function openPhoto(source) {
    const view = document.createElement("dialog");
    view.className = "photo-view";
    view.setAttribute("aria-label", source.alt || "图片");
    const photo = new Image();
    photo.alt = source.alt;
    photo.src = source.currentSrc || source.src;
    photo.draggable = false;
    const close = document.createElement("button");
    close.className = "ui-close";
    close.setAttribute("aria-label", "关闭");
    close.innerHTML = '<span class="ui-icon ui-icon-close" aria-hidden="true"></span>';
    close.addEventListener("click", () => view.close());
    view.append(photo, close);
    document.body.append(view);
    view.showModal();

    // Offsets are measured from the viewport centre in CSS pixels.
    let width, height, fitWidth, fitHeight;
    let zoom = 1, x = 0, y = 0;
    const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));
    function draw() {
      x = clamp(x, Math.max(0, (fitWidth * zoom - width) / 2));
      y = clamp(y, Math.max(0, (fitHeight * zoom - height) / 2));
      photo.style.transform = "translate(-50%,-50%) translate(" + x + "px," + y + "px) scale(" + zoom + ")";
      photo.style.cursor = zoom === 1 ? "zoom-in" : pointers.size ? "grabbing" : "grab";
    }
    function fit() {
      width = view.clientWidth;
      height = view.clientHeight;
      const ratio = Math.min(width / source.naturalWidth, height / source.naturalHeight);
      const w = source.naturalWidth * ratio, h = source.naturalHeight * ratio;
      if (fitWidth) {
        x *= w / fitWidth;
        y *= h / fitHeight;
      }
      fitWidth = w;
      fitHeight = h;
      photo.style.width = w + "px";
      photo.style.height = h + "px";
      draw();
    }
    // Keep the point under the mouse or between the fingers stationary.
    function scaleTo(next, px = width / 2, py = height / 2) {
      next = Math.max(1, Math.min(8, next));
      x += (px - width / 2 - x) * (1 - next / zoom);
      y += (py - height / 2 - y) * (1 - next / zoom);
      zoom = next;
      draw();
    }
    view.addEventListener("wheel", event => {
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1;
      const speed = event.ctrlKey ? 0.01 : 0.0025;
      scaleTo(zoom * Math.exp(-event.deltaY * speed * unit), event.clientX, event.clientY);
    }, {passive: false});
    view.addEventListener("keydown", event => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      switch (event.key) {
        case "+": case "=": scaleTo(zoom * 1.4); break;
        case "-": scaleTo(zoom / 1.4); break;
        case "0": scaleTo(1); break;
        case "ArrowLeft": x += 60; break;
        case "ArrowRight": x -= 60; break;
        case "ArrowUp": y += 60; break;
        case "ArrowDown": y -= 60; break;
        default: return;
      }
      event.preventDefault();
      draw();
    });

    const pointers = new Map();
    let tap, lastTap;
    view.addEventListener("pointerdown", event => {
      if (event.button !== 0 || close.contains(event.target) || pointers.size >= 2) return;
      pointers.set(event.pointerId, event);
      tap = pointers.size === 1 ? event : null;
      if (!tap) lastTap = null;
      view.setPointerCapture(event.pointerId);
      draw();
    });
    const distance = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    view.addEventListener("pointermove", event => {
      const previous = pointers.get(event.pointerId);
      if (!previous) return;
      if (tap && distance(tap, event) > 5) tap = lastTap = null;
      pointers.set(event.pointerId, event);
      if (pointers.size === 2) {
        const other = [...pointers.values()].find(p => p.pointerId !== event.pointerId);
        // Only one contact moved. Translate to the new midpoint, then zoom about it.
        const ratio = distance(event, other) / Math.max(1, distance(previous, other));
        x += (event.clientX - previous.clientX) / 2;
        y += (event.clientY - previous.clientY) / 2;
        scaleTo(zoom * ratio, (event.clientX + other.clientX) / 2, (event.clientY + other.clientY) / 2);
      } else if (!tap) {
        x += event.clientX - previous.clientX;
        y += event.clientY - previous.clientY;
        draw();
      }
    });
    function release(event) {
      if (!pointers.delete(event.pointerId)) return;
      draw();
      const start = tap;
      tap = null;
      if (!start || event.type !== "pointerup" || distance(start, event) > 5) return;
      if (start.target === view) return view.close();
      if (event.pointerType === "mouse" ||
          (lastTap && event.timeStamp - lastTap.timeStamp < 320 && distance(event, lastTap) < 32)) {
        scaleTo(zoom > 1 ? 1 : 2.5, event.clientX, event.clientY);
        lastTap = null;
      } else lastTap = event;
    }
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) view.addEventListener(type, release);

    fit();
    const resize = new ResizeObserver(fit);
    resize.observe(view);
    view.addEventListener("close", () => {
      resize.disconnect();
      view.remove();
      source.focus({preventScroll: true});
    }, {once: true});
  }
})();
