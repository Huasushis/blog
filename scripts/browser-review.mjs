import { reviewPhoto, reviewNote } from "./browser-reader.mjs"
import { atlasReview } from "./browser-atlas.mjs"
import assert from "node:assert/strict"
import { output, startSite, openBrowser, ready, screenshot, noPageOverflow, pause, save, isolateReadingResources } from "./browser-common.mjs"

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
    let nav
    const checkShell = async () => {
      await ready(page)
      await pause(210)
      await noPageOverflow(page)
      assert.equal(await page.locator("header.top").count(), 1)
      const signature = await page.evaluate(() => ({
        links: [...document.querySelectorAll("#menu a")].map(a => [a.pathname,a.textContent]),
        font:getComputedStyle(document.body).fontFamily,
        background:getComputedStyle(document.documentElement).backgroundColor,
        headerBackground:getComputedStyle(document.querySelector("header.top")).backgroundColor,
        height:document.querySelector(".top").offsetHeight,
        size:getComputedStyle(document.querySelector("#menu")).fontSize,
      }))
      nav ??= signature
      assert.deepEqual(signature, nav)
      assert.equal(signature.background,signature.headerBackground)
      await page.locator('#menu a[href="/About/"] img').evaluate(img=>img.decode())
      assert.equal(await page.locator('#menu a[href="/About/"] img').getAttribute("src"),"/imgs/author-avatar.jpg")
      if (label === "desktop") assert(parseFloat(nav.size) >= 17)
      assert.equal(await page.locator("#menu a .marker").count(), nav.links.length)
    }
    const visit = async path => { await page.goto(site.origin + path); await checkShell() }
    await visit("/")
    await page.locator(".post.Blog").first().waitFor()
    const checkMark = async () => {
      const art = page.locator(".mast-art")
      assert.equal(await art.locator("img").count(), 1)
      assert.equal(await art.locator("img").getAttribute("src"), "/assets/home-mark.png")
      assert.equal(await art.evaluate(el => getComputedStyle(el).backgroundImage), "none")
      assert.equal(await page.evaluate(() => performance.getEntriesByType("resource").some(r => /sunset-4086848|river-4245261/.test(r.name))), false)
      assert(await art.locator("img").evaluate(img => img.naturalWidth > 0))
    }
    await checkMark()
    assert.equal(await page.locator('#menu a[href="/Topics/Atlas/"]').count(),1)
    await screenshot(page, 'blog-home-' + label)
    assert.equal(await page.locator(".shelf,[data-turn]").count(),0)
    assert.equal(await page.locator(".timeline .post:not(.extra)").count(),8)
    assert.equal(await page.locator(".post.Blog").first().getAttribute("href"), article)
    await page.screenshot({path:output+"/home-all-"+label+".png",fullPage:true})
    await page.locator("#theme").click()
    await page.waitForFunction(() => document.documentElement.dataset.theme === "dark")
    await pause(500)
    await checkMark()
    await screenshot(page, 'blog-night-' + label)
    await page.locator("#theme").click()
    await pause(230)
    const visibleNav = await page.locator("#menu a").evaluateAll(items => items.every(link => {
      const r=link.getBoundingClientRect()
      return r.left>=0 && r.right<=innerWidth && r.height>=44
    }))
    assert(visibleNav,"All six destinations fit on screen")
    async function checkCovers(selector) {
      const covers=await page.locator(selector).evaluateAll(images=>images.map(img=>{
        const r=img.getBoundingClientRect(),style=getComputedStyle(img)
        return [r.width,r.height,style.objectFit,style.objectPosition]
      }))
      assert(covers.length > 0)
      assert(covers.every(([w,h,fit,pos])=>Math.abs(w/h-1.5)<.005 && Math.abs(w-covers[0][0])<1 &&
        Math.abs(h-covers[0][1])<1 && fit==="cover" && pos==="50% 50%"), JSON.stringify(covers.slice(0,3)))
      return covers[0]
    }
    assert.equal(await page.locator(".timeline .post.selected").count(),2)
    assert.equal(await page.locator(".timeline .selected-title").isVisible(),label==="desktop")
    assert.equal(await page.locator(".shelf,.modes").count(),0)
    if (label==="desktop") {
      result.smallCover=await checkCovers(".post.illustrated:not(.selected)>.thumb img")
      result.homeCover=await checkCovers(".post.selected>.thumb img")
      assert(result.homeCover[0]>result.smallCover[0]*2)
      const boxes=await page.locator(".timeline .post:not(.extra)").evaluateAll(items=>items.map(a=>a.getBoundingClientRect().toJSON()))
      const right=await page.locator(".timeline .selected").evaluateAll(items=>items.map(a=>a.getBoundingClientRect().toJSON()))
      assert(right[0].left>boxes[0].right && right[0].bottom<=right[1].top)
    } else {
      result.homeCover=await checkCovers(".full-cover>.thumb img")
      const boxes=await page.locator(".timeline .post:not(.extra)").evaluateAll(items=>items.map(a=>a.getBoundingClientRect().toJSON()))
      assert(boxes.every((r,i)=>!i||r.top>=boxes[i-1].bottom))
    }
    const image=await page.locator(".timeline img").first().evaluate(img => ({
      fit:getComputedStyle(img).objectFit, ok:img.naturalWidth>0, title:img.closest("a").innerText
    }))
    assert(image.ok && image.fit==="cover" && image.title.includes("省选游记"))
    const data = await (await page.request.get(site.origin+"/BrowserCheck/examples.json")).json()
    const sample = async name => {
      await page.locator(".wrap").evaluate((el,html)=>{el.innerHTML=html},data[name])
      await page.locator(".wrap img").evaluateAll(images=>Promise.all(images.map(img=>{img.loading="eager";return img.decode()})))
      await pause(220)
      await noPageOverflow(page)
      await page.screenshot({path:output+"/layout-"+name+"-"+label+".png",fullPage:true})
    }
    assert.equal(await page.locator(".timeline .post:not(.extra)").count(),8)
    assert.equal(await page.locator("a[rel=next]").getAttribute("href"),"/Page/2/")
    const snapshot=await page.locator(".wrap").innerHTML()
    await page.mouse.move(0,0)
    await sample("mixed")
    assert.equal(await page.locator(".timeline .post:not(.extra)").count(),8)
    if (label==="mobile") {
      const single=await checkCovers(".timeline .post:not(.full-cover) img")
      const large=await checkCovers(".timeline .full-cover img")
      assert(large[0]>single[0]*2)
    }
    await page.locator(".wrap").evaluate((el,html)=>{el.innerHTML=html},snapshot)
    await page.locator("a[rel=next]").click()
    await checkShell()
    assert.equal(await page.locator(".timeline .post:not(.extra)").count(),8)
    assert.equal(await page.locator("a[rel=prev]").getAttribute("href"),"/")
    assert.equal(await page.locator(".past-page").count(),1)
    assert.equal(await page.locator(".selected").count(),0)
    await page.mouse.move(0,0)
    await page.locator(".timeline img").evaluateAll(images=>Promise.all(images.map(img=>{img.loading="eager";return img.decode()})))
    await screenshot(page, "blog-page-two-"+label)
    const older=await checkCovers(".past-page img")
    if(label==="desktop") {
      assert(older[0]<result.homeCover[0]/2)
      const [date,title,thumb]=await page.locator(".past-page .post").first().evaluate(a=>
        ["time","h2","img"].map(sel=>a.querySelector(sel).getBoundingClientRect().left))
      assert(date<title&&title<thumb)
    } else assert.equal(older[0],result.homeCover[0])
    await page.locator('#menu a[href="/Archive/"]').click()
    await checkShell()
    await screenshot(page,"blog-directory-"+label)
    const pack=page.locator('.pack[href="/Archive/high-school/"]')
    assert.match(await pack.innerText(), /127 篇/)
    const original=await page.locator(".wrap").innerHTML()
    await sample("packs")
    await page.locator(".wrap").evaluate((el,html)=>{el.innerHTML=html},original)
    await pack.click()
    await checkShell()
    await screenshot(page, "blog-grid-" + label)
    assert.equal(await page.locator(".grid .album").count(),127)
    assert.equal(await page.locator(".grid .album img").count(),126)
    assert((await page.locator(".grid .album p").first().innerText()).includes("本来以为自己不会紧张"))
    assert(await page.locator(".grid .album p").count()>90)
    result.archiveCover=await checkCovers(".grid .thumb img")
    assert(Math.abs(result.archiveCover[0]-result.homeCover[0])<3)
    await screenshot(page,"blog-covers-"+label)
    await page.locator('button[data-year="2023"]').click()
    await page.waitForFunction(() => !document.querySelector('.grid [data-year="2024"]:not([hidden])'))
    await page.locator("#month").selectOption("2023-10")
    await page.waitForFunction(() => document.querySelectorAll(".grid .album:not([hidden])").length === 28)
    await page.locator('button[data-year="2024"]').click()
    await page.waitForFunction(() => document.querySelector(".grid .album:not([hidden])")?.dataset.year === "2024" && !document.querySelector("#month").value)
    await page.locator(".grid .album:visible").first().click()
    await checkShell()
    assert.match(await page.locator("h1").first().textContent(),/省选游记/)
    const full=await page.locator("article img.original").evaluate(img=>Math.abs(img.clientWidth/img.clientHeight-img.naturalWidth/img.naturalHeight)<0.015)
    assert(full, "Article cover must keep its natural aspect ratio")
    await reviewPhoto(instance,page.locator("article img.original"),label,"blog-photo")
    result.checks.push("Frameless image fit, zoom and pan with keyboard, mouse or touch, restore focus")
    for(const route of ["Blog","Muse","About","Archive/high-school/about","Muse/2026-03-04-breakfastchange"]){
      await visit("/"+route+"/")
      await screenshot(page, "blog-"+route.split("/").join("-")+"-"+label)
      if (route === "About") {
        assert(await page.locator('a[href^="mailto:"]').first().isVisible())
        const about=await page.locator("article").innerText()
        assert(about.includes("→ sophomore")&&about.includes("freshman, USTCer"))
        assert(about.includes("目前准备哪天把头像换了"))
        const avatar=page.locator('article img[src$="/author-avatar.jpg"]')
        assert.equal(await avatar.count(),1)
        const portrait=await avatar.evaluate(async img=>{
          await img.decode()
          const rect=img.getBoundingClientRect()
          return [new URL(img.src).pathname, img.naturalWidth, rect.width,rect.height]
        })
        const side=label==="desktop"?96:64
        assert.deepEqual(portrait,["/imgs/author-avatar.jpg",640,side,side])
        const old=page.locator('article .marginnote img[src="/assets/hs-avatar.jpg"]')
        await old.evaluate(img=>img.decode())
        assert.equal(await old.count(),1)
        if (label === "mobile") {
          for (const pic of [old,avatar]) {
            assert.equal(await pic.evaluate(img=>getComputedStyle(img.closest(".marginnote")).backgroundColor),"rgba(0, 0, 0, 0)")
          }
        }
        await page.screenshot({path:output+"/about-full-"+label+".png",fullPage:true})
        result.about={portrait,background:nav.background}
        await page.evaluate(()=>document.documentElement.style.setProperty("--beige-0","#f8f4e6"))
        await screenshot(page,"blog-About-warm-"+label)
        await page.evaluate(()=>document.documentElement.style.removeProperty("--beige-0"))
      }
      if (route === "Archive/high-school/about") {
        assert.equal(await page.locator('article img[src$="/author-avatar.jpg"]').count(),0)
      }
    }
    result.checks.push("shared header, night palette, visible mobile navigation, desktop front page, paginated archive rows, mobile cover groups and 3:2 crops, full original in article, archive filters, opening the article and image, About and both indexes")
    await page.locator('.tools a[href="/Search/"]').click()
    await checkShell()
    await page.locator("#query").fill("CUDA")
    await page.locator("#scope").selectOption("Blog")
    await page.locator(`#search-results a[href="${article}"]`).waitFor()
    await page.locator("#search-results .passage mark").first().waitFor()
    assert.equal((await page.locator("#search-results .passage mark").first().innerText()).toLowerCase(),"cuda")
    await page.locator("#query").fill("cuda 算力")
    await page.locator("#search-results .passage mark").filter({hasText:/cuda/i}).first().waitFor()
    await screenshot(page,"search-snippet-"+label)
    await page.locator("#query").fill("[<img>.*$+")
    assert.equal(await page.locator("#search-results img").count(),0)
    await page.locator("#query").fill("省选")
    await page.locator("#scope").selectOption("Archive")
    await page.locator('#search-results a').filter({ hasText: "2024 省选游记" }).waitFor()
    await page.locator("#scope").selectOption("pack-high-school")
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
    await screenshot(page,"blog-article-"+label)
    assert.equal(await page.locator("time.updated-date").getAttribute("data-place"), "合肥")
    assert.equal(await page.locator("[data-geo]").count(),0)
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
    await reviewPhoto(instance,page.locator('article img[src^="data:image/svg"]').first(),label,"blog-diagram")
    await reviewNote(page,page.locator("#fnref-2"),label,true)
    result.checks.push("Typst tables, wide diagrams, side and mobile notes")
    // Comparison only in the remote screenshot fixture. No variant code in the site.
    if(label==="mobile") {
      await page.locator("#fnref-2").click()
      await page.locator(".note-sheet[open]").waitFor()
      await page.evaluate(() => {
        const note=document.querySelector("#fn-2")
        const links=[...note.querySelectorAll('a[href^="http"]')]
        note.replaceChildren(note.querySelector(".footnote-back"))
        for(const link of links) {
          link.style.cssText="display:block; line-height:1.45; text-decoration:none; padding-bottom:7px"
          link.textContent=link.hostname.replace(/^www[.]/,"")+" ↗"
          const path=document.createElement("small")
          path.style.cssText="display:block; color:var(--muted); font: .8rem/1.5 var(--mono)"
          path.textContent=link.pathname+link.search+link.hash
          link.append(path)
          note.append(link)
        }
      })
      await screenshot(page,"blog-footnote-compact-mobile")
      await page.keyboard.press("Escape")
      await page.locator(".note-sheet").waitFor({state:"detached"})
      await page.evaluate(() => {
        const ref=document.querySelector("#fnref-2")
        ref.setAttribute("aria-expanded","true")
        const note=document.querySelector("#fn-2")
        note.style.cssText="display:block; border-left:2px solid var(--accent); padding:0 12px; font-size:.92rem; margin:10px 0 20px"
        ref.closest("p").after(note)
        ref.scrollIntoView({block:"center"})
      })
      await screenshot(page,"blog-footnote-inline-mobile")
    }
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
    result.checks.push("Markdown math, unique IDs and side positioning")
    async function checkNotes(format) {
      const refs=page.locator('article [role=doc-noteref]')
      assert.equal(await page.locator('article [role=doc-footnote]').count(),2)
      assert.equal(await refs.nth(0).getAttribute('href'),await refs.nth(1).getAttribute('href'))
      assert.notEqual(await refs.nth(0).getAttribute('id'),await refs.nth(1).getAttribute('id'))
      assert.equal(await page.locator('article td [role=doc-noteref]').count(),1)
      assert.equal(await page.locator('article .marginnote .footnote-back[href="#fnref-1"]').count(),1)
      assert.equal(await page.locator('article .marginnote[id]').first().isVisible(), label==="desktop")
      const equations=page.locator(format==="md" ? "article mjx-container>svg" : 'article [role=math]>svg')
      assert.equal(await equations.count(),4,format+" equations")
      assert(await equations.evaluateAll(svg=>svg.every(el=>el.getBoundingClientRect().width>0&&
        el.getBoundingClientRect().height>0&&el.querySelector("path,use"))))
      assert.equal(await page.locator('mjx-merror,[data-mml-node=merror]').count(),0)
      if(format==="md") {
        for (const kind of ["mfrac","mtable","msub","msup"]) assert(await page.locator('[data-mml-node="'+kind+'"]').count()>0,kind)
      }
      await noPageOverflow(page)
      await screenshot(page,"math-"+format+"-"+label)
      if(label==="mobile") {
        const end=await equations.last().evaluate(svg=>{
          for(let p=svg.parentElement;p && p.tagName!=="ARTICLE";p=p.parentElement) {
            if(p.scrollWidth>p.clientWidth+2 && /auto|scroll/.test(getComputedStyle(p).overflowX)){
              p.scrollLeft=p.scrollWidth
              return p.scrollLeft>0&&p.scrollWidth-p.clientWidth-p.scrollLeft<=1
            }
          }
          return false
        })
        assert(end,"Long "+format+" equation cannot scroll to its end")
      }
      await page.locator("#theme").click()
      await pause(250)
      await screenshot(page,"math-dark-"+format+"-"+label)
      await page.locator("#theme").click()
      await pause(230)
      await reviewNote(page,refs.nth(1),label)
      await reviewNote(page,page.locator("article td [role=doc-noteref]"),label)
      assert((await page.locator("#fn-1").textContent()).includes("第一条旁注"))
    }
    await checkNotes("md")
    await visit("/TypeCheck/")
    await checkNotes("typ")
    result.checks.push("four equations and shared numbered notes including repeated and table references in both formats")
    await atlasReview(instance,label,visit,result)
    result.resources = await checkResources()
    assert(result.resources.loaded.includes("/assets/vendor/mathjax/es5/tex-svg.js"))
    assert(result.resources.loaded.includes("/assets/site.css"))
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
