const libraryDialog = document.querySelector("dialog");
const searchField = libraryDialog.querySelector("input");
const entries = Array.from(libraryDialog.querySelectorAll("li"));
let archiveOnly = false;

function filterEntries() {
    const term = searchField.value.trim().toLowerCase();
    let visible = 0;
    for (const entry of entries) {
        const inSection = !archiveOnly || entry.hasAttribute("data-archive");
        entry.hidden = !inSection || !entry.querySelector("a").textContent.toLowerCase().includes(term);
        if (!entry.hidden) visible += 1;
    }
    libraryDialog.querySelector("#empty").hidden = visible > 0;
}

for (const button of document.querySelectorAll("[data-library]")) {
    button.addEventListener("click", () => {
        archiveOnly = button.dataset.library === "archive";
        libraryDialog.querySelector("h2").textContent = archiveOnly ? "高中归档" : "搜索";
        searchField.value = "";
        filterEntries();
        libraryDialog.showModal();
        searchField.focus();
    });
}
searchField.addEventListener("input", filterEntries);
libraryDialog.querySelector(".ui-clear").addEventListener("click", () => {
    searchField.value = "";
    filterEntries();
    searchField.focus();
});
libraryDialog.querySelector("#close").addEventListener("click", () => libraryDialog.close());
