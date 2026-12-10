import { readFile } from "node:fs/promises"
import { startSite, openBrowser, ready, screenshot, pause, save } from "./browser-common.mjs"

// Presentation proposals only. No article text, deployed CSS or site output is modified.
const css = await readFile(new URL("./visual-proposals.css", import.meta.url), "utf8")
const site = await startSite("_site")
const report = []
try {
  for (const proposal of ["A", "B"]) {
    for (const [device, viewport] of [["desktop", { width:1440,height:1000 }], ["mobile", { width:390,height:844 }]]) {
      const instance = await openBrowser(viewport)
      const { page } = instance
      try {
        async function stylePage() {
          await page.addStyleTag({ content:css })
          await page.evaluate((proposal) => {
            document.body.dataset.proposal = proposal
            document.querySelectorAll(".site-header, .reading-nav").forEach((header) => header.remove())
            const header = document.createElement("header")
            header.className = "proposal-header"
            header.innerHTML = '<a class="proposal-brand" href="/"><img src="/assets/home-mark.png" alt="">新子文鉴</a><nav><a href="/Blog/">文章</a><a href="/Muse/">Muse</a><a href="/Archive/">高中归档</a><a href="/About/">About</a><a href="/Search/">搜索</a></nav>'
            document.body.prepend(header)
            const query = document.querySelector("#query")
            if (query) {
              query.type = "text"
              query.setAttribute("role", "searchbox")
              const wrapper = document.createElement("span")
              wrapper.className = "proposal-query"
              query.before(wrapper)
              wrapper.append(query)
              const clear = document.createElement("button")
              clear.className = "proposal-clear"
              clear.setAttribute("aria-label", "清除搜索")
              clear.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 4 12 12M16 4 4 16"/></svg>'
              clear.addEventListener("click", () => { query.value = ""; query.dispatchEvent(new Event("input")); query.focus() })
              wrapper.append(clear)
            }
            const dialog = document.querySelector(".note-dialog")
            if (dialog) {
              const button = dialog.querySelector("button")
              const contents = dialog.querySelector("div")
              contents.classList.add("proposal-note-content")
              const heading = document.createElement("div")
              heading.className = "proposal-note-head"
              heading.innerHTML = '<strong>脚注 1</strong>'
              button.className = "proposal-close"
              button.setAttribute("aria-label", "关闭脚注")
              button.innerHTML = '<span>关闭</span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 4 12 12M16 4 4 16"/></svg>'
              heading.append(button)
              dialog.prepend(heading)
            }
            window.dispatchEvent(new Event("resize"))
          }, proposal)
          await ready(page)
          await page.evaluate(() => window.dispatchEvent(new Event("resize")))
          await pause(400)
        }
        await page.goto(site.origin + "/Blog/2026-08-24computewaves/")
        await stylePage()
        await screenshot(page, `proposal-${proposal}-article-${device}`)
        await page.locator(".table-scroll").first().scrollIntoViewIfNeeded()
        await pause(400)
        await screenshot(page, `proposal-${proposal}-table-${device}`)
        await page.locator(".footnote-ref-link").first().click()
        await screenshot(page, `proposal-${proposal}-note-${device}`)
        await page.getByRole("button", { name:"关闭脚注" }).click()
        await page.goto(site.origin + "/Search/")
        await stylePage()
        await page.locator("#query").fill("省选")
        await page.locator("#scope").selectOption("Archive")
        await page.locator("#search-results a").first().waitFor()
        await screenshot(page, `proposal-${proposal}-search-${device}`)
        report.push({ proposal,device,errors:instance.errors })
      } finally { await instance.close() }
    }
  }
} finally {
  await site.close()
  await save("visual-proposals.json", report)
}
