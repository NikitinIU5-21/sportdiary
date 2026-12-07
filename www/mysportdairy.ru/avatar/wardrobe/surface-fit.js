// Geometric clearance correction in bind-space metres; not physical cloth simulation.
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const add=(a,b,s)=>a.map((v,i)=>v+b[i]*s),xyz=(a,i)=>[a[i*3],a[i*3+1],a[i*3+2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function closest(p,a,b,c){
  const ab=sub(b,a),ac=sub(c,a),ap=sub(p,a),d1=dot(ab,ap),d2=dot(ac,ap);
  if(d1<=0&&d2<=0)return a;
  const bp=sub(p,b),d3=dot(ab,bp),d4=dot(ac,bp);
  if(d3>=0&&d4<=d3)return b;
  const vc=d1*d4-d3*d2;
  if(vc<=0&&d1>=0&&d3<=0)return add(a,ab,d1/(d1-d3));
  const cp=sub(p,c),d5=dot(ab,cp),d6=dot(ac,cp);
  if(d6>=0&&d5<=d6)return c;
  const vb=d5*d2-d1*d6;
  if(vb<=0&&d2>=0&&d6<=0)return add(a,ac,d2/(d2-d6));
  const va=d3*d6-d5*d4;
  if(va<=0&&d4-d3>=0&&d5-d6>=0)return add(b,sub(c,b),(d4-d3)/(d4-d3+d5-d6));
  const q=1/(va+vb+vc);return add(add(a,ab,vb*q),ac,vc*q);
}
function boxDistance(p,node){
  let d=0;for(let i=0;i<3;i++){const x=Math.max(node.lo[i]-p[i],0,p[i]-node.hi[i]);d+=x*x}return d;
}
export function buildSurface(positions,indices){
  if(positions.length%3||indices.length%3)throw Error('Invalid triangle geometry');
  const triangles=[];
  for(let i=0;i<indices.length;i+=3){
    const ids=[indices[i],indices[i+1],indices[i+2]];
    if(ids.some(x=>!Number.isInteger(x)||x<0||x*3+2>=positions.length))throw Error('Invalid triangle index');
    const [a,b,c]=ids.map(x=>xyz(positions,x));
    if(![...a,...b,...c].every(Number.isFinite))throw Error('Invalid triangle position');
    let normal=cross(sub(b,a),sub(c,a)),length=Math.sqrt(dot(normal,normal));if(length<1e-10)continue;
    normal=normal.map(v=>v/length);
    const lo=a.map((v,k)=>Math.min(v,b[k],c[k])),hi=a.map((v,k)=>Math.max(v,b[k],c[k]));
    triangles.push({a,b,c,normal,lo,hi,mid:lo.map((v,k)=>(v+hi[k])*.5)});
  }
  function build(items){
    const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    for(const t of items)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],t.lo[k]);hi[k]=Math.max(hi[k],t.hi[k])}
    if(items.length<=12)return{lo,hi,items};
    const axis=hi.map((v,i)=>v-lo[i]).reduce((best,v,i,all)=>v>all[best]?i:best,0);
    items.sort((a,b)=>a.mid[axis]-b.mid[axis]);const mid=items.length>>1;
    return{lo,hi,left:build(items.slice(0,mid)),right:build(items.slice(mid))};
  }
  const root=triangles.length?build(triangles):null;
  return {nearest(p,maxDistance=.08){
    if(!root)return null;let best=null,best2=maxDistance**2;
    function walk(node){
      if(boxDistance(p,node)>best2)return;
      if(node.items){for(const t of node.items){
        if(boxDistance(p,t)>best2)continue;
        const q=closest(p,t.a,t.b,t.c),d=sub(p,q),d2=dot(d,d);
        if(d2<best2){best2=d2;best={point:q,normal:t.normal,signed:dot(d,t.normal),distance:Math.sqrt(d2)}}
      }return}
      const l=node.left,r=node.right;if(boxDistance(p,l)<boxDistance(p,r)){walk(l);walk(r)}else{walk(r);walk(l)}
    }walk(root);return best;
  }};
}
export function correctSurface(positions,normals,surfaces,{clearance=.002,limit=.025,scale=1}={}){
  if(!Number.isFinite(scale)||scale<=0||positions.length!==normals.length)throw Error('Invalid fit data');
  const gap=clearance/scale,cap=limit/scale,threshold=.001/scale;
  const stats={vertices:positions.length/3,initialViolations:0,corrected:0,unresolved:0,deepestMm:0,maxShiftMm:0,unmatched:0};
  function violations(p,n){
    const out=[];let matched=false;
    for(const surface of surfaces){
      const hit=surface.tree.nearest(p,surface.range??.08);
      if(!hit)continue;
      if(!surface.layer)matched=true;
      // Open cloth is not a volume: ignore unrelated back-facing layers.
      if(surface.layer&&dot(hit.normal,n)<.35)continue;
      const deficit=gap-hit.signed;
      if(deficit>threshold)out.push({hit,deficit});
    }
    out.sort((a,b)=>b.deficit-a.deficit);return {out,matched,score:out.reduce((s,x)=>s+x.deficit*x.deficit,0)};
  }
  for(let i=0;i<positions.length/3;i++){
    let p=xyz(positions,i),n=xyz(normals,i);
    if(![...p,...n].every(Number.isFinite))throw Error('Nonfinite garment vertex');
    const origin=p.slice(),initial=violations(p,n);let now=initial;
    if(initial.out.length)stats.initialViolations++;
    for(let pass=0;pass<4;pass++){
      const issue=now.out[0];if(!issue)break;
      const shift=sub(p,origin),used=Math.sqrt(dot(shift,shift)),step=Math.min(issue.deficit,Math.max(0,cap-used));
      if(step<=1e-7)break;
      const candidate=add(p,issue.hit.normal,step),next=violations(candidate,n);
      if(!next.matched||next.score>=now.score-1e-12||next.out.length>now.out.length)break;
      p=candidate;now=next;
    }
    for(let k=0;k<3;k++)positions[i*3+k]=p[k];
    const d=sub(p,origin),shift=Math.sqrt(dot(d,d))*scale*1000;
    stats.maxShiftMm=Math.max(stats.maxShiftMm,shift);if(shift>.0001)stats.corrected++;
    if(!now.matched)stats.unmatched++;
    if(now.out.length){stats.unresolved++;stats.deepestMm=Math.max(stats.deepestMm,now.out[0].deficit*scale*1000)}
  }
  return stats;
}
export const fitOrder=['underTop','underBottom','underOutfit','socks','arms','top','bottom','outfit','shoes'];
export const innerSlots={top:['underTop','underOutfit','arms'],bottom:['underBottom','underOutfit','socks'],outfit:['underTop','underBottom','underOutfit','arms','socks'],shoes:['socks']};
export function fitLayers(body,garments,scale=1){
  const tree=buildSurface(body.positions,body.indices),layers=new Map(),reports=[];
  for(const slot of fitOrder){
    const g=garments.find(x=>x.slot===slot);if(!g)continue;
    const surfaces=[{tree},...(innerSlots[slot]||[]).filter(k=>layers.has(k)).map(k=>({tree:layers.get(k),layer:true,range:.018}))];
    const stats=correctSurface(g.positions,g.normals,surfaces,{scale});
    if(fitOrder.some(k=>innerSlots[k]?.includes(slot)&&garments.some(x=>x.slot===k)))layers.set(slot,buildSurface(g.positions,g.indices));
    reports.push({slot,positions:g.positions,stats});
  }return reports;
}
