// Subdivide the MDS plane into staggered, collision-free photo positions.
// Packing is independent of camera coordinates, window size and zoom.
function articleMap(rows) {
  const n=rows.length
  const points=new Map(),edges=[],links=new Map()
  if(!n)return {points,edges,links}
  // Cut staggered rows from an ellipse to keep more room at the periphery.
  const height=Math.max(1,Math.round(Math.sqrt(n*1.08)))
  const widths=Array.from({length:height},(_,i)=>Math.sqrt(1-((i+.5)*2/height-1)**2))
  const mass=widths.reduce((a,b)=>a+b,0)
  let offset=0
  const sorted=rows.slice().sort((a,b)=>a.plane[1]-b.plane[1]||a.id-b.id)
  for(let i=0;i<height;i++){
    const stop=offset+widths[i]*n/mass
    const band=sorted.slice(Math.round(offset),Math.round(stop))
    offset=stop
    band.sort((a,b)=>a.plane[0]-b.plane[0]||a.id-b.id)
    band.forEach((r,j)=>{
      const jitter=Math.sin((r.id+1)*17.4)
      points.set(r.id,{x:j-(band.length-1)/2+(i%2 ? .21 : -.21)+.034*jitter,
                       y:i-(height-1)/2+.04*Math.cos(r.id*7.6)})
      links.set(r.id,[])
    })
  }
  // A maximum-weight spanning tree keeps even a filtered subset connected.
  // Distinguish fallback links across gaps from actual semantic neighbors.
  const scored=rows.map(r=>new Map(r.near.map(([id,w])=>[id,w])))
  const candidates=[]
  for(let i=1;i<n;i++)for(let j=0;j<i;j++){
    const a=rows[i].id,b=rows[j].id
    const p=points.get(a),q=points.get(b)
    const d=Math.hypot(p.x-q.x,p.y-q.y)
    const similarity=scored[i].get(b)||scored[j].get(a)||0
    const weight=(similarity+.065)/(1+.48*d*d)
    candidates.push({a,b,weight,similarity})
  }
  candidates.sort((a,b)=>b.weight-a.weight||a.a-b.a||a.b-b.b)
  const parents=new Map(rows.map(r=>[r.id,r.id]))
  function find(i){
    while(i!==parents.get(i)){parents.set(i,parents.get(parents.get(i)));i=parents.get(i)}
    return i
  }
  const add=e=>{
    const {a,b,weight}=e
    edges.push(e)
    links.get(a).push([b,weight]);links.get(b).push([a,weight])
  }
  for(const e of candidates){
    const a=find(e.a),b=find(e.b)
    if(a===b)continue
    parents.set(a,b);add(e)
    if(edges.length===n-1)break
  }
  for(const e of candidates){
    const a=links.get(e.a),b=links.get(e.b)
    if(Math.min(a.length,b.length)>=2||Math.max(a.length,b.length)>=4)continue
    if(!a.some(([id])=>id===e.b))add(e)
  }
  return {points,edges,links}
}

// A weighted walk favors relationships, with a short memory to avoid
// alternating forever between two neighbors. Never jump outside a slice.
function walkNeighbor(links,id,recent,random=Math.random) {
  const candidates=links.get(id)||[]
  const fresh=candidates.filter(([other])=>!recent.includes(other))
  const onward=candidates.filter(([other])=>other!==recent.at(-1))
  const group=fresh.length?fresh:onward.length?onward:candidates
  let value=random()*group.reduce((sum,[,w])=>sum+w,0)
  for(const [other,w] of group)if((value-=w)<=0)return other
  return group.at(-1)?.[0]??id
}
