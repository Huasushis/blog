import assert from "node:assert/strict"
import { writeFile } from "node:fs/promises"
import { join } from "node:path"
import { idle, noPageOverflow, output, pause, sample, screenshot } from "./browser-common.mjs"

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
    assert.deepEqual((await data("dimensions")).split(" ").sort(),["kind","size","time"])
    await page.mouse.move(root.x+3,box.y+box.height-34,{steps:10})
    await wait()
    const pre=await center(".plate[data-selected]")
    await page.mouse.up()
    await wait()
    const post=await center(".plate[data-selected]")
    assert(Math.hypot(post.x-pre.x,post.y-pre.y)<2,"selected card jumped after docking")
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
  const paper=()=>page.evaluate(()=>getComputedStyle(document.body).backgroundColor)
  assert.equal(await paper(),result.about.background)
  // Changing the shared light palette must also change the canvas.
  await page.evaluate(()=>document.documentElement.style.setProperty("--beige-0","#f8f4e6"))
  assert.equal(await paper(),"rgb(248, 244, 230)")
  await shot("warm")
  await page.evaluate(()=>document.documentElement.style.removeProperty("--beige-0"))
  assert.equal(await paper(),result.about.background)
  const mem=await sample(instance,"plot",true)
  const sel=".plate[data-selected]"
  async function verifyDirections(){
    const state=await page.evaluate(()=>{
      const piles=[...document.querySelectorAll(".plate")]
      const directions=[...document.querySelectorAll("#directions button")]
      return {
        visible:piles.reduce((n,p)=>n+Number(p.querySelector(".members").textContent),0),
        hidden:directions.reduce((n,b)=>n+Number(b.dataset.count),0)
      }
    })
    assert.equal(state.visible+state.hidden,await total(),"directions must partition the filtered set")
    return state
  }
  const edges=await verifyDirections()
  assert(edges.hidden>0)
  await tap(sel);await shot("unselected")
  assert.equal(await $(sel).count(),0)
  assert.equal(await $("#article h2").count(),0)
  assert(await $('[data-links="related"] path').count()>0,"missing persistent links")
  assert(await $('[data-links="beyond"] path').count()>0,"missing edge hints")
  await verifyDirections()
  const jump=await $("#directions button").first().getAttribute("data-jump")
  await tap("#directions button")
  await wait()
  assert.equal(await $(sel).getAttribute("data-id"),jump)
  await verifyDirections()
  await reset()
  const blank=local({x:box.width*.57,y:box.height*.18})
  await page.mouse.click(blank.x,blank.y)
  await wait()
  assert.equal(await $(sel).count(),0,"blank area should clear the preview")
  await reset()
  const selected=await center(sel)
  await drag(selected,{x:selected.x-50,y:selected.y+35},true)
  const moved=await center(sel)
  assert(Math.hypot(moved.x-selected.x,moved.y-selected.y)>35)
  await page.mouse.up();await wait()
  assert(Math.abs((await center(sel)).x-selected.x)<3)
  const a=await axisPoint("time",mobile?94:200)
  await drag(a,{x:a.x+22,y:a.y+65})
  await shot("pivot")
  const pivot=await center("#origin"), base=await axisPoint("time",0)
  assert(Math.hypot(base.x-pivot.x,base.y-pivot.y)<1,"pivot left the origin")
  assert((await axisPoint("time",mobile?94:200)).y>a.y+24,"line did not pivot")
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
  await verifyDirections()
  const handle=await center('#tokens [data-k="time"]')
  const drop=local({x:box.width*.40,y:box.height*.47})
  await drag(handle,drop,true)
  await shot("take-back")
  await page.mouse.move(handle.x,handle.y,{steps:5})
  await page.mouse.up()
  assert.deepEqual(await selectedIDs(),narrow,"returning the cut should cancel")
  await drag(handle,drop)
  assert.equal(await $("#tokens button").count(),1)
  assert.equal(await $("#tokens button").getAttribute("data-k"),"kind")
  const summaries=await selectedIDs()
  assert(summaries.length>narrow.length && narrow.every(t=>summaries.includes(t)))
  await drag(local({x:mobile?18:26,y:17}),drop)
  assert.equal(await total(),129,"dragging the end of the depth rail should undo its latest cut")
  assert.equal(await $("#tokens button").count(),0)
  result.slices.kindOnly=summaries.length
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
    const focus=await center(sel)
    await touch("touchStart",[focus]);await touch("touchEnd")
    await wait()
    assert.equal(await $(sel).count(),0)
    await reset()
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
    const token=await center('#tokens [data-k="time"]')
    await touch("touchStart",[token]);await touch("touchMove",[drop]);await touch("touchEnd")
    await pause(150)
    assert.equal(await total(),129,"touch pull-out did not restore the library")
    await cdp.send("Emulation.setTouchEmulationEnabled",{enabled:false})
    await reset()
  }
  // At the old scale clamp the October simulation on a phone was still
  // above the clip, even after dragging the vertical ruler to its limit.
  await tap("#spread");await wait()
  const root=await center("#origin")
  const checkFrame=async(id)=>{
    const r=await $('.plate[data-id="'+id+'"]:not(.departing)').boundingBox({timeout:2200})
    assert(r&&r.x>=root.x+(mobile?14:21)&&r.y>=root.y+23&&
      r.x+r.width<=box.x+box.width&&r.y+r.height<=box.y+box.height,
      "spread clipped "+JSON.stringify({id,r,root,box}))
    return r
  }
  const panStart=await axisPoint("kind",84,20)
  const panEnd={x:panStart.x,y:box.y+box.height-35}
  if(mobile){
    await cdp.send("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:5})
    for(let n=0;n<2;n++){
      await touch("touchStart",[panStart]);await touch("touchMove",[panEnd]);await touch("touchEnd")
    }
    await cdp.send("Emulation.setTouchEmulationEnabled",{enabled:false})
  }else await drag(panStart,panEnd)
  await shot("spread-top")
  const edgeTitle=mobile?"2023年10月9日模拟赛":"2023年12月29日总结"
  const edgeId=await $("#library").evaluate((el,title)=>JSON.parse(el.textContent).findIndex(r=>r.title===title),edgeTitle)
  const frame=await checkFrame(edgeId)
  const edgeClearance=async()=>await $(".plate:not(.departing)").evaluateAll((plates,{top,bottom})=>{
    const rects=plates.map(p=>p.getBoundingClientRect())
    return {count:rects.length,top:Math.min(...rects.map(r=>r.top-top)),bottom:Math.min(...rects.map(r=>bottom-r.bottom))}
  },{top:root.y+23,bottom:box.y+box.height})
  const atTop=await edgeClearance()
  assert(atTop.count>0&&atTop.top>=0,"spread clipped a print at the upper stop")
  await verifyDirections()
  await stage.focus()
  for(let n=0;n<19;n++)await page.keyboard.press("ArrowDown")
  await shot("spread-bottom")
  const atBottom=await edgeClearance()
  assert(atBottom.count>0&&atBottom.bottom>=0,"spread clipped a caption at the lower stop")
  result.spreadTop={title:edgeTitle,clearance:Math.round(frame.y-root.y-23),top:Math.round(atTop.top),bottom:Math.round(atBottom.bottom)}
  await verifyDirections()
  await reset()
  await tap("#spread");await shot("spread")
  const clipped=await stage.evaluate(el=>{
    const s=el.getBoundingClientRect(),edge=s.y+parseFloat(el.style.getPropertyValue("--cut-y"))
    for(const p of el.querySelectorAll(".plate:not(.departing)")){
      const b=p.getBoundingClientRect()
      if(b.top>=edge||b.bottom<=edge+19)continue
      const y=(b.bottom+edge+10)/2
      for(const f of [.5,.3,.72]){
        const x=b.left+b.width*f
        if(p.contains(document.elementFromPoint(x,y)))return {x,y,id:p.dataset.id}
      }
    }
  })
  assert(clipped,"missing the partly visible test frame")
  await page.mouse.click(clipped.x,clipped.y);await wait()
  await checkFrame(clipped.id)
  await reset();await tap("#spread");await wait()
  await verifyDirections()
  assert.equal(await $(".plate.piled").count(),0)
  const pair=await page.evaluate(()=>{
    const stage=document.getElementById("stage").getBoundingClientRect()
    return [...document.querySelectorAll(".plate:not(.departing)")].map(p=>{
      const b=p.getBoundingClientRect()
      return {x:b.x+b.width/2,y:b.y+b.height/2}
    }).filter(p=>p.x>stage.left+90&&p.y>stage.top+106&&p.x<stage.right-30&&p.y<stage.bottom-25)
  })
  assert(pair.length>=2,"need two visible prints for manual stacking")
  const [source,dest]=pair
  if(mobile){
    await cdp.send("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:5})
    await touch("touchStart",[source]);await touch("touchMove",[dest]);await touch("touchEnd")
  }else await drag(source,dest)
  await shot("manual-pile")
  assert.equal(await $(".plate.piled").count(),1)
  assert.equal(await $(".plate.piled .members").textContent(),"2")
  const stack=await center(".plate.piled")
  if(mobile){
    await touch("touchStart",[stack]);await touch("touchMove",[source]);await touch("touchEnd")
    await cdp.send("Emulation.setTouchEmulationEnabled",{enabled:false})
  }else await drag(stack,source)
  await wait()
  assert.equal(await $(".plate.piled").count(),0,"dragging away should peel off the top")
  await verifyDirections()
  await reset()
  await tap("#tiles");await shot("map")
  assert.equal(await $("#tiles").getAttribute("aria-pressed"),"true")
  assert.equal(await $(".plate.piled").count(),0)
  assert(await $('[data-links="related"] path').count()>0,"missing visible or off-screen threads")
  await tap("#zoom");await shot("overview")
  assert.equal(await $(".plate:not(.departing)").count(),129)
  const graph=await page.evaluate(()=>{
    const list=JSON.parse(document.getElementById("library").textContent)
    list.forEach((r,id)=>r.id=id)
    const {points,edges,links}=articleMap(list)
    const q=[0],seen=new Set(q)
    for(const id of q)for(const [p] of links.get(id))if(!seen.has(p)){seen.add(p);q.push(p)}
    const list2=[...points.values()]
    for(let i=1;i<list2.length;i++)for(let j=0;j<i;j++){
      const a=list2[i],b=list2[j]
      if(Math.abs(a.x-b.x)<.92 && Math.abs(a.y-b.y)<.92)throw Error("overlapping photos on map")
    }
    return [points.size,edges.length,seen.size]
  })
  assert.equal(graph[2],129)
  result.map=graph
  const overviewEdges=await $('[data-links="related"] path').count()
  assert.equal(overviewEdges,graph[1],"edge drawing differs from the walk graph")
  await tap("#zoom");await wait()
  const old=await $(sel).getAttribute("data-id")
  await tap("#walk")
  await pause(7280)
  assert.notEqual(await $(sel).getAttribute("data-id"),old,"walk did not progress")
  await shot("walk")
  await wheel(pointer,0,-100)
  assert.equal(await $("#walk").getAttribute("aria-pressed"),"false","walk did not yield to user")
  await tap("#tiles");await reset()
  await tap("#theme");await shot("dark");await tap("#theme")
  const after=await sample(instance,"after",true)
  const rest=await idle(instance,2600)
  result.atlas={mem,after,rest}
  const reader=$("#preview .reader")
  if(mobile){
    assert.equal((await reader.boundingBox()).width,74)
  }else{
    result.reader=[]
    const original=page.viewportSize()
    // 1913 x 909 screenshot at 125% scaling, then the same screen fullscreen.
    // Also cover unscaled desktop and the two sides of the former breakpoint.
    const views=[[1530,727,1.25,"window"],[1530,864,1.25,"full"],
      [1530,820],[1530,821],[1913,909],[1913,1080],[1440,1000]]
    try{
      for(const [width,height,dpr=1,name] of views){
        await page.setViewportSize({width,height})
        await cdp.send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:dpr,mobile:false})
        await wait()
        const bounds=await reader.boundingBox()
        const link=await $("#article .read").boundingBox()
        const free=height-bounds.y-bounds.height
        result.reader.push({width,height,dpr,size:bounds.width,bottomGap:free,linkGap:bounds.y-link.y-link.height})
        if(name){
          // page.screenshot re-applies the context scale factor. Capture
          // the actual emulated surface and verify the PNG dimensions.
          const {data}=await cdp.send("Page.captureScreenshot",{format:"png",fromSurface:true})
          const png=Buffer.from(data,"base64")
          await writeFile(join(output,"atlas-reader-"+name+"-desktop.png"),png)
          assert(Math.abs(png.readUInt32BE(16)-width*dpr)<1)
          assert(Math.abs(png.readUInt32BE(20)-height*dpr)<1)
        }
        await noPageOverflow(page)
      }
      for(const r of result.reader){
        assert(Math.abs(r.size-240)<1&&r.bottomGap>=0&&r.linkGap>=0,JSON.stringify(r))
      }
      result.checks.push("window and fullscreen reader size, clear of article and viewport edges")
    }finally{
      await page.setViewportSize(original)
    }
  }
  result.checks.push("spread pan to a fully readable top frame, reveal clipped frame on tap, manual stacking and peeling, three-axis projection and continuous snap, connected flat map and interruptible walk, toggle selection, gray links, direction coverage and jump, article inertia and return, pivot rails at common origin, promote tabs, zoom hysteresis, trackpad scroll, wheel zoom, axis slice to depth, cancel and pull out individual slices, filters, article preview, idle telemetry")
  if(mobile)result.checks.push("two-pointer touchscreen pinch, touch axis drag")
}
