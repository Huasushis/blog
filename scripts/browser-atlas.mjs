import assert from "node:assert/strict"
import { idle, noPageOverflow, pause, sample, screenshot } from "./browser-common.mjs"

export async function atlasReview(instance, label, visit, result) {
  const {page,cdp}=instance
  await visit("/Topics/Atlas/")
  const $=sel=>page.locator(sel)
  const stage=$("#stage")
  const mobile=label==="mobile"
  const tap=sel=>$(sel).first().click()
  const data=async key=>stage.getAttribute("data-"+key)
  const scale=async()=>Number(await data("zoom"))
  const wait=async()=>pause(540)
  const box=await stage.boundingBox()
  const local=({x,y})=>({x:x+box.x,y:y+box.y})
  const center=async sel=>{
    const r=await $(sel).first().boundingBox()
    assert(r,sel)
    return {x:r.x+r.width/2,y:r.y+r.height/2}
  }
  const axisPoint=async(k,distance,offset=0)=>{
    const p=await $('[data-axis="'+k+'"]').evaluate((e,[x,y])=>{
      const a=e.parentNode.getScreenCTM()
      return {x:a.a*x+a.c*y+a.e,y:a.b*x+a.d*y+a.f}
    },[distance,offset])
    return p
  }
  async function shot(name){
    await wait()
    await page.evaluate(()=>Promise.all([...document.images].filter(i=>i.loading!=="lazy").map(i=>i.decode())))
    await noPageOverflow(page)
    await screenshot(page,"atlas-"+name+"-"+label)
  }
  async function drag(a,b,stop=false){
    await page.mouse.move(a.x,a.y)
    await page.mouse.down()
    await page.mouse.move(b.x,b.y,{steps:13})
    if(!stop){await page.mouse.up();await pause(100)}
  }
  async function wheel(p,deltaX,deltaY,ctrl=false){
    await cdp.send("Input.dispatchMouseEvent",{type:"mouseWheel",x:p.x,y:p.y,deltaX,deltaY,modifiers:ctrl?2:0})
    await pause(120)
  }
  async function touch(type,points=[]){
    await cdp.send("Input.dispatchTouchEvent",{type,touchPoints:points.map((p,i)=>({...p,id:i+1,radiusX:2,radiusY:2}))})
    await pause(35)
  }
  const reset=async()=>{await tap("#home");await wait()}
  const rotate=async()=>{
    const root=await center("#origin"),end=await center('[data-axis=time]')
    await drag(end,{x:root.x+box.width*.42,y:root.y+box.width*.38},true)
    await shot("slant")
    await page.mouse.move(root.x+3,box.y+box.height-34,{steps:10})
    await page.mouse.up()
    await wait()
    assert.equal(await data("y"),"time")
    assert.equal(await data("x"),"size")
  }
  const total=async()=>parseInt(await $("#count").innerText())
  async function checkCaption(){
    const t=await $(".plate[data-selected] .name").boundingBox()
    const start=await center("#origin")
    assert(t && t.x>=start.x+9 && t.x+t.width<=box.x+box.width+1 && t.y+t.height<=box.y+box.height+1,
      JSON.stringify({t,start,box}))
  }
  assert.equal(await total(),129)
  assert.equal(await $("#article h2").textContent(),"2024 省选游记：穿越迷雾")
  assert.equal(await $("[data-axis]").count(),5)
  await shot("start");await checkCaption()
  const mem=await sample(instance,"plot",true)
  const sel=".plate[data-selected]"
  const selected=await center(sel)
  await drag(selected,{x:selected.x-50,y:selected.y+35},true)
  const moved=await center(sel)
  assert(Math.hypot(moved.x-selected.x,moved.y-selected.y)>35)
  await page.mouse.up();await wait()
  assert(Math.abs((await center(sel)).x-selected.x)<3)
  const a=await axisPoint("time",mobile?94:200)
  await drag(a,{x:a.x+22,y:a.y+65})
  await shot("lift")
  assert((await axisPoint("time",0)).y>box.y+90,"free axis didn't move")
  await reset()
  await rotate()
  await shot("stack");await checkCaption()
  await tap('[data-axis=kind]')
  await wait()
  assert.equal(await data("y"),"kind")
  await reset()
  const pointer=local({x:box.width*.6,y:box.height*.44})
  const before=(await $(sel).boundingBox()).width
  await wheel(pointer,0,-100)
  assert((await scale())>1)
  assert((await $(sel).boundingBox()).width>before)
  await wheel(pointer,0,-13,true)
  assert((await scale())>1.3)
  const beforePan=await axisPoint("time",0)
  const tickX=async()=>$('#axes [data-k=time][data-action=scroll][data-value]:not([data-value=""])').first().evaluate(el=>el.getBoundingClientRect().x)
  const initialX=await tickX()
  await wheel(pointer,22,7)
  assert(Math.abs(await tickX()-initialX)>1)
  assert.deepEqual(await axisPoint("time",0),beforePan)
  await reset()
  await wheel(pointer,0,100);await wheel(pointer,0,100)
  assert.equal(await data("level"),"pile")
  await shot("piles")
  await wheel(pointer,0,-10,true)
  assert.equal(await data("level"),"pile","oscillating at threshold")
  await wheel(pointer,0,-14,true)
  assert.equal(await data("level"),"print")
  await reset()
  const first=await axisPoint("time",mobile?54:110,18)
  const last=await axisPoint("time",mobile?130:510,18)
  await drag(first,last)
  await shot("brush")
  const segment=await center('[data-action=slice]')
  await drag(segment,local({x:24,y:17}))
  const n=await total()
  assert(n>0&&n<129,"depth selection was not applied")
  await tap('[data-axis=size]');await wait()
  assert.equal(await data("x"),"size")
  assert.equal(await total(),n)
  await shot("depth");await checkCaption()
  const selectedIDs=async()=>{
    await tap("#index")
    const links=await $(".hit").allTextContents()
    await tap("#close")
    return links.sort()
  }
  const cut=await selectedIDs()
  assert.equal(cut.length,n)
  await tap("#filter")
  await $("#pick [data-field=kind] button").getByText("总结",{exact:true}).click()
  await tap("#pick .primary")
  const narrow=await selectedIDs()
  assert(narrow.length>0 && narrow.length<=cut.length && narrow.every(t=>cut.includes(t)))
  await tap("[data-axis=time]")
  await wait()
  assert.deepEqual(await selectedIDs(),narrow)
  assert.equal(await $("#tokens button").count(),2)
  result.slices={date:n,dateAndKind:narrow.length}
  await shot("two-cuts")
  await reset()
  await tap("#index");await $("#find").fill("早餐")
  await tap(".hit");await wait()
  assert.equal(await $("#article h2").textContent(),"早餐改革试验")
  assert((await $(".read").getAttribute("href")).startsWith("/Muse/"))
  await reset()
  await tap("#filter")
  await $("#pick [data-field=kind] button").getByText("游记",{exact:true}).click()
  await tap("#pick .primary")
  assert.equal(await total(),6)
  await reset()
  if(mobile){
    await cdp.send("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:5})
    const pinch=(d)=>[local({x:box.width*.54-d,y:box.height*.52-40}),local({x:box.width*.54+d,y:box.height*.52+40})]
    await touch("touchStart",pinch(28))
    for(const n of [38,55,72,90,105])await touch("touchMove",pinch(n))
    await touch("touchEnd")
    await shot("pinch");await checkCaption()
    assert((await scale())>1.7)
    await reset()
    const tip=await center('[data-axis=time]')
    const root=await center("#origin")
    await touch("touchStart",[tip])
    for(let i=1;i<=9;i++)await touch("touchMove",[{x:tip.x+(root.x-tip.x)*i/9,y:tip.y+box.height*.65*i/9}])
    await touch("touchEnd")
    await wait();assert.equal(await data("y"),"time")
    await reset()
    const f=await axisPoint("time",54,17),l=await axisPoint("time",130,17)
    await touch("touchStart",[f]);await touch("touchMove",[l]);await touch("touchEnd")
    await pause(160)
    const s=await center("[data-action=slice]")
    await touch("touchStart",[s]);await touch("touchMove",[local({x:22,y:18})]);await touch("touchEnd")
    await pause(200)
    assert.equal(await total(),n,"same interval should return the same posts for touch and mouse")
    await cdp.send("Emulation.setTouchEmulationEnabled",{enabled:false})
    await reset()
  }
  await tap("#theme");await shot("dark");await tap("#theme")
  const after=await sample(instance,"after",true)
  const rest=await idle(instance,2600)
  result.atlas={mem,after,rest}
  result.checks.push("article inertia and return, lift and rotate rails, promote tabs, zoom hysteresis, trackpad scroll, wheel zoom, axis slice to depth, filters, article preview, idle telemetry")
  if(mobile)result.checks.push("two-pointer touchscreen pinch, touch axis drag")
}
