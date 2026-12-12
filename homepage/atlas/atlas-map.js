// Seed the projection from two MDS coordinates. A bounded spring solve
// combines attraction along real links with local repulsion. This runs
// only on entering the map or changing the slice, never on an idle frame.
function seedMap(rows,points) {
  const radius=Math.sqrt(rows.length)*.52
  rows.forEach((r,i)=>points.set(r.id,{x:0,y:0,vx:0,vy:0,i}))
  for(const [index,axis] of ["x","y"].entries()){
    const ranked=rows.slice().sort((a,b)=>a.plane[index]-b.plane[index]||a.id-b.id)
    const mean=ranked.reduce((s,r)=>s+r.plane[index],0)/ranked.length
    const sigma=Math.sqrt(ranked.reduce((s,r)=>s+(r.plane[index]-mean)**2,0)/ranked.length)||1
    ranked.forEach((r,i)=>{
      const q=(2*i+1)/ranked.length-1
      const normal=Math.tanh((r.plane[index]-mean)/sigma)
      const value=(.47*q+.53*normal)*radius+.07*Math.sin((r.id+1)*(index+1)*3.8)
      const p=points.get(r.id)
      p[axis]=p["seed"+axis]=value
    })
  }
}
function relaxMap(points,edges){
  const a=[...points.values()]
  const springs=edges.map(e=>({
    p:points.get(e.a),q:points.get(e.b),
    length:1.27+.88*(1-e.similarity),strength:.021+.092*e.similarity
  }))
  for(let step=0;step<152;step++){
    const settle=step>=128,cool=settle?0:Math.min(1,(128-step)/40)
    if(!settle){
      for(const p of a){
        p.vx=(p.vx+(p.seedx-p.x)*.007-p.x*.004)*.73
        p.vy=(p.vy+(p.seedy-p.y)*.007-p.y*.004)*.73
      }
      for(const {p,q,length,strength} of springs){
        const x=p.x-q.x,y=p.y-q.y,d=Math.sqrt(x*x+y*y)||1
        const f=(1-length/d)*strength
        p.vx-=x*f;p.vy-=y*f;q.vx+=x*f;q.vy+=y*f
      }
      for(const p of a){
        p.x+=Math.max(-.28,Math.min(.28,p.vx))*cool
        p.y+=Math.max(-.28,Math.min(.28,p.vy))*cool
      }
    }
    for(let i=1;i<a.length;i++)for(let j=0;j<i;j++){
      const p=a[i],q=a[j]
      const x=p.x-q.x,y=p.y-q.y,d2=x*x+y*y
      if(d2>(settle?2.1:18))continue
      if(!settle){
        const repel=.031*(1/Math.max(.28,d2)-1/18)
        p.vx+=x*repel;p.vy+=y*repel;q.vx-=x*repel;q.vy-=y*repel
      }
      if(d2>=1.87)continue
      const d=Math.sqrt(d2)||.0001
      const push=.51*Math.max(0,1.32-d)/d
      p.x+=x*push;p.y+=y*push;q.x-=x*push;q.y-=y*push
    }
  }
  const x=a.map(p=>p.x),y=a.map(p=>p.y)
  const cx=(Math.min(...x)+Math.max(...x))/2,cy=(Math.min(...y)+Math.max(...y))/2
  for(const p of a){p.x-=cx;p.y-=cy}
}

function articleMap(rows) {
  const n=rows.length
  const points=new Map(),edges=[],links=new Map()
  if(!n)return {points,edges,links}
  seedMap(rows,points)
  for(const r of rows)links.set(r.id,[])
  // A maximum-weight spanning tree keeps even a filtered subset connected.
  // Distinguish fallback links across gaps from actual semantic neighbors.
  const scored=rows.map(r=>new Map(r.near.map(([id,w])=>[id,w])))
  const candidates=[]
  for(let i=1;i<n;i++)for(let j=0;j<i;j++){
    const a=rows[i].id,b=rows[j].id
    const p=points.get(a),q=points.get(b)
    const d=Math.hypot(p.x-q.x,p.y-q.y)
    const similarity=scored[i].get(b)||scored[j].get(a)||0
    const weight=(similarity+.034)/(1+.22*d*d)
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
  relaxMap(points,edges)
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
