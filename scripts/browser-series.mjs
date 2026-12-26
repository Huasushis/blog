// Exercise the actual series configured in this checkout, in a separate one-tab group.
import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import { startSite, openBrowser, noPageOverflow, ready, screenshot } from "./browser-common.mjs"

if (existsSync("_site/Series/index.html")) {
  const site = await startSite("_site")
  try {
    for (const [name,width,height] of [["desktop",1440,1000],["mobile",390,844]]) {
      const instance = await openBrowser({width,height})
      const { page, errors } = instance
      async function shot(id) {
        await ready(page)
        await noPageOverflow(page)
        await page.evaluate(async () => {
          const seen = [...document.querySelectorAll("main img")].filter(el => {
            const box = el.getBoundingClientRect()
            return box.top < innerHeight && box.bottom > 0 && box.width
          })
          await Promise.all(seen.map(i => i.decode()))
        })
        await screenshot(page, "series-" + id + "-" + name)
      }
      try {
        await page.goto(site.origin + "/")
        await shot("home")
        await page.locator('.timeline a[href="/Series/"]').click()
        await shot("directory")
        const urls = await page.locator('main .pack').evaluateAll(nodes => nodes.map(a=>a.href))
        assert(urls.length)
        const tested = new Set()
        for (const url of urls.slice(0, 4)) {
          await page.goto(url)
          const type = await page.locator(".chapters").count() ? "book" : "topic"
          if (tested.has(type)) continue
          tested.add(type)
          await shot(type)
          const items = page.locator(".posts .post, .grid .album")
          const members = await items.evaluateAll(nodes=>nodes.map(a=>a.href))
          assert(members.length && members.length===new Set(members).size)
          await page.locator('a[href^="/Search/?scope=series-"]').click()
          await page.waitForFunction(n=>document.querySelectorAll("#search-results a").length===n,members.length)
          const hits = await page.locator("#search-results a").evaluateAll(nodes=>nodes.map(a=>a.href))
          assert.deepEqual(new Set(hits),new Set(members))
          if (type==="book") assert.deepEqual(hits,members,"Book search follows chapter order")
          await shot("search-"+type)
          const index = type==="book" && members.length>=3 ? 1 : 0
          await page.goto(members[index])
          const path = new URL(url).pathname
          assert.equal(await page.locator('.byline a[href="'+path+'"]').count(),1)
          await shot("article-"+type)
          const controls=page.locator('.chapter-links').filter({has:page.locator('a[href="'+path+'"]')})
          if (type==="book") {
            const links=await controls.locator("a").evaluateAll(nodes=>nodes.map(a=>a.href))
            assert.deepEqual(links,[members[index-1],url,members[index+1]].filter(Boolean))
            await controls.scrollIntoViewIfNeeded()
            await shot("pager")
            if (members[index+1]) {
              await controls.locator("a").last().click()
              assert.equal(page.url(),members[index+1])
            }
          } else assert.equal(await controls.count(),0)
          await page.locator('.byline a[href="'+path+'"]').click()
          assert.equal(page.url(),url)
          if(tested.size===2) break
        }
        assert.deepEqual(errors,[])
        console.log(name,"series, scoped search and article navigation:",[...tested])
      } finally { await instance.close() }
    }
  } finally { await site.close() }
}
