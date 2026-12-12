// The two front axes define a projection. Depth slices filter its input,
// never its coordinate system. All scales and group boundaries use the full corpus.
(() => {
"use strict"
const $=id=>document.getElementById(id)
const stage=$("stage"), svg=$("axes"), photos=$("photos"), pick=$("pick")
const rows=JSON.parse($("library").textContent)
const make=(tag,txt,cls)=>{
  const el=document.createElement(tag)
  if(txt!=null)el.textContent=txt
  if(cls)el.className=cls
  return el
}
function button(txt,action,label) {
  const el=make("button",txt)
  el.type="button"
  if(action) el.onclick=action
  if(label) el.title=el.ariaLabel=label
  return el
}
const uniq=a=>[...new Set(a)]
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const mix=(a,b,k)=>a+(b-a)*k
const mid=(a,b)=>({x:(a.x+b.x)*.5,y:(a.y+b.y)*.5})
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const HALF=Math.PI/2
const reduce=matchMedia("(prefers-reduced-motion: reduce)")
const day=t=>Date.parse(t+"T00:00:00Z")/86400000
const iso=n=>new Date(Math.round(n)*86400000).toISOString().slice(0,10)
const px=n=>n.toFixed(2)+"px"
const names={time:"时间",size:"篇幅",kind:"分类",section:"分区",tag:"标签"}
const colors={time:"berry",size:"gold",kind:"blue",section:"lilac",tag:"green"}
const ink=k=>"var(--"+colors[k]+")"
const esc=v=>String(v).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;")
const tags=uniq(rows.flatMap(r=>r.tags)).sort((a,b)=>a.localeCompare(b,"zh"))
const order=(preferred,all)=>uniq([...preferred.filter(t=>all.includes(t)),...all])
const lists={
 kind:order(["游记","总结","题解","随笔","笔记"],rows.map(r=>r.kind)),
 section:order(["高中归档","文章","Muse"],rows.map(r=>r.section)),
 tag:[...tags,"未标注"]
}
rows.forEach((r,id)=>{
  r.id=id
  r.time=day(r.date)
  r.tag=r.tags[0]||"未标注"
  r.lookup=[r.title,r.date,r.kind,r.section,...r.tags].join(" ").toLowerCase()
  r.v={time:r.time,size:r.size,kind:lists.kind.indexOf(r.kind),
       section:lists.section.indexOf(r.section),tag:lists.tag.indexOf(r.tag)}
})
const initial=rows.find(r=>r.title.includes("省选游记")) || rows[0]
const bounds=Object.fromEntries(Object.keys(names).map(k=>{
  const a=rows.map(r=>r.v[k])
  return [k,lists[k]?[0,lists[k].length-1]:[Math.min(...a),Math.max(...a)]]
}))
const format=(k,n)=>lists[k]?lists[k][n]??"":k==="time"?iso(n):Math.round(n)+" 字"
const side=d=>d==="x"?"y":"x"
const dirs=["x","y"]
let W,H,mobile,O,tab,axes={},zoom,level,chosen,rowsInView=[],filters={},pending=null
let lastViewed=-1,active=[],grab=null,swipe=null,focusItem=null,dragPhoto=null
const stacks={},fields={},nodes=new Map()
let raf=0,dirty=false,previous=0,lastTurn=null
function current(d){return stacks[d][0]}
function mainLength(d,count=stacks[d].length) {
  const space=(d==="x"?W-O.x:H-O.y)-(mobile?9:27)
  return space-tab*(count-1)
}
function parked(d) {
  return {...O,angle:d==="x"?0:HALF,length:mainLength(d)}
}
function axis(d) {
  const key=current(d),raw=fields[key].float||parked(d)
  return {...raw,key,d,dx:Math.cos(raw.angle),dy:Math.sin(raw.angle)}
}
function range(d) {return Math.max(55,mainLength(d)-tab)}
function baseScale(k,d,n=range(d)){
  if(k==="time")return n/(mobile&&d==="x"?25:39)
  if(k==="size")return n/7050
  return n/(mobile&&d==="x"?1.45:2.72)
}
function unit(k,d){return baseScale(k,d)*zoom*fields[k].power}
function at(k,d,value){return (value-fields[k].start)*unit(k,d)}
function valueAt(k,d,px){return fields[k].start+px/unit(k,d)}
function projected(a,u){return {x:a.x+a.dx*u,y:a.y+a.dy*u}}
function along(a,p){return (p.x-a.x)*a.dx+(p.y-a.y)*a.dy}
function normal(a,p){return -(p.x-a.x)*a.dy+(p.y-a.y)*a.dx}
function bound(k,d) {
  // In spread mode a photo can be many rows outside its ruler values.
  // Its limit is computed after placement, including manual offsets.
  if(spread)return
  const f=fields[k],u=unit(k,d)
  f.start=clamp(f.start,bounds[k][0]-range(d)*.9/u,bounds[k][1]-range(d)*.13/u)
}
let flat=false,atlasMap=null,originView=null,cam={x:0,y:0},travel=null
let walkTimer=0,historyIDs=[]
const mapSize=()=>mobile?Math.min(W*.486,222):clamp(Math.min(W*.215,H*.34),164,290)
const pitch=()=>({x:mapSize()*zoom*1.23,y:mapSize()*zoom*1.08})
function focusMap(id,smooth=false){
  const pos=atlasMap?.points.get(id)
  if(!pos)return
  const step=pitch(),card=mapSize()*zoom*1.1
  const bias=(n,span,size,cell)=>{
    const room=clamp((span-size)/2-17,0,span*.285)
    const edge=clamp(n/(Math.sqrt(atlasMap.points.size)*.39),-1,1)
    return n-edge*room/cell
  }
  const p={x:bias(pos.x,W,card,step.x),y:bias(pos.y,H-(lastCut()?78:0),card*.88,step.y)}
  if(!smooth||reduce.matches){cam={...p};travel=null}
  else travel={from:{...cam},to:p,start:performance.now()}
  request()
}
function mapUpdate(){
  atlasMap=articleMap(rowsInView)
  focusMap(rows[chosen]?.id??rowsInView[0]?.id)
  $("walk").disabled=rowsInView.length<2
}
function switchMap(){
  stopWalk()
  clearBrush()
  if(!flat){
    originView={zoom,level,chosen}
    flat=true;zoom=mobile ? .78 : 1;level="print"
    mapUpdate()
  }else{
    flat=false
    zoom=originView.zoom;level=originView.level
    if(chosen!==originView.chosen&&chosen>=0)center(rows[chosen])
    atlasMap=null
  }
  $("tiles").setAttribute("aria-pressed",flat)
  $("tiles").querySelector("span").textContent=flat?"坐标":"平铺"
  $("tiles").title=flat?"回到坐标轴":"平铺 · 按内容相似度展开"
  $("walk").hidden=!flat
  $("spread").hidden=flat
  $("zoom").title=$("zoom").ariaLabel=flat?"总览 / 原大":"缩放到原大"
  request()
}
function stopWalk(){
  clearTimeout(walkTimer)
  walkTimer=0;travel=null
  $("walk").setAttribute("aria-pressed","false")
  $("walk").title="沿连线随机游走"
  $("walk").querySelector("span").textContent="漫游"
  $("walk").querySelector("path").setAttribute("d","M6 4l13 8-13 8z")
}
function walkStep(){
  if(!flat||document.hidden||!walkTimer||rowsInView.length<2){stopWalk();return}
  const next=walkNeighbor(atlasMap.links,chosen,historyIDs)
  historyIDs.push(chosen)
  if(historyIDs.length>7)historyIDs.shift()
  select(rows[next]);focusMap(next,true)
  walkTimer=setTimeout(walkStep,7200)
}
$("tiles").onclick=switchMap
$("walk").onclick=()=>{
  if(walkTimer){stopWalk();return}
  if(!flat||rowsInView.length<2)return
  if(chosen<0)select(rowsInView.find(r=>r.id===lastViewed)||rowsInView[0])
  if(level!=="print"||zoom>1.5)phaseAt(1)
  historyIDs=[]
  focusMap(chosen,true)
  $("walk").setAttribute("aria-pressed","true")
  $("walk").title="暂停随机游走"
  $("walk").querySelector("span").textContent="暂停"
  $("walk").querySelector("path").setAttribute("d","M8 5v14M16 5v14")
  walkTimer=setTimeout(walkStep,5500)
}
document.addEventListener("visibilitychange",()=>{if(document.hidden)stopWalk()})
window.addEventListener("pagehide",stopWalk)
function interrupt(){if(walkTimer||travel)stopWalk()}
document.addEventListener("pointerdown",e=>{if(!e.target.closest("#walk"))interrupt()},true)
function frameMap(){
  if(zoom<.62){
    phaseAt(1)
    focusMap(chosen<0?lastViewed:chosen)
  }else if(atlasMap.points.size){
    const list=[...atlasMap.points.values()]
    const width=Math.max(...list.map(p=>Math.abs(p.x)))*2+1.18
    const height=Math.max(...list.map(p=>Math.abs(p.y)))*2+1.18
    phaseAt(Math.min(.6,W/(width*mapSize()*1.23),(H-(lastCut()?78:0))/(height*mapSize()*1.08)))
    cam={x:0,y:0}
  }
  request()
}
function mapPlan(){
  beyond=[]
  const out=[],step=pitch(),top=lastCut()?78:0
  for(const r of rowsInView){
    const point=atlasMap.points.get(r.id)
    const tx=W/2+(point.x-cam.x)*step.x,ty=(H+top)/2+(point.y-cam.y)*step.y
    const selected=r.id===chosen
    const w=mapSize()*zoom*(selected?1.09:1)
    const rim=clamp(w*.023,.6,8),font=clamp(w*.071,12,23)
    const h=(w-2*rim)*2/3+2*rim+(level==="print"?font*1.96:0)
    if(tx+w/2<0||tx-w/2>W||ty+h/2<top||ty-h/2>H)beyond.push({r,items:[r],tx,ty})
    else out.push({r,items:[r],selected,tx,ty,w,h,rim,font})
  }
  return out
}

// In the loose axis layout positions follow the data, with local collision
// offsets. Manual offsets are in photo widths relative to real intercepts.
// The order of a stack runs bottom to top. Hidden members survive filtering.
let spread=false,manual=[],pinOrder=0
const placements=new Map()
const spiral=[{x:0,y:0}]
for(let radius=1;radius<=12;radius++){
  for(let x=-radius;x<=radius;x++)for(let y=-radius;y<=radius;y++){
    if(Math.max(Math.abs(x),Math.abs(y))===radius)spiral.push({x,y})
  }
}
spiral.sort((a,b)=>a.x*a.x+a.y*a.y*1.04-b.x*b.x-b.y*b.y*1.04)
function setSpread(on){
  spread=on
  if(!on)for(const d of dirs)bound(current(d),d)
  clearBrush()
  $("spread").setAttribute("aria-pressed",on)
  $("spread").title=on?"回到按坐标合摞":"沿坐标散开 · 拖到一起可以叠放"
  request()
}
$("spread").onclick=()=>setSpread(!spread)
// Leave enough room to read the caption, including tilt, stack edges
// and the edge navigation targets. A single partially visible photo uses
// the same rule to move just inside the window when selected.
function looseShift(cards){
  const x0=O.x+(mobile?14:21),y0=O.y+23
  const {w,h}=cards[0]
  function offset(group,key,size,start,end){
    let first=Infinity,last=-Infinity
    for(const card of group){
      first=Math.min(first,card[key])
      last=Math.max(last,card[key])
    }
    const inset=Math.min(size/2+44,(end-start)/2)
    // On a long run, stop with the last frame near its own edge, so
    // overscrolling cannot leave a single photo stranded across a blank page.
    const stop=Math.min(end-start-inset,inset+(last-first)*.35)
    return clamp(0,start+stop-last,end-stop-first)
  }
  const x=offset(cards,"tx",w,x0,W)
  // A distant column can extend much higher or lower than the one being
  // read. Stop at the outer prints in this window, not at an empty corner.
  const column=cards.filter(c=>c.tx+x>=x0+w/2 && c.tx+x<=W-w/2)
  const visible=column.length?column:cards.filter(c=>c.tx+x>x0-w/2 && c.tx+x<W+w/2)
  const y=offset(visible.length?visible:cards,"ty",h,y0,H)
  return {x,y}
}
function loosePlan(terms,base){
  const w=base*(level==="print"?(mobile ? .77:.74):1)
  const rim=clamp(w*.024,2,8),font=clamp(w*.073,12,19)
  const h=(w-2*rim)*2/3+2*rim+(level==="print"?font*1.96:0)
  const gap=mobile?13:23,dx=w+gap,dy=h+gap
  const occupied=new Map(),cards=[],slots=new Map()
  // Give each article its own home even when hidden under another print.
  // Changing just the stack order must not repack the rest of the canvas.
  for(const r of rowsInView){
    const pin=placements.get(r.id),pos=project(terms,r)
    const tx=pos.x+w*(pin?.x??.28),ty=pos.y+w*(pin?.y??.13)
    const card={r,items:[r],selected:r.id===chosen,w,h,rim,font,tx,ty,rank:pin?.order||0}
    cards.push(card);slots.set(r.id,card)
  }
  cards.sort((a,b)=>b.rank-a.rank||a.items[0].id-b.items[0].id)
  const visible=[]
  for(const card of cards){
    // All positions translate together. Panning never changes tie breaks.
    for(const p of spiral){
      const x=card.tx+p.x*dx,y=card.ty+p.y*dy
      const col=Math.floor(x/dx),row=Math.floor(y/dy)
      let blocked=false
      for(let i=col-1;i<=col+1&&!blocked;i++)for(let j=row-1;j<=row+1;j++){
        const q=occupied.get(i+","+j)
        if(q&&Math.abs(q.tx-x)<dx-.01&&Math.abs(q.ty-y)<dy-.01){blocked=true;break}
      }
      if(blocked)continue
      occupied.set(col+","+row,card)
      card.tx=x;card.ty=y;break
    }
  }
  for(const ids of manual){
    const items=ids.filter(id=>slots.has(id)).map(id=>rows[id])
    if(items.length<2)continue
    const card=slots.get(items[0].id)
    card.items=items
    card.r=items.find(r=>r.id===chosen)||items.at(-1)
    card.selected=card.r.id===chosen
    for(const r of items.slice(1))slots.delete(r.id)
  }
  if(!slots.size)return visible
  const placed=[...slots.values()]
  const shift=looseShift(placed)
  if(Math.abs(shift.x)>.001 || Math.abs(shift.y)>.001){
    // Translate the rulers and photos together. Use the actual displacement
    // because the inverse projection is damped near parallel axes.
    const anchor=placed[0].r,before=project(terms,anchor)
    moveBasis(shift.x,shift.y)
    const after=project(terms,anchor)
    for(const card of placed){
      card.tx+=after.x-before.x
      card.ty+=after.y-before.y
    }
  }
  for(const card of placed){
    if(card.tx+w/2<=O.x+(mobile?14:21)||card.tx-w/2>=W||card.ty+h/2<=O.y+23||card.ty-h/2>=H)beyond.push(card)
    else visible.push(card)
  }
  return visible
}
function planAround(r){
  beyond=[]
  const all=loosePlan(basis(axis("x"),axis("y")).terms,baseWidth())
  return [...all,...beyond].find(c=>c.r===r)
}
function dropCandidate(p){
  return active.find(q=>q!==p&&Math.abs(q.tx-p.x)<q.w*.42&&Math.abs(q.ty-p.y)<q.h*.42)
}
function pinHere(id,x,y,w){
  const pos=project(basis(axes.x,axes.y).terms,rows[id])
  placements.set(id,{x:(x-pos.x)/w,y:(y-pos.y)/w,order:++pinOrder})
}
function dropPrint(p){
  const target=dropCandidate(p),id=p.r.id
  const old=manual.find(ids=>ids.includes(id))
  if(old){
    old.splice(old.indexOf(id),1)
    if(old.length<2)manual=manual.filter(ids=>ids!==old)
  }
  if(target){
    let stack=manual.find(ids=>ids.includes(target.r.id))
    if(!stack){stack=[target.r.id];manual.push(stack)}
    stack.push(id)
  }else pinHere(id,p.x,p.y,p.w)
  select(p.r)
}

function reset() {
  if(flat)switchMap()
  placements.clear();manual=[];pinOrder=0
  if(spread)setSpread(false)
  stacks.x=mobile?["time","size","section"]:["time","size","section","tag"]
  stacks.y=mobile?["kind","tag"]:["kind"]
  zoom=1;level="print";chosen=lastViewed=initial.id;filters={};pending=null;lastTurn=null
  for(const k in names)fields[k]={power:1,start:k==="time"?initial.time-(mobile?20:36.8):k==="size"?-420:k==="kind"?-1.03:initial.v[k]-.8,float:null}
  refresh()
}
function resize(){
  const w=stage.clientWidth,h=stage.clientHeight
  if(w===W && h===H || !w || !h)return
  const first=!W
  W=w;H=h;mobile=w<=650
  O={x:mobile?66:Math.round(clamp(.095*W,83,123)),y:mobile?64:70}
  tab=mobile?clamp(Math.floor((W-O.x-55)/4),44,60):clamp(Math.floor(W/12),68,86)
  stage.style.setProperty("--cut-x",px(O.x+(mobile?14:21)))
  stage.style.setProperty("--cut-y",px(O.y+23))
  $("origin").style.left=px(O.x-22);$("origin").style.top=px(O.y-22)
  if(first)reset()
  else{
    for(const k in fields) {
      const f=fields[k].float
      if(f){f.nominal=mainLength(stacks.x.includes(k)?"x":"y");limitAxis(f)}
    }
    request()
  }
}
function limitAxis(a){
  a.x=O.x;a.y=O.y
  const dx=Math.cos(a.angle),dy=Math.sin(a.angle)
  const len=Math.min(Math.abs(dx)<.001?Infinity:((dx>0?W-14:14)-a.x)/dx,
    Math.abs(dy)<.001?Infinity:((dy>0?H-18:18)-a.y)/dy)
  a.length=Math.max(tab+30,Math.min(a.nominal,len))
}
function matches(r,k,v){
  if(lists[k])return k==="tag"?v.some(t=>r.tags.includes(t)||r.tag===t):v.includes(r[k])
  return r.v[k]>=v[0] && r.v[k]<=v[1]
}
function summary(k,values){
  return lists[k]?values.join("、"):values.map(n=>format(k,n)).join(" – ")
}
function refresh(){
  clearBrush()
  rowsInView=rows.filter(r=>Object.entries(filters).every(([k,v])=>matches(r,k,v)))
  if(chosen!==-1 && !rowsInView.includes(rows[chosen]))chosen=rowsInView[0]?.id??-1
  if(chosen!==-1)lastViewed=chosen
  $("count").textContent=rowsInView.length+" 篇"
  $("filter").classList.toggle("on",!!Object.keys(filters).length)
  const strip=$("tokens")
  strip.replaceChildren()
  for(const [k,v] of Object.entries(filters)) {
    const label=summary(k,v)
    let short=label
    if(k==="time"){
      const [a,b]=v.map(iso)
      short=a.slice(2).replaceAll("-",".")+(a===b?"":" – "+b.slice(a.slice(0,4)===b.slice(0,4)?5:2).replaceAll("-","."))
    }else if(lists[k]&&label.length>15)short=v.length>1?v.length+" 项":label.slice(0,14)+"…"
    const title="解除"+names[k]+"筛选 · "+label+"（也可以拖回画布）"
    const token=button("",null,title)
    token.append(make("b",names[k]),make("span",short))
    token.style.color=ink(k)
    token.dataset.action="unpin"
    token.dataset.k=k
    strip.append(token)
  }
  strip.scrollLeft=strip.scrollWidth
  if(flat){interrupt();mapUpdate()}
  preview(); request()
}
function preview(){
  const r=rows[chosen],body=$("article")
  $("prev").disabled=$("next").disabled=rowsInView.length<(r?2:1)
  $("category").textContent=r?.kind??""
  $("date").textContent=r?.date.replaceAll("-",".")??""
  body.replaceChildren()
  $("category").hidden=!r
  if(!r){
    if(!rowsInView.length)body.append(make("p","没有匹配的文章"))
    else $("date").textContent=rowsInView.length+" 篇"
    return
  }
  const a=make("a")
  const h=make("h2")
  const colon=r.title.indexOf("：")
  if(colon>0 && colon<12)h.append(make("span",r.title.slice(0,colon+1)),make("span",r.title.slice(colon+1)))
  else h.textContent=r.title
  a.href=r.url;a.append(h)
  const read=make("a","阅读全文 ↗","read")
  read.href=r.url
  const taglist=make("div",null,"article-tags")
  for(const name of r.tags.slice(0,3))taglist.append(button("#"+name,()=>{filters.tag=[name];refresh()}))
  body.append(a,make("p",r.excerpt),taglist,read)
}
function center(r){
  if(!r)return
  for(const d of dirs){
    const k=current(d)
    fields[k].float=null
    fields[k].start=r.v[k]-range(d)*.56/unit(k,d)
  }
  if(spread){
    const c=planAround(r)
    if(c)moveBasis((O.x+(mobile?14:21)+W)*.5-c.tx,(O.y+23+H)*.5-c.ty)
  }
}
function select(r,reveal=false){
  if(!r)return
  chosen=lastViewed=r.id
  if(reveal){
    if(flat)focusMap(r.id)
    else center(r)
  }
  preview();request()
}
function deselect(){
  if(chosen<0)return
  chosen=-1
  preview();request()
}
function toggle(r){
  if(chosen===r.id)deselect()
  else {
    const card=nodes.get(r.id)
    if(spread&&!flat&&card){
      const {x,y}=looseShift([card])
      if(x||y)moveBasis(x,y)
    }
    select(r)
  }
}
function step(n){
  const list=rowsInView
  const i=list.indexOf(rows[lastViewed])
  if(list.length)select(list[i<0?(n>0?0:list.length-1):(i+list.length+n)%list.length],true)
}
$("prev").onclick=()=>step(-1)
$("next").onclick=()=>step(1)
$("category").onclick=()=>{if(rows[chosen]){filters.kind=[rows[chosen].kind];refresh()}}
function dialog(title){
  $("pickerTitle").textContent=title;pick.replaceChildren()
  if(!$("picker").open)$("picker").showModal()
  $("picker").scrollTop=0
}
const close=()=>$("picker").close()
$("close").onclick=close
$("picker").onclick=e=>{
  if(e.target!==$("picker"))return
  const r=e.target.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()
}
function index(list=rowsInView,group=false){
  dialog(group?"同一位置 · "+list.length+" 篇":"查找文章")
  const field=make("input"),results=make("div")
  field.id="find";field.type="search";field.placeholder="标题、日期或标签";field.ariaLabel=field.placeholder
  function fill(){
    const q=field.value.trim().toLowerCase().split(/\s+/)
    results.replaceChildren()
    for(const r of list.filter(r=>q.every(w=>r.lookup.includes(w)))){
      const b=button("",()=>{
        close()
        if(level!=="print"){zoom=1;phase()}
        select(r,true)
      })
      b.className="hit"
      if(r.thumb){const img=make("img");img.alt="";img.loading="lazy";img.src=r.thumb;b.append(img)}
      const label=make("span",r.title);label.append(make("time",r.date))
      b.append(label);results.append(b)
    }
    if(!results.children.length)results.append(make("p","没有匹配的文章"))
  }
  field.oninput=fill;pick.append(field,results);fill();field.focus()
}
$("index").onclick=()=>index()
function filterDialog(first="kind"){
  dialog("筛选")
  const staged=JSON.parse(JSON.stringify(filters))
  const apply=button("应用",()=>{filters=staged;close();refresh()})
  apply.className="primary"
  pick.append(apply,button("清空",()=>{filters={};close();refresh()}))
  for(const k of uniq([first,"time","kind","section","size","tag"])){
    pick.append(make("h3",names[k]))
    if(lists[k]){
      const options=make("div")
      options.dataset.field=k
      options.role="group";options.ariaLabel=names[k]
      for(const v of lists[k]){
        const b=button(v,()=>{
          const set=new Set(staged[k])
          if(set.has(v))set.delete(v);else set.add(v)
          if(set.size)staged[k]=[...set];else delete staged[k]
          b.setAttribute("aria-pressed",set.has(v))
        })
        b.setAttribute("aria-pressed",staged[k]?.includes(v)??false)
        options.append(b)
      }
      if(k==="tag"){
        const s=make("input")
        s.type="search";s.placeholder="查找标签";s.ariaLabel=s.placeholder
        s.oninput=()=>{for(const b of options.children)b.hidden=!b.textContent.toLowerCase().includes(s.value.toLowerCase())}
        pick.append(s)
      }
      pick.append(options)
    }else{
      const label=make("label")
      const pair=bounds[k].map((v,i)=>{
        const input=make("input"),val=staged[k]?.[i]??v
        input.type=k==="time"?"date":"number"
        input.value=k==="time"?iso(val):val
        input.ariaLabel=names[k]+(i?"上限":"下限")
        input.oninput=()=>{staged[k]=pair.map((e,j)=>e.value===""?bounds[k][j]:k==="time"?day(e.value):Number(e.value)).sort((a,b)=>a-b)}
        return input
      })
      label.append(pair[0],"—",pair[1]);pick.append(label)
    }
  }
  pick.append(button("应用",apply.onclick))
}
$("filter").onclick=()=>filterDialog()
$("help").onclick=()=>{
  dialog("操作说明")
  for(const [action,explanation] of [
    ["换轴","点露出的轴签置顶。拖轴签或轴线，绕同一个原点旋转。靠近横向或纵向时松手，轴会叠入对应的方向。"],
    ["移动和缩放","拖空白处或用触控板双指平移。滚轮、触控板捏合、手机双指缩放都以手势中心为准。拖日期文字移动刻度，指向刻度缩放只改变那根轴。"],
    ["筛选切片","从轴线内侧的刻度拖出一段，推到左上角斜轴，或点圆心固定。不同维度同时生效，换轴后保留。"],
    ["取回切片","把上方的条件拖回画布，或点一下解除。拉斜轴末端可取回最后一层。拖回顶端松手会保留原来的条件。"],
    ["读文章","点照片预览，再点一次或点空白处取消。拖照片会牵动近邻。灰线连接相关文章，沿边缘箭头可找回画面外的文章。相框角上的数字可以展开整摞。位置按第一枚标签排列，筛选查所有标签。"],
    ["散开","保留坐标和切片，每篇文章独立占位。把一张照片拖到另一张上合摞，拖走顶张可拆开。拖至空处可调整相对位置。手动摆放只保留在当前页面，复位清除。"],
    ["平铺","按文章内容排在同一平面，每篇独立占位。灰色实线表示关联，虚线连接相邻的区域。点缩放百分比可总览全图，再点回到原大。"],
    ["漫游","开启后沿连线随机移到下一篇，约七秒一步。手动操作或离开页面会暂停。"],
    ["键盘","方向键平移，+ 和 − 缩放，0 复位，/ 查找。Tab 移到轴签按回车选择，按空格交换方向。"]
  ])pick.append(make("h3",action),make("p",explanation))
}
// The rail has three hit zones: pivot the line, scroll its labels, or brush
// the ticks on the inside. Axis labels stay upright when turned vertically.
const fr=n=>Number(n.toFixed(2))
const coord=p=>fr(p.x)+","+fr(p.y)
const seg=(a,b,c,n=1.5,extra="")=>'<path d="M'+coord(a)+'L'+coord(b)+'" fill="none" stroke="'+c+'" stroke-width="'+n+'" '+extra+'/>'
const circle=(p,r,c,fill="var(--paper)")=>'<circle cx="'+fr(p.x)+'" cy="'+fr(p.y)+'" r="'+r+'" stroke-width="1.65" stroke="'+c+'" fill="'+fill+'"/>'
function nice(v){
  const p=10**Math.floor(Math.log10(v))
  return ([1,2,5,10].find(q=>q*p>=v)??10)*p
}
function tickValues(k,d,span,u) {
  const minGap=d==="y"?44:mobile?55:81
  let step=1
  if(k==="time"){
    step=([1,2,3,7,14,28,56,112,182,365,730,1460].find(n=>n*u>=minGap)||Math.ceil(minGap/u))
  }else if(k==="size")step=nice(minGap/u)
  else step=Math.max(1,Math.ceil(minGap/u))
  const origin=k==="time"?initial.time+1:0
  const start=fields[k].start
  const first=Math.ceil((start+16/u-origin)/step)*step+origin
  const ticks=[]
  for(let v=first;v<=start+(span-17)/u;v+=step){
    if(lists[k]&&!lists[k][v]||k==="size"&&v<0)continue
    const label=k==="time"?(step>28?iso(v).slice(2,7):iso(v).slice(5)).replace("-","."):
      k==="size"&&v>=1000?(v/1000)+"k":k==="size"?String(v):format(k,v)
    ticks.push([v,label])
  }
  return ticks
}
function drawAxis(a,background=false,exposed=false) {
  const {key:k,d}=a
  const vertical=Math.abs(a.dy)>.72
  const n=mobile?12.5:16, ts=mobile?14:17
  const half=mobile?16:17
  const limit=a.length-tab
  const uDraw=basis(axes.x,axes.y).terms.find(v=>v.key===k)?.u??unit(k,d)
  const c=ink(k),label=names[k]
  const action=(type,v="")=>exposed?'data-action="promote" data-k="'+k+'" data-d="'+d+'"':'data-action="'+type+'" data-k="'+k+'" data-d="'+d+'" data-value="'+v+'"'
  const prefix='<g transform="translate('+coord(a)+') rotate('+fr(a.angle*180/Math.PI)+')" style="color:'+c+'">'
  const path=(p,q,sty)=>seg({x:p,y:0},{x:q,y:0},"currentColor",1.65,sty)
  let s=prefix+path(0,limit,'class="axis-bg"')+path(0,limit,"")
  const sign=vertical?-Math.sign(a.dy):Math.sign(a.dx)
  const flip=vertical?-a.angle*180/Math.PI:(a.dx<0?180:0)
  const h=vertical?(mobile?21:24):(mobile?19:23)
  if(!background){
    // Broad targets for fingers deliberately extend beyond the fine ink.
    s+='<rect x="10" y="-11" width="'+Math.max(10,limit-10)+'" height="22" fill="transparent" '+action("rotate")+'/>'
    s+='<rect x="12" y="'+(sign<0?9:-h-13)+'" width="'+Math.max(10,limit-12)+'" height="'+(h+5)+'" fill="transparent" '+action("scroll")+'/>'
    const drawY=sign<0?-33:10
    s+='<rect x="10" y="'+drawY+'" width="'+Math.max(10,limit-10)+'" height="23" fill="transparent" '+action("brush")+'/>'
    for(const [v,t] of tickValues(k,d,limit,uDraw)){
      const pos=(v-fields[k].start)*uDraw
      const short=t.length>(mobile?5:9)?t.slice(0,mobile?4:8)+"…":t
      const align=vertical?(a.dy>0?"end":"start"):"middle"
      const attr=lists[k]?"":'class="numeric"'
      s+='<g transform="translate('+fr(pos)+' 0)"><path d="M0 -6V6" stroke="currentColor" stroke-width="1.45"/>'
      s+='<text '+attr+' font-size="'+n+'" text-anchor="'+align+'" dominant-baseline="central" transform="translate(0 '+(-h*sign)+') rotate('+flip+')" '+action("scroll",v)+'>'+esc(short)+'</text>'
      s+='<rect x="-10" y="'+(sign>0?-3:-24)+'" width="20" height="27" fill="transparent" '+action("brush",v)+'/></g>'
    }
    if(pending?.k===k){
      const x1=at(k,d,pending.lo),x2=at(k,d,pending.hi)
      const start=Math.max(0,x1-5),width=Math.max(14,Math.min(limit,x2+5)-start)
      s+='<rect x="'+start+'" y="-11" width="'+width+'" height="22" fill="currentColor" opacity=".25" stroke="currentColor" '+action("slice")+'/>'
      s+=path(x1,x2,'pointer-events="none"')
    }
    if(rows[chosen]){
      const u=(rows[chosen].v[k]-fields[k].start)*uDraw
      if(u>4&&u<limit-4)s+=circle({x:u,y:0},5,c)
    }
  }
  const z=fr(limit)
  const op=background||exposed?"promote":"rotate"
  s+='<g data-axis="'+k+'" '+action(op)+' tabindex="0" role="button" aria-label="'+label+(background?"，移到最上层":"，拖动旋转")+'">'
  s+='<title>'+label+(background?" · 点按置顶":" · 拖动旋转")+'</title>'
  s+='<rect x="'+z+'" y="-22" width="'+tab+'" height="44" fill="transparent"/>'
  s+='<path class="slip" d="M'+z+' '+(-half)+'h'+tab+'v'+2*half+'h-'+tab+'"/>'
  const txt=(t,x,y)=>'<text class="tabname" font-size="'+ts+'" text-anchor="middle" dominant-baseline="central" transform="translate('+fr(x)+' '+y+') rotate('+flip+')">'+t+'</text>'
  const pad=mobile?9:13
  if(vertical){
    s+=txt(label[0],limit+(tab-pad)*.32,0)+txt(label[1],limit+(tab-pad)*.74,0)
  }else s+=txt(label,limit+(tab-pad)*.49,0)
  s+=circle({x:a.length-pad,y:0},mobile?3:4,c)
  return s+"</g></g>"
}
function depthPoint(){return {x:mobile?18:26,y:mobile?16:17}}
function drawAxes(){
  const focused=document.activeElement?.dataset?.axis
  const recent=lastCut()
  const z=depthPoint(),c=pending?ink(pending.k):recent?ink(recent):"var(--muted)"
  let out=seg(O,z,c,1.5)
  for(const f of [.24,.51,.72,.89]) {
    const q={x:mix(O.x,z.x,f),y:mix(O.y,z.y,f)}
    out+=seg({x:q.x-2,y:q.y+3},{x:q.x+2,y:q.y-3},c,1)
  }
  if(pending)out+=circle(z,8,c,c)
  else if(recent){
    out+=circle(z,10,c)
    out+='<path d="M'+coord(z)+'m-4 -4l8 8m-7 0h7v-7" fill="none" stroke="'+c+'" stroke-width="1.7"/>'
  }
  out+=seg(O,z,"transparent",36,'stroke-linecap="round" data-action="depth"')
  if(flat){svg.innerHTML=recent?out:"";return}
  let front=""
  for(const d of dirs){
    const a=axes[d],stack=stacks[d]
    for(let i=stack.length-1;i>0;i--){
      const p=parked(d)
      p.dx=Math.cos(p.angle);p.dy=Math.sin(p.angle)
      const show=i===1 && fields[a.key].float && Math.abs(a.angle-(d==="x"?0:HALF))>.07
      out+=drawAxis({...p,key:stack[i],d,length:p.length+tab*i},!show,show)
    }
    if(!fields[a.key].float || lastTurn!==d)out+=drawAxis(a)
    else front+=drawAxis(a)
  }
  if(grab?.type==="rotate"&&grab.moved){
    const a=axes[grab.d], end=projected(a,a.length)
    out+=seg({x:a.x,y:a.y},end,"var(--outline)",1,'class="guide"')
  }
  svg.innerHTML=out+front
  if(focused&&document.activeElement===document.body)svg.querySelector('[data-axis="'+focused+'"]')?.focus({preventScroll:true})
}
function promote(d,k) {
  const order=stacks[d]
  if(order[0]===k||!order.includes(k))return
  fields[order[0]].float=null
  order.splice(order.indexOf(k),1);order.unshift(k)
  fields[k].float=null
  clearBrush(); request()
}
function dock(d,target){
  // No dimensions are copied or lost: the exposed axis advances one slot.
  const k=current(d)
  fields[k].float=null
  if(d!==target){
    const dest=stacks[target],from=stacks[d]
    from.shift()
    fields[dest[0]].float=null
    if(!from.length)from.push(dest.shift())
    dest.unshift(k)
  }
  clearBrush();request()
}
function hint(text){
  $("readout").hidden=!text
  $("readout").textContent=text
}
function clearBrush(){
  pending=null;$("origin").classList.remove("armed")
  hint("")
}
function brush(a,from,to){
  const k=a.key
  const number=v=>clamp(Math.round(valueAt(k,a.d,clamp(v,0,a.length-tab))),...bounds[k])
  const [lo,hi]=[number(from),number(to)].sort((a,b)=>a-b)
  const values=lists[k]?lists[k].slice(lo,hi+1):[lo,hi]
  pending={k,lo,hi,values}
  $("origin").classList.add("armed")
  const count=rows.filter(r=>matches(r,k,values)&&Object.entries(filters).every(([field,v])=>field===k||matches(r,field,v))).length
  hint(format(k,lo)+(lo===hi?"":" – "+format(k,hi))+" · "+count+" 篇　↖ 固定")
  request()
}
function lastCut(){return Object.keys(filters).at(-1)}
function unpin(k){
  if(!k || !filters[k])return
  delete filters[k]
  refresh()
}
function pin(){
  if(!pending){filterDialog();return}
  delete filters[pending.k]
  filters[pending.k]=pending.values
  refresh()
}
$("origin").onclick=pin
// Semantic zoom has hysteresis. Movement near a threshold never toggles
// detail on every wheel event. Cell keys are anchored to data, not the viewport.
function phase() {
  if(level==="print" && zoom<.62)level="pile"
  if(level==="pile" && zoom<.19)level="index"
  if(level==="index" && zoom>.255)level="pile"
  if(level==="pile" && zoom>.74)level="print"
}
function baseWidth(){
  const base=mobile?Math.min(204,W*.47):clamp(W*.288,219,H*.45)
  return level==="index"?(mobile?46:63):level==="pile"?clamp(base*Math.pow(zoom,.78),mobile?60:86,mobile?122:190):base*clamp(Math.pow(zoom,.42),.77,mobile?1.42:1.34)
}
function bucket(k,d,base,u=unit(k,d)){
  const aim=base*(d==="x"?1.06:.865)
  if(lists[k])return Math.max(1,2**Math.round(Math.log2(aim/u)))
  if(k==="time")return [1,2,4,7,14,28,56,112,224,448,896,1792].find(v=>v*u>=aim*.71)??1792
  return nice(aim/u*.64)
}
// Pivot about the shared origin. Opening an axis exposes the page beneath.
// Weight all three fields continuously. At the snap boundary the active
// scales, buckets and projection already equal the destination layout.
const snapAngle=.18
function basis(ax,ay){
  const raw=[ax,ay].map(a=>({...a,u:unit(a.key,a.d),weight:1}))
  const moving=lastTurn&&fields[current(lastTurn)].float?lastTurn:fields[ax.key].float?"x":fields[ay.key].float?"y":null
  if(!moving)return {terms:raw,bins:raw}
  const dst=side(moving),turn=raw.find(a=>a.d===moving),old=raw.find(a=>a.d===dst)
  const progress=moving==="x"?turn.angle:HALF-turn.angle
  const t=ease(clamp(progress/(HALF-snapAngle),0,1))
  const extra=stacks[moving].length>1?1:0
  const target=dirs.map(d=>{
    const key=d===dst?turn.key:stacks[moving][1]||old.key
    const length=mainLength(d,stacks[d].length+(d===dst?extra:-extra))
    const u=baseScale(key,d,Math.max(55,length-tab))*zoom*fields[key].power
    return {...parked(d),key,d,length,dx:d==="x"?1:0,dy:d==="y"?1:0,u,weight:1}
  })
  if(t===1)return {terms:target,bins:target}
  const next=target.find(a=>a.d===moving),end=target.find(a=>a.d===dst)
  const theta=mix(turn.angle,end.angle,ease(clamp((progress-1.1)/(HALF-snapAngle-1.1),0,1)))
  const terms=[{...turn,dx:Math.cos(theta),dy:Math.sin(theta),u:mix(turn.u,end.u,t)},
    {...old,weight:1-t},{...next,weight:t}]
  const bins=t>.84?target:t>.12&&extra?[...raw,next]:raw
  return {terms,bins}
}
function project(terms,r){
  let x=O.x,y=O.y
  for(const a of terms){
    const dist=(r.v[a.key]-fields[a.key].start)*a.u*a.weight
    x+=a.dx*dist;y+=a.dy*dist
  }
  return {x,y}
}
// Invert a screen-space gesture over the same weighted basis. A damped
// inverse keeps gestures bounded while the only two axes swap sides.
function moveBasis(x,y){
  const {terms}=basis(axis("x"),axis("y")),columns=new Map()
  for(const a of terms){
    if(!columns.has(a.key))columns.set(a.key,{x:0,y:0,u:a.u,d:a.d})
    const q=columns.get(a.key)
    q.x+=a.dx*a.u*a.weight/q.u;q.y+=a.dy*a.u*a.weight/q.u
  }
  let xx=0,xy=0,yy=0
  for(const q of columns.values()){xx+=q.x*q.x;xy+=q.x*q.y;yy+=q.y*q.y}
  if(xx*yy-xy*xy<.04){xx+=.03;yy+=.03}
  const det=xx*yy-xy*xy
  const vx=(yy*x-xy*y)/det,vy=(xx*y-xy*x)/det
  for(const [k,q] of columns){
    fields[k].start-=(q.x*vx+q.y*vy)/q.u
    bound(k,q.d)
  }
}
function shift(point,start,stop,half) {
  // Edge damping leaves the selected caption readable. Beyond the visible
  // ruler its anchor can still be panned all the way out of the window.
  const cushion=Math.min(half+11,(stop-start)*.49)
  if(point<start)return point+cushion
  if(point>stop)return point-cushion
  return clamp(point,start+cushion,stop-cushion)
}
// Each pile is either on screen or in exactly one outward direction.
// Work from the same filtered, projected piles as the photos, including
// piles moved by collision resolution. Off-screen articles need no DOM.
let beyond=[],guides=[],connections=[]
function plan(){
  beyond=[]
  const w=baseWidth(),groups=new Map()
  const {terms,bins}=basis(axes.x,axes.y)
  stage.dataset.dimensions=uniq(terms.filter(a=>a.weight>.005).map(a=>a.key)).join(" ")
  if(spread)return loosePlan(terms,w)
  const steps=bins.map(a=>bucket(a.key,a.d,w,a.u))
  for(const r of rowsInView) {
    const key=bins.map(({key:k},i)=>Math.floor((r.v[k]-(k==="time"?initial.time+1:0))/steps[i])).join("/")
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(r)
  }
  const focus=rows[chosen]&&project(terms,rows[chosen])
  const data=[]
  for(const items of groups.values()) {
    const r=items.includes(rows[lastViewed])?rows[lastViewed]:items[0]
    const selected=r.id===chosen
    let {x:tx,y:ty}=project(terms,r)
    const size=w*(selected&&level==="print"?(mobile?1.20:1.21):1)
    const rim=clamp(size*.024,2,10)
    const chars=[...r.title].reduce((n,ch)=>n+(ch.charCodeAt(0)<128 ? .60 : 1),0)
    const font=clamp(Math.min(size*.065,(size-2*rim-4)/chars),mobile?13:15,26)
    const h=(size-2*rim)*2/3+2*rim+(level==="print"?font*1.96:0)
    if(level==="print"){
      // Leave a little room at the start of a ruler for the tethers.
      // A related object can drift partway towards the focus. It must
      // still be readable and its coordinates stay on the original rails.
      const related=rows[chosen]?.near.find(([id])=>id===r.id)
      if(related && !mobile && !selected){
        const amount=clamp(related[1]*3,0,.34)
        const delta=focus.y-ty
        ty+=clamp(amount*delta,-w*.26,w*.26)
      }
      tx+=w*(mobile ? .29 : .34)
      ty+=w*(mobile ? .15 : .05)
      if(selected){
        tx=shift(tx,O.x+(mobile?14:21),W,size/2)
        ty=shift(ty,O.y+23,H,h/2)
      }
    }
    if(tx< -size || tx>W+size || ty< -h || ty>H+h){
      beyond.push({r,items,tx,ty})
      continue
    }
    data.push({r,items,selected,tx,ty,w:size,h,rim,font})
  }
  // Extremely oblique projections temporarily collapse distances. Bound the
  // collision set by keeping a pile rather than adding many overlapping DOM nodes.
  data.sort((a,b)=>Number(b.selected)-Number(a.selected)||a.r.id-b.r.id)
  const kept=[]
  for(const g of data){
    const other=kept.find(q=>Math.abs(q.tx-g.tx)<g.w*.54&&Math.abs(q.ty-g.ty)<g.h*.55)
    if(other)other.items.push(...g.items)
    else kept.push(g)
  }
  // Relax only incidental collisions, never write displacement back to the data.
  const gap=level==="index"?8:mobile?14:26
  for(let pass=0;pass<5;pass++){
    for(let i=0;i<kept.length;i++)for(let j=0;j<i;j++){
      const p=kept[i],q=kept[j],x=p.tx-q.tx,y=p.ty-q.ty
      const dx=(p.w+q.w)/2+gap-Math.abs(x),dy=(p.h+q.h)/2+gap-Math.abs(y)
      if(dx<=0||dy<=0)continue
      const amount=q.selected ? 1 : .5
      if(dx<dy && !(mobile&&q.selected&&y>0&&dy-dx<45)){
        const move=(x<0?-1:1)*dx
        p.tx+=move*amount;q.tx-=move*(1-amount)
      }else{
        const move=(y<0?-1:1)*dy
        p.ty+=move*amount;q.ty-=move*(1-amount)
      }
    }
  }
  return kept.filter(g=>{
    const visible=g.tx+g.w/2>O.x+(mobile?14:21) && g.tx-g.w/2<W && g.ty+g.h/2>O.y+23 && g.ty-g.h/2<H
    if(!visible)beyond.push(g)
    return visible
  })
}
const leaving=new Map()
function ease(t){return t*t*(3-2*t)}
function departures(time){
  for(const [id,{p,into,start}] of leaving){
    const t=ease(clamp((time-start)/300,0,1))
    if(t>=1){p.el.remove();leaving.delete(id);continue}
    const x=mix(p.x,into?.x??p.x,t),y=mix(p.y,into?.y??p.y,t)
    p.el.style.transform="translate3d("+px(x-p.w/2)+","+px(y-p.h/2)+",0) scale("+(1-t*.75)+")"
    p.el.style.opacity=1-t
  }
}
function makePlate(plan,spawn){
  const {r}=plan
  const el=make("div",null,"plate")
  const b=button("",null,r.title+" · "+r.date)
  b.className="face"
  const cover=r.cover?make("img"):make("span",r.kind,"cover-type")
  if(r.cover){cover.draggable=false;cover.alt="";cover.decoding="async"}
  b.append(cover,make("span",r.title,"name"))
  const group=button("",null,"展开同一摞的文章")
  group.className="members"
  const count=make("span");group.append(count)
  el.append(b,group);el.dataset.id=r.id
  const {tx,ty}=plan
  const p={el,b,cover,group,count,x:spawn?.x??tx,y:spawn?.y??ty,vx:0,vy:0,tilt:0}
  photos.append(el)
  return p
}
function updatePhotos(){
  const plans=flat?mapPlan():plan(),seen=new Set(),origins=new Map()
  for(const q of active)for(const r of q.items)origins.set(r.id,q)
  active=[]
  focusItem=null
  for(const g of plans) {
    const id=g.r.id
    let p=nodes.get(id)
    if(!p){
      const retiring=leaving.get(id)
      const old=retiring?.p||origins.get(id)
      if(retiring){retiring.p.el.remove();leaving.delete(id)}
      p=makePlate(g,old)
      if(!reduce.matches && (old||previous))p.born=performance.now()
      nodes.set(id,p)
    }
    const oldSize=p.w
    Object.assign(p,g)
    if(p.selected)focusItem=p
    seen.add(id);active.push(p)
    const {el,group,count}=p
    if(g.w!==oldSize){
      el.style.width=px(g.w);el.style.setProperty("--rim",px(g.rim))
      el.style.setProperty("--title",px(g.font))
    }
    if(g.r.cover) {
      // A trip through the whole map must not decode every full-size original.
      const full=g.selected?g.w>160:g.w>305&&!travel
      const src=full?g.r.cover:g.r.thumb
      if(p.src!==src){p.cover.src=src;p.src=src}
    }
    el.toggleAttribute("data-selected",p.selected)
    el.classList.toggle("piled",g.items.length>1)
    group.hidden=g.items.length<2
    if(count.textContent!==String(g.items.length))count.textContent=g.items.length
    el.style.opacity=pending&&!g.items.some(r=>matches(r,pending.k,pending.values))?".23":""
  }
  for(const [id,p] of nodes)if(!seen.has(id)){
    const into=active.find(q=>q.items.some(r=>r.id===id))
    if(!reduce.matches && leaving.size<20 && (into||!flat)){
      p.el.inert=true;p.el.removeAttribute("data-selected")
      p.el.classList.add("departing")
      leaving.set(id,{p,into,start:performance.now()})
    }else p.el.remove()
    nodes.delete(id)
  }
  $("empty").hidden=active.length>0
  $("empty").textContent=rowsInView.length?"找回文章":"没有匹配 · 清空筛选"
  // Use real high-dimensional nearest neighbors, never all-to-all visual edges.
  const pairs=new Set()
  connections=[]
  for(const p of active) {
    const scores=new Map(p.r.near.map(([id,v])=>[id,v]))
    p.neighbors=active.filter(q=>q!==p && scores.has(q.r.id))
      .sort((q,b)=>scores.get(b.r.id)-scores.get(q.r.id)).slice(0,2)
      .map(q=>({node:q,weight:scores.get(q.r.id)}))
    const q=p.neighbors[0]?.node
    if(q){
      const key=[p.r.id,q.r.id].sort((a,b)=>a-b).join("/")
      if(!pairs.has(key)){pairs.add(key);connections.push([p,q])}
    }
  }
  if(flat) {
    connections=[]
    const outside=new Map(beyond.map(g=>[g.r.id,{x:g.tx,y:g.ty}]))
    for(const p of active)p.neighbors=[]
    for(const e of atlasMap.edges){
      const p=nodes.get(e.a),q=nodes.get(e.b)
      if(!p&&!q)continue
      // Continue the thread to the frame edge when its far end is culled.
      connections.push([p||outside.get(e.a),q||outside.get(e.b),!e.similarity])
      if(!p||!q)continue
      const weight=.15+.28*e.similarity
      p.neighbors.push({node:q,weight});q.neighbors.push({node:p,weight})
    }
    $("directions").replaceChildren()
    guides=[]
  }else directions()
}
const navLabels={left:"左",right:"右",up:"上",down:"下"}
const navAngles={left:180,right:0,up:-90,down:90}
function directions(){
  const x0=O.x+(mobile?14:21),y0=O.y+23,w=W-x0,h=H-y0
  const compass=$("directions")
  const slots={}
  for(const g of beyond){
    const x=(g.tx-x0)/w-.5,y=(g.ty-y0)/h-.5
    const dir=Math.abs(x)>Math.abs(y)?(x>0?"right":"left"):(y>0?"down":"up")
    const score=Math.hypot(x,y)
    const slot=slots[dir]??={count:0,score:Infinity}
    slot.count+=g.items.length
    if(score<slot.score)Object.assign(slot,{score,g})
  }
  guides=[]
  for(const dir of Object.keys(navLabels)){
    const slot=slots[dir]
    let b=compass.querySelector('[data-dir="'+dir+'"]')
    if(!slot){b?.remove();continue}
    if(!b){
      b=button("")
      b.dataset.action="jump"
      b.dataset.dir=dir
      b.style.setProperty("--turn",navAngles[dir]+"deg")
      b.innerHTML='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 10h13m-6-6 6 6-6 6"/></svg>'
      compass.append(b)
    }
    const {count,g}=slot
    b.title=b.ariaLabel=navLabels[dir]+"方还有 "+count+" 篇 · "+g.r.title
    b.dataset.count=count
    b.dataset.jump=g.r.id
    const horiz=dir==="left"||dir==="right"
    const pref=horiz?clamp((g.ty-y0)/h,.13,.87):clamp((g.tx-x0)/w,.13,.87)
    // Stay on this edge, moving only enough to clear a caption or a tab.
    let best=Infinity,point
    for(let i=2;i<=18;i++){
      const t=i/20
      const x=horiz?(dir==="left"?x0+23:W-20):x0+t*w
      const y=horiz?y0+t*h:(dir==="up"?y0+20:H-20)
      const overlap=active.some(p=>Math.abs(p.tx-x)<p.w/2+19 && Math.abs(p.ty-y)<p.h/2+18)
      const close=guides.some(p=>Math.hypot(p.x-x,p.y-y)<42)
      const cost=Math.abs(t-pref)+(overlap?2:0)+(close?4:0)
      if(cost<best){best=cost;point={x,y}}
    }
    b.style.left=px(point.x);b.style.top=px(point.y)
    let from=null,min=Infinity
    for(const p of active){
      const distance=Math.hypot(p.tx-point.x,p.ty-point.y)
      if(distance<min){min=distance;from=p}
    }
    guides.push({...point,from})
  }
}
function wire(start,end,color,bow,width){
  const ctrl={x:(start.x+end.x)*.5,y:(start.y+end.y)*.5+bow}
  return '<path d="M'+coord(start)+' Q'+coord(ctrl)+' '+coord(end)+'" fill="none" stroke="'+color+'" stroke-width="'+width+'"/>'
}
function threads(){
  const p=dragPhoto||focusItem
  const cut=flat?[0,lastCut()?78:0]:[O.x+(mobile?14:21),O.y+23]
  let out='<defs><clipPath id="viewport-crop"><rect x="'+cut[0]+'" y="'+cut[1]+'" width="'+W+'" height="'+H+'"/></clipPath></defs>'
  out+='<g clip-path="url(#viewport-crop)" stroke-linecap="round" opacity=".85" data-links="related">'

  if(flat||level!=="index")for(const [a,b,bridge] of connections){
    const path=wire(a,b,"var(--outline)",flat?0:dragPhoto?6:Math.min(30,dist(a,b)*.09),flat&&level==="index" ? .8:1.25)
    out+=bridge?'<g stroke-dasharray="4 4">'+path+'</g>':path
  }
  out+='</g><g stroke-dasharray="4 4" opacity=".8" data-links="beyond" clip-path="url(#viewport-crop)">'
  for(const q of guides){
    if(q.from)out+=wire(q.from,q,"var(--outline)",0,1.1)
  }
  out+="</g>"
  if(flat||!p || level==="index"){$("lines").innerHTML=out;return}
  const speed=clamp(Math.hypot(p.vx,p.vy)*.002,0,1)
  for(const a of basis(axes.x,axes.y).terms){
    if(a.weight<.025)continue
    const u=(p.r.v[a.key]-fields[a.key].start)*a.u
    if(u<0||u>a.length-tab)continue
    const start=projected(a,u)
    const x=start.x-p.x,y=start.y-p.y
    const q=Math.max(1,Math.abs(2*x/p.w),Math.abs(2*y/p.h))
    const end={x:p.x+x/q,y:p.y+y/q}
    out+='<g opacity="'+fr(Math.sqrt(a.weight))+'">'+wire(start,end,ink(a.key),dragPhoto?1:21*(1-speed),1.4)
    out+=circle(end,mobile?3:4,ink(a.key))+'</g>'
  }
  $("lines").innerHTML=out
}
function display(){
  stage.classList.toggle("flat",flat)
  stage.classList.toggle("cut-map",flat&&!!lastCut())
  stage.dataset.level=level
  stage.dataset.x=current("x");stage.dataset.y=current("y")
  stage.dataset.zoom=zoom.toFixed(3)
  $("zoom").textContent=Math.round(zoom*100)+"%"
  axes={x:axis("x"),y:axis("y")}
  updatePhotos();drawAxes()
}
function invalidate(){
  if(!raf)raf=requestAnimationFrame(tick)
}
function request(){dirty=true;invalidate()}
function tick(time) {
  raf=0
  if(travel){
    const t=clamp((time-travel.start)/1150,0,1)
    cam={x:mix(travel.from.x,travel.to.x,ease(t)),y:mix(travel.from.y,travel.to.y,ease(t))}
    if(t>=1)travel=null
    dirty=true
  }
  if(dirty){dirty=false;display()}
  let moving=false
  const dt=clamp((time-previous)/1000,.006,.04)
  previous=time
  for(const p of active){
    if(p!==dragPhoto) {
      let tx=p.tx,ty=p.ty
      if(dragPhoto && (!spread||flat)) {
        const ngh=dragPhoto.neighbors.find(e=>e.node===p)
        if(ngh){
          const factor=clamp(ngh.weight*.95,.09,.42)
          tx+=(dragPhoto.x-dragPhoto.tx)*factor
          ty+=(dragPhoto.y-dragPhoto.ty)*factor
        }
      }
      if(reduce.matches){p.x=tx;p.y=ty;p.vx=p.vy=0}
      else {
        const speed=grab?.moved||swipe?36:20
        const damp=speed*1.55
        const steps=Math.ceil(dt*120),h=dt/steps
        for(let i=0;i<steps;i++){
          p.vx+=((tx-p.x)*speed*speed-damp*p.vx)*h
          p.vy+=((ty-p.y)*speed*speed-damp*p.vy)*h
          p.x+=p.vx*h;p.y+=p.vy*h
        }
        if(Math.abs(tx-p.x)+Math.abs(ty-p.y)<.25 && Math.hypot(p.vx,p.vy)<4){
          p.x=tx;p.y=ty;p.vx=p.vy=0
        }else moving=true
      }
    }
    const arrival=p.born?ease(clamp((time-p.born)/300,0,1)):1
    if(p.born){
      p.el.style.opacity=arrival*(pending&&!p.items.some(r=>matches(r,pending.k,pending.values)) ? .23:1)
      if(arrival===1)p.born=null
      else moving=true
    }
    const lean=(p.r.id%2?1:-1)*(1+p.r.id%3)*(flat ? .18:.54)
    const tilt=level==="print"?lean+(p===dragPhoto?2.4:clamp(-p.vx*.003,-4,4)):0
    p.el.style.transform="translate3d("+px(p.x-p.w/2)+","+px(p.y-p.h/2)+",0) rotate("+fr(tilt)+"deg) scale("+(.6+.4*arrival)+")"
  }
  departures(time)
  threads()
  if(moving||leaving.size||travel)invalidate()
}
function phaseAt(next){
  zoom=flat?clamp(next,.045,mobile?1.65:2.05):clamp(next,.025,6.5)
  phase()
}
function zoomAt(p,factor,direction){
  if(!Number.isFinite(factor)||factor<=0)return
  clearBrush()
  if(flat){
    const old=pitch()
    phaseAt(zoom*factor)
    const step=pitch()
    cam.x+=(p.x-W/2)*(1/old.x-1/step.x)
    cam.y+=(p.y-(H+(lastCut()?78:0))/2)*(1/old.y-1/step.y)
    request();return
  }
  if(!direction){
    const old=zoom
    phaseAt(zoom*factor)
    moveBasis((p.x-O.x)*(1-zoom/old),(p.y-O.y)*(1-zoom/old))
    request();return
  }
  const a=axis(direction),k=a.key,f=fields[k],coord=along(a,p)
  const value=valueAt(k,direction,coord)
  f.power=clamp(f.power*factor,.025,12)
  f.start=value-coord/unit(k,direction)
  bound(k,direction)
  request()
}
function pan(byX,byY,only){
  clearBrush()
  if(flat){
    const s=pitch()
    cam.x-=byX/s.x;cam.y-=byY/s.y
    request();return
  }
  if(!only){moveBasis(byX,byY);request();return}
  const a=axis(only),k=a.key
  fields[k].start-=(byX*a.dx+byY*a.dy)/unit(k,only)
  bound(k,only)
  request()
}
const centerPoint=()=>flat?{x:W/2,y:(H+(lastCut()?78:0))/2}:{x:(O.x+W)/2,y:(O.y+H)/2}
$("plus").onclick=()=>zoomAt(centerPoint(),1.35)
$("minus").onclick=()=>zoomAt(centerPoint(),1/1.35)
$("zoom").onclick=()=>flat?frameMap():zoomAt(centerPoint(),1/zoom)
$("home").onclick=reset
$("empty").onclick=()=>{if(!rowsInView.length){filters={};refresh()}const r=rows[chosen]||rowsInView.find(r=>r.id===lastViewed)||rowsInView[0]
  if(flat&&r)focusMap(r.id)
  else if(r){for(const k in fields)fields[k].float=null;center(r);request()}}
// Use Pointer Events for a pen, mouse and fingers. Gesture capture belongs to
// the drawing surface only, leaving page scrolling and browser zoom elsewhere.
const fingers=new Map()
let suppressTap=false,safariScale=0,lastTap=0,lastPoint=null,lastWheel=0,wheelKind=""
function local(e){
  const b=stage.getBoundingClientRect()
  return {x:e.clientX-b.left,y:e.clientY-b.top}
}
function under(e){return e.target.closest("[data-action]")?.dataset}
function overDepth(p){return p.x<=O.x+14&&p.y<=O.y+18}
function pair(){
  const [p,q]=[...fingers.values()]
  return {distance:Math.max(8,dist(p,q)),mid:mid(p,q)}
}
function clearGrab(){
  dragPhoto?.el.classList.remove("is-held")
  for(const q of active)q.el.classList.remove("drop-here")
  dragPhoto=null
  stage.classList.remove("pulling","taking")
  $("tokens").querySelector(".held")?.classList.remove("held")
  document.getElementById("floating-cut")?.remove()
  grab=null
  if(!pending)hint("")
  invalidate()
}
function start(e){
  if(e.button!==0 && e.button!==1 || e.target.closest("#empty,#origin"))return
  const p=local(e)
  fingers.set(e.pointerId,p)
  stage.setPointerCapture(e.pointerId)
  if(fingers.size===2) {
    clearGrab();clearBrush()
    const same=dirs.find(d=>{
      const a=axis(d)
      return [...fingers.values()].every(v=>Math.abs(normal(a,v))<39&&along(a,v)>0&&along(a,v)<a.length)
    })
    swipe={...pair(),d:same}
    suppressTap=true
    return
  }
  if(fingers.size!==1||suppressTap)return
  const target=under(e),plate=e.target.closest(".plate")
  if(target?.d && e.pointerType==="mouse")e.preventDefault()
  let type=target?.action??(plate?e.target.closest(".members")?"members":"photo":"pan")
  if(type==="depth"&&!pending&&lastCut())type="unpin"
  if(e.button===1)type="pan"
  if(e.shiftKey&&target?.d)type="brush"
  const d=target?.d
  const a=d?axis(d):null
  const obj=plate?nodes.get(Number(plate.dataset.id)):null
  const v=target?.value
  const key=type==="unpin"?(target?.k||lastCut()):target?.k
  grab={id:e.pointerId,p,last:p,type,d,k:key,a,obj,val:v,jump:target?.jump,
    pos:obj?{x:obj.x,y:obj.y}:null,
    from:a?(v==null||v===""?along(a,p):at(a.key,d,Number(v))):0}
  if(!["slice","depth"].includes(type)&&pending){clearBrush();request()}
}
function underToken(k){return $("tokens").querySelector('[data-k="'+k+'"]')}
function takeOut(p){return p.y>O.y+12 && p.x>O.x+8}
function floating(p,remove=null) {
  let ghost=$("floating-cut")
  if(!ghost){
    ghost=make("span");ghost.id="floating-cut";stage.append(ghost)
    const k=remove||pending.k
    ghost.style.color=ink(k)
    ghost.textContent=summary(k,remove?filters[k]:pending.values)
  }
  ghost.style.left=px(clamp(p.x,6,W-ghost.offsetWidth-8))
  ghost.style.top=px(clamp(p.y,20,H-24))
  ghost.classList.toggle("in-depth",overDepth(p))
}
function change(e){
  if(!fingers.has(e.pointerId))return
  const p=local(e);fingers.set(e.pointerId,p)
  if(swipe&&fingers.size===2){
    const next=pair()
    if(!safariScale){
      zoomAt(swipe.mid,next.distance/swipe.distance,swipe.d)
      pan(next.mid.x-swipe.mid.x,next.mid.y-swipe.mid.y,swipe.d)
    }
    Object.assign(swipe,next);return
  }
  const g=grab
  if(!g||g.id!==e.pointerId)return
  const dx=p.x-g.p.x,dy=p.y-g.p.y
  if(!g.moved){
    if(Math.hypot(dx,dy)<(e.pointerType==="touch"?7:4))return
    g.moved=true;stage.classList.add("pulling")
    if(g.type==="promote"){
      promote(g.d,g.k)
      g.a=axis(g.d)
      g.type="rotate"
    }
    if(g.type==="unpin"){
      const strip=$("tokens")
      if(g.p.x>O.x && strip.scrollWidth>strip.clientWidth && Math.abs(dx)>Math.abs(dy)*1.4){
        g.type="strip"
      }else{
        stage.classList.add("taking")
        underToken(g.k)?.classList.add("held")
        const rest=Object.entries(filters).filter(([key])=>key!==g.k)
        g.total=rows.filter(r=>rest.every(([k,v])=>matches(r,k,v))).length
      }
    }
    if(g.type==="photo"){
      dragPhoto=g.obj
      dragPhoto.el.classList.add("is-held")
    }
  }
  const a=g.a
  if(g.type==="pan"||g.type==="scroll"||g.type==="members"||g.type==="jump"){
    pan(p.x-g.last.x,p.y-g.last.y,g.type==="scroll"?g.d:null)
  }else if(g.type==="photo"){
    dragPhoto.x=g.pos.x+dx;dragPhoto.y=g.pos.y+dy
    if(spread&&!flat){
      const target=dropCandidate(dragPhoto)
      for(const q of active)q.el.classList.toggle("drop-here",q===target)
      hint(overDepth(p)?"松手取消拖动":target?"松手叠放":dragPhoto.items.length>1?"松手拆开":"")
    }else if(overDepth(p))hint("松手取消拖动")
    else hint("")
    invalidate()
  }else if(g.type==="rotate"){
    const angle=clamp(Math.atan2(p.y-O.y,p.x-O.x),0,HALF)
    const free={angle,nominal:mainLength(g.d)}
    const snap=snapDir(angle)
    hint(snap?"松手叠到"+(snap==="x"?"横轴":"纵轴"):Math.round(angle*180/Math.PI)+"°")
    lastTurn=g.d
    limitAxis(free)
    fields[g.k].float=free;request()
  }else if(g.type==="strip"){
    $("tokens").scrollLeft-=p.x-g.last.x
  }else if(g.type==="unpin"){
    floating(p,g.k)
    hint(takeOut(p)?"松手解除"+names[g.k]+" · "+g.total+" 篇":"↘ 拖回画布")
  }else if(g.type==="brush"){
    if(!pending||Math.abs(normal(a,p))<38&&!overDepth(p))brush(a,g.from,along(a,p))
    if(overDepth(p)||Math.abs(normal(a,p))>38)floating(p)
  }else if(g.type==="slice"&&pending)floating(p)
  g.last=p
}
const snapDir=angle=>Math.abs(angle)<snapAngle?"x":Math.abs(angle-HALF)<snapAngle?"y":null
function tap(g,e){
  const {k,type,d,obj,a}=g
  if(type==="promote")promote(d,k)
  else if(type==="rotate")filterDialog(k)
  else if(type==="unpin")unpin(k)
  else if(type==="depth"||type==="slice")pin()
  else if(type==="members")index(obj.items,true)
  else if(type==="jump")select(rows[g.jump],true)
  else if(type==="photo"){
    if(level!=="print"){
      const target=level==="index" ? .43 : 1
      zoomAt(g.p,target/zoom)
      select(obj.r,true)
    }else toggle(obj.r)
  }else if(type==="brush"||type==="scroll") {
    const v=g.val!==""&&g.val!=null?at(a.key,d,Number(g.val)):g.from
    brush(a,v,v)
  }else if(type==="pan"){
    if(lastPoint&&dist(lastPoint,g.p)<27&&e.timeStamp-lastTap<340){
      zoomAt(g.p,1.65);lastTap=0
    }else{lastTap=e.timeStamp;lastPoint=g.p;deselect()}
  }
}
function finish(e){
  if(!fingers.has(e.pointerId))return
  fingers.delete(e.pointerId)
  if(fingers.size<2)swipe=null
  if(!fingers.size)suppressTap=false
  if(!grab||grab.id!==e.pointerId)return
  const g=grab,p=local(e)
  if(e.type==="pointercancel"||e.type==="lostpointercapture"){
    if(g.moved&&g.type==="rotate")fields[g.k].float=g.a.nominal?g.a:null
    clearBrush();clearGrab();request();return
  }
  if(!g.moved)tap(g,e)
  else if(g.type==="photo"&&spread&&!flat&&!overDepth(p)){
    dropPrint(g.obj)
  }else if(g.type==="rotate"){
    const target=snapDir(fields[g.k].float.angle)
    if(target)dock(g.d,target)
  }else if(g.type==="unpin"){
    if(takeOut(p))unpin(g.k)
  }else if((g.type==="slice"||g.type==="brush")&&pending&&overDepth(p))pin()
  clearGrab()
}
stage.addEventListener("pointerdown",start)
stage.addEventListener("pointermove",change)
for(const type of ["pointerup","pointercancel","lostpointercapture"])stage.addEventListener(type,finish)
stage.addEventListener("click",e=>{
  if(e.detail!==0)return
  if(under(e)?.action==="unpin"){unpin(under(e).k);return}
  if(under(e)?.action==="jump"){select(rows[under(e).jump],true);return}
  const el=e.target.closest(".plate")
  if(el){
    const obj=nodes.get(Number(el.dataset.id))
    if(e.target.closest(".members"))index(obj.items,true)
    else toggle(obj.r)
  }
})
stage.addEventListener("wheel",e=>{
  interrupt()
  if(e.metaKey||e.altKey||grab||swipe||safariScale)return
  e.preventDefault()
  const p=local(e),hit=under(e)
  if(hit?.action==="unpin"){$("tokens").scrollLeft+=e.deltaX||e.deltaY;return}
  const d=hit?.d||null,delta=e.deltaMode===1?e.deltaY*16:e.deltaMode===2?e.deltaY*H:e.deltaY
  // A trackpad pinch on Chromium produces ctrl+wheel. Plain pixel deltas
  // on two axes are a pan. A notched wheel normally reports lines or ~100px.
  // Keep a whole wheel burst in one mode, including the small inertial tail.
  if(e.timeStamp-lastWheel>220 || !wheelKind)wheelKind="unknown"
  lastWheel=e.timeStamp
  if(e.deltaX || e.shiftKey)wheelKind="pan"
  else if(wheelKind==="unknown" && !e.ctrlKey){
    wheelKind=e.deltaMode!==0 || (Math.abs(delta)>=48&&Number.isInteger(delta)) ? "zoom" : "pan"
  }
  if(e.ctrlKey || wheelKind==="zoom") {
    zoomAt(p,Math.exp(-clamp(delta*(e.ctrlKey ? .011 : .00245),-.47,.47)),d)
  }else if(d){
    const a=axis(d),n=Math.abs(e.deltaX)>Math.abs(delta)?e.deltaX:delta
    pan(-n*a.dx,-n*a.dy,d)
  }else pan(e.shiftKey?-delta:-e.deltaX,e.shiftKey?0:-delta)
},{passive:false})
for(const name of ["gesturestart","gesturechange","gestureend"]){
  stage.addEventListener(name,e=>{
    if(fingers.size>=2)return
    e.preventDefault()
    if(name==="gesturestart")safariScale=1
    else if(name==="gestureend")safariScale=0
    else if(safariScale&&e.scale>0) {
      const p=Number.isFinite(e.clientX)?local(e):centerPoint()
      zoomAt(p,e.scale/safariScale,under(e)?.d);safariScale=e.scale
    }
  },{passive:false})
}
document.addEventListener("keydown",e=>{
  if($("picker").open||e.ctrlKey||e.metaKey||e.altKey||e.target.closest("input,textarea,select"))return
  if(e.target!==$("walk")||e.key==="Escape")interrupt()
  if(e.key==="/"){
    e.preventDefault();e.stopImmediatePropagation();index();return
  }
  if(e.key==="Escape"){
    if(!pending&&!grab)deselect()
    clearBrush();clearGrab();request();return
  }
  const key=e.target.closest("[data-axis]")?.dataset
  if(key&&(e.key==="Enter"||e.key===" ")){
    e.preventDefault()
    promote(key.d,key.axis)
    if(e.key===" ")dock(key.d,side(key.d))
    return
  }
  if(["=","+","-","0"].includes(e.key)){
    e.preventDefault()
    if(e.key==="0")reset()
    else zoomAt(centerPoint(),e.key==="-"?1/1.32:1.32)
  }
  if(stage.contains(e.target)&&e.key.startsWith("Arrow")){
    e.preventDefault()
    pan(({ArrowLeft:95,ArrowRight:-95})[e.key]||0,({ArrowUp:95,ArrowDown:-95})[e.key]||0)
  }
},true)
window.addEventListener("blur",()=>{swipe=null;safariScale=0;suppressTap=false;fingers.clear();clearGrab()})
new ResizeObserver(resize).observe(stage)
resize()
})()
