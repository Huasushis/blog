import assert from "node:assert/strict"
import { idle, noPageOverflow, pause, sample, screenshot } from "./browser-common.mjs"

export async function atlasReview(instance, label, visit, result) {
  const {page}=instance
  await visit("/Topics/Atlas/")
  const $=sel=>page.locator(sel)
  const tap=sel=>$(sel).first().click()
  async function shot(name){
    await pause(230)
    await page.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())))
    await noPageOverflow(page)
    await screenshot(page, "atlas-"+name+"-"+label)
  }
  async function drag(start,end){
    const a=await $(start).first().boundingBox(), b=await $(end).first().boundingBox()
    await page.mouse.move(a.x+a.width/2,a.y+a.height/2)
    await page.mouse.down()
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:12})
    await page.mouse.up()
    await pause(170)
  }
  const size=async()=>parseInt(await $("#count").innerText())
  assert.equal(await size(),129)
  assert.equal(await $("#article h2").innerText(),"2024 省选游记：穿越迷雾")
  await shot("axes")
  const marks = await page.evaluate(() => {
    const rows = JSON.parse(document.querySelector("#library").textContent)
    const ticks = Array.from(document.querySelectorAll("#rx [data-tick]"))
    return Array.from(document.querySelectorAll(".tile")).map(el=>{
      const p = rows[el.dataset.id]
      const tick = ticks.find(t=>t.dataset.tick===p.date.slice(0,7))
      const x = node=>node.getBoundingClientRect().left + node.offsetWidth/2
      return [p.title, tick ? Math.abs(x(tick)-x(el)) : null]
    })
  })
  assert(marks.every(([,dx])=>dx!=null && dx<2), JSON.stringify(marks))
  if (label==="mobile") {
    const first = await $("#rx button").first().getAttribute("data-tick")
    const b = await $("#plane").boundingBox()
    await page.mouse.move(b.x+6,b.y+4); await page.mouse.down()
    await page.mouse.move(b.x+b.width-5,b.y+4,{steps:9}); await page.mouse.up(); await pause(200)
    assert.notEqual(await $("#rx button").first().getAttribute("data-tick"),first)
    await tap("#fit")
  }
  await tap('[data-view=near]')
  await page.mouse.move(1,1)
  await shot("neighbors")
  assert(await $(".tile").count()>2)
  await tap(".tile:not([data-current])")
  assert.notEqual(await $("#article h2").innerText(),"2024 省选游记：穿越迷雾")
  await tap("#back")
  await tap('[data-view=plot]')
  const mem=await sample(instance,"plot",true)
  const selected=await $(".tile[data-current]").boundingBox()
  const px=selected.x+selected.width/2,py=selected.y+selected.height/2
  await page.mouse.move(px,py);await page.mouse.down()
  await page.mouse.move(px-85,py-70,{steps:6})
  await shot("pull")
  await page.mouse.up();await pause(490)
  assert(Math.abs((await $(".tile[data-current]").boundingBox()).x-selected.x)<1)
  if(label==="desktop"){
    await drag('[data-dim=kind]',"#ry")
  }else{
    await tap('[data-dim=size]')
    await $("#pick button").getByText("分类",{exact:true}).click()
  }
  assert((await $('[data-dim=kind]').innerText()).includes("Y"))
  await page.mouse.move(1,1)
  await shot("categories")
  assert(await page.evaluate(()=>{
    const stud = document.querySelector("#ry .stud").getBoundingClientRect()
    const label = document.querySelector('#ry [data-tick="游记"] span').getBoundingClientRect()
    return label.right <= stud.left+1
  }))
  await drag('#ry [data-tick="游记"]',"#pin")
  assert.equal(await size(),6)
  await tap("#flip")
  assert.equal(await size(),6)
  await page.mouse.move(1,1)
  await shot("pinned")
  await tap("#reset")
  const rail=await $("#rx").boundingBox()
  await page.mouse.move(rail.x+rail.width*.68,rail.y+18)
  await page.mouse.down();await page.mouse.move(rail.x+rail.width*.83,rail.y+18,{steps:8})
  await page.mouse.up();await pause(200)
  await shot("brush")
  await drag("#hint","#pin")
  assert((await size())<129 && (await size())>0)
  await tap("#reset")
  await tap("#in")
  assert.equal(await $("#fit").innerText(),"160%")
  await drag("#plane","#pin")
  await tap("#fit")
  await $("#seek").fill("模拟赛");assert((await size())>5)
  await $("#seek").fill("不存在xxxx");assert.equal(await size(),0)
  await $("#seek").fill("早餐");assert.equal(await size(),1)
  assert((await $("#article a").first().getAttribute("href")).startsWith("/Muse/"))
  await $("#seek").fill("")
  await tap("#filters")
  await $("#pick button").getByText("游记",{exact:true}).click()
  await tap("#pick .primary")
  assert.equal(await size(),6)
  await tap("#reset")
  await tap("#theme");await page.mouse.move(1,1)
  await shot("dark")
  await tap("#theme")
  const after=await sample(instance,"after",true)
  const rest=await idle(instance,2400)
  result.atlas={mem,after,rest}
  result.checks.push("atlas photo match, neighbor navigation, pulley and return, discrete and range filters, swapping dimensions, panning, empty state, search and day/night")
}
