import assert from "node:assert/strict"
import { screenshot, pause, noPageOverflow } from "./browser-common.mjs"

export async function reviewPhoto({page, cdp}, source, label, name) {
  const {width,height} = page.viewportSize()
  await source.evaluate(async img => {
    await img.decode()
    img.scrollIntoView({block:"center"})
  })
  const start = await page.evaluate(() => scrollY)
  await source.click()
  const modal = page.locator(".photo-view[open]")
  const image = modal.locator("img")
  await image.waitFor()
  await image.evaluate(el => el.decode())
  assert.equal(await modal.locator("h2,.dialog-head").count(),0)
  assert.deepEqual(await modal.boundingBox(),{x:0,y:0,width,height})
  assert(await modal.evaluate(el=>{
    const css=getComputedStyle(el)
    return [css.borderWidth,css.borderRadius,css.padding].every(x=>x==="0px")
  }))
  const fit = await image.boundingBox()
  assert(fit.width <= width+1 && fit.height <= height+1)
  assert(fit.width >= width-1 || fit.height >= height-1)
  assert.equal(await image.getAttribute("alt"),(await source.getAttribute("alt")) || "")
  await screenshot(page, name+"-"+label)
  const cx = width / 2, cy = height / 2
  if(label==="mobile"){
    await cdp.send("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:2})
    const touch = (type,...points) => cdp.send("Input.dispatchTouchEvent",{
      type:"touch"+type,touchPoints:points.map((x,id)=>({id,x,y:cy}))
    })
    try {
      await touch("Start",cx-32,cx+32)
      for (const d of [48,64,82]) await touch("Move",cx-d,cx+d)
      await touch("End")
      await pause(90)
      const enlarged=await image.boundingBox()
      assert(enlarged.width>fit.width*1.7, "Two-finger zoom "+JSON.stringify(enlarged))
      await touch("Start",cx)
      await touch("Move",cx+22)
      await touch("Move",cx+78)
      await touch("End")
      await pause(90)
      assert((await image.boundingBox()).x>enlarged.x+40, "One-finger pan")
    } finally {
      await cdp.send("Emulation.setTouchEmulationEnabled",{enabled:false})
    }
  } else {
    await page.mouse.move(cx-90,cy)
    await page.mouse.wheel(0,-240)
    await page.waitForFunction(w=>document.querySelector(".photo-view img").getBoundingClientRect().width>w*1.5,fit.width)
    const enlarged=await image.boundingBox()
    assert(Math.abs((cx-90-fit.x)/fit.width-(cx-90-enlarged.x)/enlarged.width)<0.005)
    await page.mouse.down()
    await page.mouse.move(cx+70,cy,{steps:5})
    await page.mouse.up()
    assert((await image.boundingBox()).x>enlarged.x+100, "Drag to pan")
  }
  await screenshot(page, name+"-zoom-"+label)
  await page.keyboard.press("0")
  assert(Math.abs((await image.boundingBox()).width-fit.width)<1)
  if(label==="desktop"){
    await page.keyboard.press("=")
    const before = await image.boundingBox()
    await page.keyboard.press("ArrowRight")
    assert((await image.boundingBox()).x<before.x)
    await page.keyboard.press("Escape")
  } else await modal.locator("button").click()
  await page.locator(".photo-view").waitFor({state:"detached"})
  assert(await source.evaluate(el=>el===document.activeElement))
  assert(Math.abs((await page.evaluate(()=>scrollY))-start)<3, "Restore reading position")
}

export async function reviewNote(page, ref, label, {shot, scroll} = {}) {
  const hash=await ref.getAttribute("href"), origin=await ref.getAttribute("id")
  const target=page.locator(hash)
  const links=target.locator('a[href^="http"]')
  const urls=()=>links.evaluateAll(items=>items.map(a=>a.getAttribute("href")))
  const original=await target.textContent(), originalUrls=await urls()
  await ref.evaluate(el=>el.scrollIntoView({block:"center",inline:"nearest"}))
  await pause(100)
  const start=await page.evaluate(()=>scrollY)
  await ref.click()
  await target.waitFor()
  const back = target.locator(".footnote-back")
  assert.equal(await back.getAttribute("href"),"#"+origin)
  assert.equal(await target.count(),1)
  if (label==="desktop") {
    assert.equal(await page.locator("dialog[open]").count(),0)
    assert.equal(new URL(page.url()).hash,hash)
    assert(await target.evaluate(el=>el.matches(".note-highlight:focus")))
    const rect=await target.boundingBox()
    assert(rect.y>=60 && rect.y<page.viewportSize().height-12, JSON.stringify(rect))
    if(shot) await screenshot(page,"blog-footnote-desktop")
    await back.click()
    assert.equal(new URL(page.url()).hash,"#"+origin)
    assert(await ref.evaluate(el=>el.matches(".note-highlight:focus")))
  } else {
    const sheet=page.locator(".note-sheet[open]")
    assert(await sheet.isVisible())
    assert.equal(await sheet.locator("h2,.dialog-head").count(),0)
    const icon=await sheet.locator(".ui-icon").evaluate(el=>getComputedStyle(el).maskImage)
    assert(icon.includes("/assets/icons/xmark.svg"))
    const rect=await sheet.boundingBox()
    assert(Math.abs(rect.y+rect.height-page.viewportSize().height)<1 && rect.x===0)
    assert(await sheet.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    assert.deepEqual(await urls(), originalUrls)
    if (shot || scroll) {
      assert(originalUrls.length>0)
      assert(await links.evaluateAll(items=>items.every(a=>
        a.firstChild.textContent===a.host.replace(/^www\./i,"")+" ↗" &&
        a.querySelector("small")?.textContent===a.pathname+a.search+a.hash)))
    } else assert.equal(await target.textContent(),original,"Keep prose and named links intact")
    if(shot) await screenshot(page,"blog-footnote-mobile")
    if (shot) await sheet.locator("button").click()
    else if (scroll) {
      await sheet.evaluate(el => { el.scrollTop = el.scrollHeight })
      assert(await sheet.evaluate(el => el.scrollTop + el.clientHeight >= el.scrollHeight - 1))
      assert((await sheet.locator("button").boundingBox()).y >= rect.y - 1)
      await page.mouse.click(20, rect.y - 30)
    } else await page.keyboard.press("Escape")
    await page.locator(".note-sheet").waitFor({state:"detached"})
    assert(await ref.evaluate(el=>el===document.activeElement))
    assert.equal(await target.isVisible(),false)
    assert.equal(await target.textContent(),original)
    assert.deepEqual(await urls(),originalUrls)
    assert(Math.abs((await page.evaluate(()=>scrollY))-start)<3,"Sheet moved the article")
  }
  await noPageOverflow(page)
}
