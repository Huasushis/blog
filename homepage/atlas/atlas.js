(() => {
"use strict"
const $ = id => document.getElementById(id)
const make = (tag, text, css) => {
  const el = document.createElement(tag)
  if (text != null) el.textContent = text
  if (css) el.className = css
  return el
}
function button(text, action, title) {
  const el = make("button", text)
  el.type = "button"
  if (title) el.title = el.ariaLabel = title
  if (action) el.onclick = action
  return el
}
const rows = JSON.parse($("library").textContent)
const DAY = 86400000
const day = v => Date.parse(v + "T00:00:00Z") / DAY
const date = t => new Date(Math.round(t) * DAY).toISOString().slice(0,10)
const names = {month:"月份",size:"篇幅",kind:"分类",time:"时间",section:"分区"}
const keys = Object.keys(names)
const labels = {month:"有文章的月份",size:"正文字符数 · 对数刻度",kind:"原分类",time:"发表日期",section:"分区"}
const mobile = () => matchMedia("(max-width:700px)").matches
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
const point = (el, x, y) => { el.style.left = x + "px"; el.style.top = y + "px" }
const board = $("board"), plane = $("plane"), tiles = $("tiles"), pick = $("pick")
const unique = a => [...new Set(a)]
rows.forEach((r,id) => {
  r.id = id
  r.time = day(r.date)
  r.month = r.date.slice(0,7)
  r.search = [r.title,r.kind,r.section,r.date,...r.tags].join(" ").toLowerCase()
})
const tags = unique(rows.flatMap(r=>r.tags))
const domains = {}
for (const k of ["kind","section","month"]) {
  domains[k] = unique(rows.map(r => r[k]))
  if(k === "month") domains[k].sort()
}
const model = {
  x:"month", y:"size", view:"plot", selected:rows.find(r=>r.title.includes("省选游记"))?.id ?? 0,
  zoom:1, ox:null, oy:null, filters:{}, history:[]
}
let matching = [], scales = {}, groups = [], pile = [], activeTile
let pending = null, drag = null, frame = 0
function fit() {model.zoom = 1; model.ox = model.oy = null}
function refresh(reset=true) {
  if(reset) fit()
  pending = null
  $("pin").classList.remove("hot")
  hint("")
  const terms = $("seek").value.toLowerCase().trim().split(/\s+/).filter(Boolean)
  matching = rows.filter(r => terms.every(w => r.search.includes(w)) &&
    Object.entries(model.filters).every(([k,v]) => k === "tag" ? v.every(t=>r.tags.includes(t)) :
      domains[k] ? v.includes(r[k]) : r[k] >= v[0] && r[k] <= v[1]))
  if (!matching.some(r=>r.id===model.selected)) model.selected = matching[0]?.id ?? -1
  model.history = model.history.filter(i=>matching.includes(rows[i]))
  const active = $("active")
  active.replaceChildren()
  for (const [k,vals] of Object.entries(model.filters)) {
    const pieces = domains[k] || k==="tag" ? vals : [vals.map(v=>format(k,v)).join(" – ")]
    for(const v of pieces) {
      const title = (k==="tag"?"#":names[k]+" · ")+v
      const b = button(title+"  ×",()=> {
        if(pieces === vals && vals.length>1) model.filters[k] = vals.filter(item=>item!==v)
        else delete model.filters[k]
        refresh()
      },"移除 "+title)
      active.append(b)
    }
  }
  active.hidden = !active.childElementCount
  if(!active.hidden) active.append(button("清空",()=>{model.filters={};refresh()}))
  $("count").textContent = matching.length + " / " + rows.length + " 篇"
  draw()
}
function format(k,v,short=false) {
  if(k==="month") return short ? v.slice(2).replace("-", ".") : v
  if(k==="time") return short ? date(v).slice(2,7).replace("-", ".") : date(v)
  if(k==="size") return short ? v>=1000 ? (v/1000)+"k" : String(v) : v+" 字"
  return v
}
function hint(text, canPin=false) {
  $("hint").hidden = !text
  $("hint").textContent = text
  $("hint").role = canPin ? "button" : "status"
  $("hint").tabIndex = canPin ? 0 : -1
}
function dialog(title) {
  pick.replaceChildren()
  $("pickerTitle").textContent = title
  if (!$("picker").open) $("picker").showModal()
  $("picker").scrollTop = 0
}
function close() {$("picker").close()}
$("close").onclick = close
$("picker").onclick = e => {
  if (e.target !== $("picker")) return
  const b = e.target.getBoundingClientRect()
  if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) close()
}
$("how").onclick = () => {
  dialog("怎样读图")
  for (const [k,v] of [
    ["换轴","把维度按钮拖到上方或左侧的轴。点有 X 或 Y 的按钮也能换轴。月份只列有文章的月份，时间按日期等距排列。篇幅按正文非空白字符数取对数。"],
    ["筛选","点刻度可筛选。沿轴拖出一段，再把选区拖到左上滑轮，或点滑轮固定。筛选里也能选多个分类、标签和精确日期。换轴后条件仍保留。"],
    ["找文章","数字代表叠放的文章数。点同一摞可轮换，预览上方的箭头能翻页。拖动空白处平移，双击放大，按 + 或 − 缩放。"],
    ["近邻","用标题和正文前 9000 个字符的词频、原标签和分类计算余弦相似度。中心是当前文章，正上方开始按相似度顺时针排列，位置随屏幕宽高调整。只列当前筛选中相近的几篇。"]
  ]) pick.append(make("h3",k),make("p",v))
}
function chooseAxis(dir,k) {
  if(model[dir]!==k) {
    const other = dir==="x"?"y":"x"
    if(model[other]===k) model[other]=model[dir]
    model[dir]=k
  }
  model.view="plot"
  close(); refresh()
}
function chooseDimension(k) {
  const dir = model.x === k ? "x" : model.y === k ? "y" : ""
  if(dir) {
    dialog((dir==="x"?"横轴 X":"纵轴 Y")+" · "+names[k])
    keys.forEach(field=>{
      const b=button(names[field],()=>chooseAxis(dir,field),labels[field])
      b.setAttribute("aria-pressed",field===k)
      pick.append(b)
    })
    pick.append(make("p",labels[k]))
  } else {
    dialog(names[k]+" · "+labels[k])
    pick.append(button("用作横轴 X",()=>chooseAxis("x",k)),button("用作纵轴 Y",()=>chooseAxis("y",k)))
  }
  pick.append(button("筛选"+names[k],()=>filterDialog(k)))
}
function filterDialog(first="kind") {
  dialog("筛选")
  const staged = JSON.parse(JSON.stringify(model.filters))
  const apply = button("应用",()=>{model.filters=staged;close();refresh()})
  apply.className="primary"
  const options = make("div")
  pick.append(apply,button("清空",()=>{model.filters={};close();refresh()}),options)
  for(const k of unique([first,"kind","section","time","month","size","tag"])) {
    options.append(make("h3",k==="tag"?"标签 · 同时包含":names[k]))
    if(domains[k] || k==="tag") {
      const list = make("div")
      const fill = (q="") => {
        list.replaceChildren()
        const values = k==="tag" ? tags.filter(t=>t.toLowerCase().includes(q.toLowerCase())) : domains[k]
        for(const v of values) {
          const b=button(v,()=>{
            const set = new Set(staged[k])
            if(set.has(v)) set.delete(v); else set.add(v)
            if(set.size) staged[k]=[...set]; else delete staged[k]
            b.setAttribute("aria-pressed",set.has(v))
          })
          b.setAttribute("aria-pressed",staged[k]?.includes(v) || false)
          list.append(b)
        }
      }
      if(k==="tag") {
        const field=make("input")
        field.type="search";field.placeholder="筛选标签";field.ariaLabel="筛选标签"
        field.oninput=()=>fill(field.value); options.append(field)
      }
      fill();options.append(list)
    } else {
      const fmt = v => k==="time" ? date(v) : v
      const ext = [Math.min(...rows.map(r=>r[k])), Math.max(...rows.map(r=>r[k]))]
      const pair=make("label")
      const inputs = ext.map((v,i)=>{
        const a=make("input")
        a.type=k==="time"?"date":"number"; a.value=fmt(staged[k]?.[i]??v)
        a.ariaLabel=names[k]+(i?"上限":"下限")
        a.onchange=()=>{
          const vals = inputs.map((el,n)=>el.value===""?ext[n]:k==="time"?day(el.value):Number(el.value))
          staged[k] = vals.sort((a,b)=>a-b)
        }
        return a
      })
      pair.append(inputs[0],"—",inputs[1]);options.append(pair)
    }
  }
  pick.append(button("应用",apply.onclick))
}
$("filters").onclick=()=>filterDialog()
$("flip").onclick=()=>chooseAxis("x",model.y)
$("pin").onclick=()=>pending?pin():filterDialog()
function controls() {
  const near=model.view==="near"
  board.classList.toggle("lens",near)
  document.querySelectorAll("[data-view]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.view===model.view))
  $("zoom").hidden=near; $("back").hidden=!near || !model.history.length
  $("flip").hidden=near
  $("dims").replaceChildren()
  if(near) {
    $("dims").append(make("b","相似文章"),make("span",mobile()?"":" · 正文、分类与标签"))
  } else {
    for(const k of unique([model.x,model.y,...keys])) {
      const axis = k===model.x?"X":k===model.y?"Y":""
      const b=button(names[k],()=>chooseDimension(k),axis? "更换"+(axis==="X"?"横":"纵")+"轴 · "+names[k] : "使用"+names[k]+"维度")
      b.dataset.dim=k; b.setAttribute("aria-pressed",!!axis)
      if(axis) b.prepend(make("b",axis))
      $("dims").append(b)
    }
  }
  $("axisInfo").textContent = near ? "按内容相近程度" : (model.x==="month" || model.y==="month" ? "活跃月份" : "") +
    ((model.x==="size" || model.y==="size") ? (model.x==="month" || model.y==="month" ? " · " : "")+"篇幅取对数" : "")
}
function changeView(v) {
  if(v==="plot" && model.view==="near") fit()
  model.view = v
  model.history=[]
  refresh(false)
}
document.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>changeView(b.dataset.view))
$("back").onclick=()=>{model.selected=model.history.pop();draw()}
$("seek").oninput=()=>refresh()
$("reset").onclick=()=>{
  $("seek").value=""
  Object.assign(model,{filters:{},x:"month",y:"size",selected:rows.find(r=>r.title.includes("省选游记"))?.id??0})
  fit();changeView("plot")
}
function art(r,small=false) {
  if (!r.cover) return make("span", r.kind, "no-image")
  const el=make("img");el.src=small?r.thumb:r.cover;el.alt="";el.draggable=false
  if (!small) el.className="hero"
  return el
}
function step(offset) {
  const list = pile.length>1 ? pile : matching
  const i=list.indexOf(rows[model.selected])
  if (list.length) select(list[(i+offset+list.length)%list.length])
}
$("prev").onclick=()=>step(-1)
$("next").onclick=()=>step(1)
function select(r) {
  if(model.view==="near" && model.selected!==r.id) {
    model.history.push(model.selected)
    if(model.history.length>60) model.history.shift()
  }
  model.selected=r.id
  if(model.view==="plot") {
    const group=groups.find(g=>g.items.includes(r))
    if(!group) fit()
  }
  draw()
}
function preview() {
  const r=rows[model.selected], panel=$("article")
  const list=pile.length>1 ? pile : matching
  $("ordinal").textContent=r? (pile.length>1?"同格 ":"")+(list.indexOf(r)+1)+" / "+list.length:""
  $("prev").disabled=$("next").disabled=list.length<2
  if(panel.dataset.id===String(model.selected)) return
  panel.dataset.id=model.selected
  panel.replaceChildren()
  if(!r) return
  const a=make("a")
  a.href=r.url
  if (r.cover) a.append(art(r))
  a.append(make("div",r.date+" · "+r.kind+" · "+r.size.toLocaleString("en-US")+" 字","info"),make("h2",r.title))
  const tags=make("div",null,"tags")
  for (const t of r.tags.slice(0,5)) tags.append(button("#"+t,()=>{
    model.filters.tag=unique([...(model.filters.tag||[]),t]);refresh()
  }))
  const more=make("a","阅读全文 ↗","read")
  more.href=r.url
  panel.append(a,make("p",r.excerpt),tags,more)
}

// Map values to exact anchors. Binning changes only the position of the thumbnail.
// The two pulley cords always meet the original values on the rulers.
function scale(dir) {
  const k=model[dir], horiz=dir==="x", len=horiz?plane.clientWidth:plane.clientHeight
  const rail=$("r"+dir), list=domains[k]
  const extent=matching.length?matching:rows
  const values=list?.filter(v=>extent.some(r=>r[k]===v))
  // A category always gets its own lane. Pan narrow screens instead of
  // silently pooling adjacent months, which destroys the meaning of the axes.
  const minLane = horiz ? (mobile()?60:63) : (mobile()?46:56)
  const capacity = Math.max(1, Math.floor(len/minLane))
  const base = list ? Math.max(1, values.length/capacity) : 1
  const zoom = model.zoom * base
  const cellMin=mobile()?(horiz?59:55):(horiz?74:66)
  const cells=list?Math.min(list.length, Math.max(1,Math.floor(len/cellMin))):Math.max(1,Math.floor(len/cellMin))
  const bins=list?values.length:Math.round(zoom*cells)
  let lo,hi,ticks
  const log=k==="size"
  const lin = v=>log?Math.log(Math.max(v,1)):v
  const inv = v=>log?Math.round(Math.exp(v)):Math.round(v)
  if (list) {
    lo=0;hi=values.length;ticks=values
  } else {
    lo=Math.min(...extent.map(r=>lin(r[k])))
    hi=Math.max(...extent.map(r=>lin(r[k])))
    if(hi===lo) {lo-=log?.5:1;hi+=log?.5:1}
    if(log) {
      const all=[1,2,5,10,20,50,100,200,500,1000,2000,5000,10000,20000,50000,100000,200000,500000]
      ticks=all.filter(t=>lin(t)>=lo && lin(t)<=hi)
    } else {
      const step=Math.max(1,Math.ceil((hi-lo)/Math.max(2,len*zoom/100)))
      ticks=[]
      for (let v=lo;v<=hi;v+=step) ticks.push(v)
    }
  }
  const edge = list ? 0 : .5 / cells
  const norm = v=>list?(values.indexOf(v)+.5)/hi : edge+(1-2*edge)*(lin(v)-lo)/(hi-lo)
  const selected=rows[model.selected]
  const start=selected && list ? (Math.floor(norm(selected[k])*values.length)-Math.floor(capacity/2))/capacity : 0
  const offset=clamp(model["o"+dir]??start,0,zoom-1)
  model["o"+dir]=offset
  const project = v=> (norm(v)*zoom-offset)*len
  const unproject = px=>{
    const u = clamp((px/len+offset)/zoom,0,1)
    return list ? values[clamp(Math.floor(u*hi),0,hi-1)] : inv(lo+clamp((u-edge)/(1-2*edge),0,1)*(hi-lo))
  }
  const bin = v=>clamp(Math.floor(norm(v)*bins),0,bins-1)
  const center = b=>len*(zoom*(b+.5)/bins-offset)
  const bw = len*zoom/bins
  const st = {dir,k,len,base,zoom,list:values,lo,hi,project,unproject,bin,center,bw,rail}
  rail.replaceChildren()
  let prev=-100
  for (const t of ticks) {
    const px=project(t)
    const gap=horiz?(k==="time"?72:mobile()?46:53):mobile()?35:39
    if(px<(horiz?15:10) || px>len-(horiz?15:10) || px-prev<gap) continue
    prev=px
    const rule=make("i",null,horiz?"vertical":"horizontal")
    rule.style[horiz?"left":"top"]=px+"px";$("mesh").append(rule)
    const label= k==="time" && hi-lo < 200 ? date(t).slice(5) : format(k,t,true)
    const b=button(null,()=>quick(st,t), "筛选 "+format(k,t))
    b.append(make("span",label))
    b.dataset.tick=String(t)
    b.style[horiz?"left":"top"]=clamp(px,horiz?22:14,len-(horiz?22:14))+"px"
    if(horiz) b.style.width=Math.min(gap,bw+8)+"px"
    b.setAttribute("aria-pressed",model.filters[k]?.includes(t) || false)
    rail.append(b)
  }
  return st
}
function quick(s,v) {
  if(s.list) {
    model.filters[s.k]=[v]
  } else {
    const x=s.project(v)
    model.filters[s.k]=[s.unproject(x-s.bw/2),s.unproject(x+s.bw/2)]
  }
  refresh()
}
function stud(s,v) {
  const d=make("i",null,"stud")
  d.style[s.dir==="x"?"left":"top"]=clamp(s.project(v),6,s.len-6)+"px"
  s.rail.append(d)
}
function drawTile(g,w,caption,reason) {
  const current=g.items.some(r=>r.id===model.selected)
  const r=current ? rows[model.selected] : g.items[0]
  const label=r.title+" · "+r.date+(g.items.length>1?" · 同格 "+g.items.length+" 篇":"")
  const b=button(null,()=>{
    if(current && g.items.length>1) step(1)
    else if(current && model.view==="near") changeView("plot")
    else select(r)
  })
  b.ariaLabel=label;b.className="tile";b.dataset.id=r.id
  b.setAttribute("aria-pressed",current)
  if(current) {b.dataset.current="";activeTile=b;pile=g.items}
  b.append(art(r,true))
  if(g.items.length>1) b.append(make("span",g.items.length,"pile"))
  if(caption) {
    const cap=make("span",caption,"caption")
    if(reason) cap.append(make("small",reason))
    b.append(cap)
  }
  b.style.width=w+"px"
  point(b,g.x,g.y)
  b.onmouseenter=b.onfocus=()=>{ if(!drag&&!pending) hint(label) }
  b.onmouseleave=b.onblur=()=>{if(!drag&&!pending)hint("")}
  g.el=b;g.w=w;tiles.append(b)
}
function svg(name,props,css="") {
  const e=document.createElementNS("http://www.w3.org/2000/svg",name)
  for(const [k,v] of Object.entries(props)) e.setAttribute(k,v)
  if(css) e.setAttribute("class",css)
  $("threads").append(e)
}
function pulley(x,y) {
  svg("circle",{cx:x,cy:y,r:5.5},"wheel")
  svg("circle",{cx:x,cy:y,r:1.85},"dot")
}
function threads(moved,x,y) {
  $("threads").replaceChildren()
  const cur=groups.find(g=>g.el===activeTile)
  if(!cur) return
  const r=rows[model.selected]
  const pos=g=>g===moved ? [x,y]:[g.x,g.y]
  const [cx,cy]=pos(cur)
  if(model.view==="near") {
    for (const g of groups.slice(1)) {
      const [tx,ty]=pos(g)
      const far=Math.hypot(tx-cx,ty-cy)
      svg("path",{d:"M"+cx+" "+cy+" Q"+(tx+cx)/2+" "+((ty+cy)/2+Math.max(0,46-far*.12))+" "+tx+" "+ty,
        opacity:Math.min(1,.52+g.score)},"thread")
    }
    return
  }
  const ax=scales.x.project(r[model.x]),ay=scales.y.project(r[model.y])
  const top=cy-cur.w/3-5, left=cx-cur.w/2-5
  const sag=moved?0:Math.min(14,Math.max(0,(left-14)*.12))
  svg("path",{d:"M"+ax+" 0 Q"+((cx+ax)/2+Math.min(sag,top*.14))+" "+top/2+" "+cx+" "+top+
    " M0 "+ay+" Q"+left/2+" "+((ay+cy)/2+sag)+" "+left+" "+cy})
  pulley(cx,top);pulley(left,cy)
}
function plot() {
  scales={x:scale("x"),y:scale("y")}
  const {x,y}=scales
  const spots=new Map()
  for(const r of matching) {
    const bx=x.bin(r[x.k]), by=y.bin(r[y.k]), key=bx+"-"+by
    const cx=x.center(bx),cy=y.center(by)
    if(cx<0 || cx>x.len || cy<0 || cy>y.len) continue
    if(!spots.has(key)) spots.set(key,{x:cx,y:cy,items:[]})
    spots.get(key).items.push(r)
  }
  groups=Array.from(spots.values())
  const w=Math.min(mobile()?80:138, x.bw-(mobile()?10:14), (y.bw-(mobile()?11:16))*1.5)
  const sparse=matching.length<=12 && x.bw>126 && y.bw>w*.67+42
  for(const g of groups) {
    if(g.items.length>1&&!g.items[0].cover) g.items.sort((a,b)=>Number(!!b.cover)-Number(!!a.cover))
    drawTile(g,w,sparse&&g.items.length===1?g.items[0].title:"")
  }
  if (x.base>1 || y.base>1) $("axisInfo").textContent=x.base>1 ? "↔ 拖动查看" : "↕ 拖动查看"
  if(activeTile) {
    const r=rows[model.selected]
    stud(x,r[x.k]);stud(y,r[y.k]);threads()
  }
  $("fit").textContent=Math.round(model.zoom*100)+"%"
  $("out").disabled=model.zoom<=1
  $("in").disabled=model.zoom>=12
}
function near() {
  const r=rows[model.selected]
  if(!r) return
  const W=plane.clientWidth,H=plane.clientHeight
  const small=mobile(), count=small?6:Math.min(10,Math.max(6,Math.floor(W/103)))
  const matches=r.near.filter(([i])=>matching.includes(rows[i])).slice(0,count)
  const cx=W/2, cy=H/2-(small?12:18)
  const w=Math.min(small?72:125,W/(small?4.4:6.4),H/(small?4.5:4.8))
  const root={x:cx,y:cy,items:[r]}
  groups=[root]
  drawTile(root,w*1.2,r.title)
  // Stable angular order around the selected article, with bounded radial distances.
  const best=matches[0]?.[1]||1
  for(let i=0;i<matches.length;i++) {
    const [j,score,reason]=matches[i]
    const t=-Math.PI/2+2*Math.PI*i/matches.length
    const d=1-.16*score/best
    const g={items:[rows[j]],x:cx+(W/2-w*.77)*Math.cos(t)*d,y:cy+(H/2-w/3-(small?26:37))*Math.sin(t)*d,score}
    groups.push(g)
    drawTile(g,w,rows[j].title,reason)
  }
  threads()
}
function draw() {
  const focused=document.activeElement?.closest(".tile")?.dataset.id
  if(!pending) hint("")
  controls()
  for(const id of ["tiles","threads","mesh","rx","ry"]) $(id).replaceChildren()
  pile=[];activeTile=null;groups=[]
  if(model.view==="plot") plot();else near()
  const empty=!matching.length
  $("notice").hidden=groups.length>0
  $("notice").textContent=empty?"没有匹配的文章": "这里没有文章 · 点百分比回到全图"
  if(model.view==="near" && groups.length===1) $("axisInfo").textContent="当前范围内没有近邻"
  preview()
  if(focused) (tiles.querySelector('[data-id="'+focused+'"]')||activeTile)?.focus({preventScroll:true})
}
function zoomBy(factor,x=.5,y=.5) {
  if(model.view!=="plot") return
  const z=clamp(model.zoom*factor,1,12)
  model.ox=clamp((model.ox+x)*z/model.zoom-x,0,z*scales.x.base-1)
  model.oy=clamp((model.oy+y)*z/model.zoom-y,0,z*scales.y.base-1)
  model.zoom=z
  draw()
}
$("in").onclick=()=>zoomBy(1.6)
$("out").onclick=()=>zoomBy(1/1.6)
$("fit").onclick=()=>{fit();draw()}
plane.ondblclick=e=>{
  if(!e.target.closest(".tile")) {
    const b=plane.getBoundingClientRect()
    zoomBy(1.8,(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height)
  }
}
plane.addEventListener("wheel",e=>{
  if(model.view==="plot" && e.altKey) {
    e.preventDefault()
    const b=plane.getBoundingClientRect()
    zoomBy(e.deltaY<0?1.15:1/1.15,(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height)
  }
},{passive:false})

function inside(el,e,pad=0) {
  const b=el.getBoundingClientRect()
  return e.clientX>=b.left-pad && e.clientX<=b.right+pad && e.clientY>=b.top-pad && e.clientY<=b.bottom+pad
}
function along(s,e) {
  const b=s.rail.getBoundingClientRect()
  return s.dir==="x"?e.clientX-b.left:e.clientY-b.top
}
function pin() {
  if(!pending) return
  const {k,values}=pending
  model.filters[k]=values
  refresh()
}
function mark(s,a,b) {
  const lo=Math.min(a,b), hi=Math.max(a,b)
  const start=s.unproject(lo),end=s.unproject(hi)
  const values=s.list?s.list.slice(s.list.indexOf(start),s.list.indexOf(end)+1):[start,end]
  pending={k:s.k,values}
  const text=format(s.k,start)+(start===end?"":" 至 "+format(s.k,end))
  const selected=matching.filter(r=>s.list?values.includes(r[s.k]):r[s.k]>=start&&r[s.k]<=end)
  for(const g of groups) g.el.style.opacity=g.items.some(r=>selected.includes(r))?1:.19
  const band=make("i",null,"band")
  const horizontal=s.dir==="x"
  band.style[horizontal?"left":"top"]=Math.max(0,lo-3)+"px"
  band.style[horizontal?"width":"height"]=Math.max(7,hi-lo+6)+"px"
  s.rail.querySelector(".band")?.remove()
  s.rail.append(band)
  $("pin").classList.add("hot")
  hint(text+" · "+selected.length+" 篇　↖ 固定",true)
}
function unmark() {
  pending=null
  $("pin").classList.remove("hot")
  document.querySelectorAll(".band").forEach(el=>el.remove())
  for(const g of groups) g.el.style.opacity=""
  hint("")
}
function dragStart(e) {
  if(drag || e.button!==0 || !e.isPrimary || $("picker").open) return
  const el=e.target.closest("[data-dim],.tile,.rail,#plane,#hint")
  if(!el || (el===$("hint")&&!pending)) return
  const type=el.dataset.dim?"dim":el.classList.contains("tile")?"tile":el.dataset.dir?"rail":el===$("hint")?"pin":"pan"
  if(type==="pan"&&model.view!=="plot") return
  const d={type,el,id:e.pointerId,sx:e.clientX,sy:e.clientY,ox:model.ox,oy:model.oy}
  if(type==="rail") {
    d.s=scales[el.dataset.dir]
    d.from=along(d.s,e)
    d.tick=e.target.closest("[data-tick]")?.dataset.tick
    if (pending && e.target.closest(".band")) d.type="pin"
  }
  if(type==="tile") d.g=groups.find(g=>g.el===el)
  drag=d
}
let blockClick=false
document.addEventListener("click",e=>{
  if(blockClick&&e.detail) {e.preventDefault();e.stopImmediatePropagation();blockClick=false}
},true)
function move(e) {
  const d=drag
  if(!d || e.pointerId!==d.id) return
  const dx=e.clientX-d.sx,dy=e.clientY-d.sy
  if(!d.started) {
    if(Math.hypot(dx,dy)<5) return
    d.started=true
    document.body.setPointerCapture(d.id)
    if(d.type!=="pin") unmark()
    if(d.type==="rail") mark(d.s,d.from,d.from)
    if(d.type==="pan") plane.classList.add("dragging")
    if(d.type==="tile" && d.el!==activeTile && model.view==="plot") {
      model.selected=d.g.items[0].id
      draw()
      d.g=groups.find(g=>g.el===activeTile)
      d.el=activeTile
    }
  }
  if(d.type==="dim"||d.type==="pin") {
    if(!d.ghost) {
      d.ghost=make("div",d.type==="dim"?names[d.el.dataset.dim]:"固定选区","atlas-drag")
      document.body.append(d.ghost)
    }
    point(d.ghost,e.clientX+10,e.clientY+10)
    if(d.type==="dim") {
      for(const dir of ["x","y"]) $("r"+dir).classList.toggle("hot",inside($("r"+dir),e,10))
    }
  } else if(d.type==="rail") {
    if(inside(d.el,e,2) && !inside($("pin"),e,2)) mark(d.s,d.from,along(d.s,e))
  } else if(d.type==="tile") {
    const x=clamp(d.g.x+dx,d.g.w/2+4,plane.clientWidth-d.g.w/2-4)
    const y=clamp(d.g.y+dy,d.g.w/3+4,plane.clientHeight-d.g.w/3-4)
    d.el.style.zIndex=8;point(d.el,x,y);threads(d.g,x,y)
  } else if(d.type==="pan") {
    if(scales.x.zoom===1&&scales.y.zoom===1){hint("双击放大后可平移");return}
    model.ox=clamp(d.ox-dx/plane.clientWidth,0,scales.x.zoom-1)
    model.oy=clamp(d.oy-dy/plane.clientHeight,0,scales.y.zoom-1)
    if(!frame) frame=requestAnimationFrame(()=>{frame=0;draw()})
  }
}
function release(e) {
  const d=drag
  if(!d || e.pointerId!==d.id) return
  drag=null
  if(!d.started) return
  if(document.body.hasPointerCapture(d.id)) document.body.releasePointerCapture(d.id)
  blockClick=true
  setTimeout(()=>{blockClick=false},120)
  d.ghost?.remove()
  plane.classList.remove("dragging")
  $("rx").classList.remove("hot");$("ry").classList.remove("hot")
  if(e.type==="pointercancel") {unmark();draw();return}
  if(d.type==="dim") {
    for(const dir of ["x","y"]) if(inside($("r"+dir),e,10)) {chooseAxis(dir,d.el.dataset.dim);break}
  } else if(d.type==="rail"||d.type==="pin") {
    if(inside($("pin"),e,12)) {
      if(d.type==="rail" && d.tick!=null && d.s.list) pending={k:d.s.k,values:[d.tick]}
      pin()
    }
  } else if(d.type==="tile") {
    d.el.style.zIndex=""
    const rect=d.el.getBoundingClientRect(),bounds=plane.getBoundingClientRect()
    const x=rect.left-bounds.left+rect.width/2,y=rect.top-bounds.top+rect.height/2
    const start=performance.now()
    const reduce=matchMedia("(prefers-reduced-motion: reduce)").matches
    function snap(now) {
      if(drag || !d.el.isConnected) {if(d.el.isConnected) {point(d.el,d.g.x,d.g.y);threads()}return}
      const t=reduce?1:Math.min(1,(now-start)/320)
      const f=(1-t)**3*Math.cos(7*t)
      const tx=d.g.x+(x-d.g.x)*f,ty=d.g.y+(y-d.g.y)*f
      point(d.el,tx,ty);threads(d.g,tx,ty)
      if(t<1) requestAnimationFrame(snap)
      else threads()
    }
    requestAnimationFrame(snap)
  } else hint("")
}
$("hint").onclick=pin
$("hint").onkeydown=e=>{if(["Enter"," "].includes(e.key)) pin()}
document.addEventListener("pointerdown",dragStart)
document.addEventListener("pointermove",move)
document.addEventListener("pointerup",release)
document.addEventListener("pointercancel",release)
document.addEventListener("keydown",e=>{
  if($("picker").open || e.ctrlKey || e.altKey || e.metaKey) return
  if(e.key==="Escape") {unmark();return}
  if(e.target.closest("input")) return
  if(e.key==="/"){e.preventDefault();e.stopImmediatePropagation();$("seek").focus();return}
  if(["=","+","-"].includes(e.key)){e.preventDefault();zoomBy(e.key==="-"?1/1.6:1.6)}
  if(e.target!==plane || model.view==="near" || !e.key.startsWith("Arrow")) return
  e.preventDefault()
  const dir=["ArrowLeft","ArrowRight"].includes(e.key)?"ox":"oy"
  const sign=["ArrowLeft","ArrowUp"].includes(e.key)?-1:1
  model[dir]=clamp(model[dir]+sign*.16,0,scales[dir[1]].zoom-1);draw()
},true)
let previous=""
new ResizeObserver(()=>{
  const next=plane.clientWidth+"x"+plane.clientHeight
  if(next!==previous) { previous=next; if(!drag){unmark();if(model.zoom===1) fit(); draw()} }
}).observe(plane)
if(location.hash==="#near") model.view="near"
refresh()
})()
