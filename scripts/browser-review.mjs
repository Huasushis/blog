import assert from "node:assert/strict"
import { startSite, openBrowser, ready, screenshot, noPageOverflow, pause, save, isolateReadingResources } from "./browser-common.mjs"

const report = { started: new Date().toISOString(), commit: process.env.GITHUB_SHA, groups: [] }
const site = await startSite("_site")
const article = "/Blog/2026-08-24computewaves/"
async function review(label, viewport) {
  const result = { label, checks: [] }
  report.groups.push(result)
  let instance
  try {
    instance = await openBrowser(viewport)
    const { page } = instance
    const checkResources = await isolateReadingResources(page, site.origin)
    result.chromium = instance.browser.version()
    const visit = async (path) => { await page.goto(site.origin + path); await ready(page); await pause(200) }
    await visit("/")
    await page.locator(".recent a").first().waitFor()
    await screenshot(page, `blog-home-${label}`)
    await noPageOverflow(page)
    assert.equal(await page.locator(".plate").isVisible(), label === "desktop")
    assert.equal(await page.locator(".plate > a").getAttribute("href"), "/Archive/2024-provincial-selection/")
    if (label === "desktop") {
      assert.equal(await page.locator('nav[aria-label="主导航"]').evaluate((nav) => getComputedStyle(nav).fontSize), "16px")
      const image = await page.locator(".plate img").evaluate((img) => ({ w: img.clientWidth, h: img.clientHeight, nw: img.naturalWidth, nh: img.naturalHeight }))
      assert(image.nw > 0 && Math.abs(image.w / image.h - image.nw / image.nh) < 0.02)
    }
    await page.locator('[data-library="search"]').click()
    await page.getByRole("searchbox").fill("省选")
    assert(await page.locator("#hits li:not([hidden])").count() > 0)
    await screenshot(page, `blog-home-search-${label}`)
    await page.getByRole("button", { name: "清除搜索" }).click()
    assert.equal(await page.getByRole("searchbox").inputValue(), "")
    await page.locator("#close").click()
    result.checks.push("homepage layout, uncropped desktop cover, title search")
    await visit("/Search/")
    await page.locator("#query").fill("CUDA")
    await page.locator("#scope").selectOption("Blog")
    await page.locator(`#search-results a[href="${article}"]`).waitFor()
    await page.locator("#query").fill("省选")
    await page.locator("#scope").selectOption("Archive")
    await page.locator('#search-results a').filter({ hasText: "2024 省选游记" }).waitFor()
    await screenshot(page, `blog-search-${label}`)
    await page.getByRole("button", { name: "清除搜索" }).click()
    assert.equal(await page.locator("#query").inputValue(), "")
    await noPageOverflow(page)
    result.checks.push("full text search and section filters")
    await visit("/Topics/")
    assert(await page.locator(`a[href="${article}"]`).count() > 0)
    await noPageOverflow(page)
    await visit("/Archive/2024-provincial-selection/")
    const images = await page.locator("article img").evaluateAll((images) => images.map((img) => ({ src: img.getAttribute("src"), loaded: img.complete && img.naturalWidth > 0 })))
    assert(images.length > 0 && images.every((image) => image.loaded), JSON.stringify(images))
    await screenshot(page, `blog-archive-${label}`)
    await noPageOverflow(page)
    result.checks.push("categories and archived article images")
    await visit("/Archive/high-school/2024/" + encodeURIComponent("2024年1月8日模拟赛") + "/")
    const pdfFrames = await page.locator(".article-content iframe, .main-content-body iframe").evaluateAll((frames) => frames.map((frame) => ({ src: frame.getAttribute("src"), loading: frame.loading, title: frame.title })))
    assert.equal(pdfFrames.length, 2, "Both original PDF embeds must remain accessible")
    for (const frame of pdfFrames) {
      assert(frame.src.startsWith("/Archive/high-school/pdf/") && frame.loading === "lazy" && frame.title)
      const pdf = await page.request.get(site.origin + frame.src)
      assert(pdf.ok() && (await pdf.body()).subarray(0, 5).toString() === "%PDF-", frame.src)
    }
    await noPageOverflow(page)
    result.checks.push("both original archived PDF embeds retain valid local PDF attachments")
    await visit(article)
    assert.equal(await page.locator("table").count(), await page.locator(".table-scroll table").count())
    assert(await page.locator(".table-scroll").count() > 0)
    await page.locator(".table-scroll").first().scrollIntoViewIfNeeded()
    await pause(500)
    await screenshot(page, `blog-table-${label}`)
    await noPageOverflow(page)
    const notes = page.locator("article > .marginnote")
    assert(await notes.count() > 0)
    if (label === "desktop") {
      const geometry = await notes.evaluateAll((notes) => notes.map((note) => { const r = note.getBoundingClientRect(); return { y: r.y, bottom: r.bottom, width: r.width } }))
      assert(geometry.every((note, i) => note.width > 0 && (i === 0 || note.y >= geometry[i - 1].bottom)))
      await page.locator(".footnote-ref-link").first().scrollIntoViewIfNeeded()
      await pause(500)
      await screenshot(page, "blog-sidenotes-desktop")
    } else assert.equal(await notes.first().isVisible(), false)
    await page.locator(".footnote-ref-link").first().click()
    await page.locator(".note-dialog[open]").waitFor()
    assert.match(await page.locator(".note-dialog h2").textContent(), /脚注/)
    const icon = await page.locator(".note-dialog .ui-icon").evaluate((icon) => ({ mask: getComputedStyle(icon).maskImage, width: icon.getBoundingClientRect().width }))
    assert(icon.mask.includes("/assets/icons/xmark.svg") && icon.width >= 16)
    const dialog = await page.locator(".note-dialog").boundingBox()
    assert(dialog.x >= 0 && dialog.x + dialog.width <= viewport.width, JSON.stringify(dialog))
    await screenshot(page, `blog-footnote-${label}`)
    await page.locator(".note-dialog button").click()
    result.checks.push("Typst tables, sidenotes, footnote dialog")
    await visit("/BrowserCheck/")
    assert.equal(await page.locator(".marginnote").count(), 2)
    assert.notEqual(await page.locator("tbody tr").first().evaluate((row) => getComputedStyle(row).fontWeight), "600")
    const duplicateIDs = await page.evaluate(() => { const ids = [...document.querySelectorAll("[id]")].map((e) => e.id); return ids.filter((id, i) => ids.indexOf(id) !== i) })
    assert.deepEqual(duplicateIDs, [])
    await page.locator("mjx-container").first().waitFor()
    await screenshot(page, `blog-markdown-${label}`)
    await noPageOverflow(page)
    if (label === "desktop") {
      const layout = await page.evaluate(() => ({ content: document.querySelector(".reading-content").getBoundingClientRect().right,
        notes: [...document.querySelectorAll(".marginnote")].map((e) => { const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, bottom: r.bottom } }) }))
      assert(layout.notes.every((n, i) => n.left >= layout.content && (!i || n.top >= layout.notes[i - 1].bottom)))
    }
    await page.locator(".footnote-ref-link").nth(1).click()
    await page.locator(".note-dialog[open]").waitFor()
    assert.equal(await page.locator(".note-dialog [id]").count(), 0)
    await noPageOverflow(page)
    await page.locator(".note-dialog button").click()
    result.checks.push("Markdown math, repeated footnotes, unique IDs, side positioning and mobile dialog")
    result.resources = await checkResources()
    assert(result.resources.loaded.includes("/assets/vendor/mathjax/es5/tex-svg.js"))
    assert(result.resources.loaded.includes("/assets/vendor/tufte/tufte.min.css"))
    result.checks.push("same-origin styles, fonts, icons and math with external reading resources blocked")
    assert.deepEqual(instance.errors, [])
    result.passed = true
  } catch (error) {
    result.error = error.stack
    if (instance) await screenshot(instance.page, `blog-${label}-failure`).catch(() => {})
  } finally {
    result.pageErrors = instance?.errors
    await instance?.close()
    await save("blog-report.json", report)
  }
}
try {
  await review("desktop", { width: 1440, height: 1000 })
  await review("mobile", { width: 390, height: 844 })
} finally { await site.close() }
report.finished = new Date().toISOString()
await save("blog-report.json", report)
assert(report.groups.every((group) => group.passed), JSON.stringify(report.groups.map(({ label, error }) => ({ label, error }))))
