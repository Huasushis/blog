document.addEventListener("DOMContentLoaded", () => {
  for (const element of document.querySelectorAll("time.article-date")) {
    const date = new Date(element.dateTime);
    if (Number.isNaN(date.getTime())) continue;
    const formatted = new Intl.DateTimeFormat("zh-CN", {
      year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit",
      timeZone: element.dataset.timezone || "Asia/Shanghai",
    }).format(date);
    const label = element.classList.contains("created-date") ? "发布于 " : "最后编辑于 ";
    element.textContent = label + formatted + (element.dataset.place ? " · " + element.dataset.place : "");
  }
});
