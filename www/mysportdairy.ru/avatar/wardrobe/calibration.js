// Approximate local linear geometry fit. Never estimates weight, body fat or muscle mass.
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export function fitLinear(c,request,visual=false,gender='male') {
  const allowed=new Set([...c.keys,'height','weight','fat','muscle']);
  for(const [k,v] of Object.entries(request)) if(!allowed.has(k)||!Number.isFinite(v)||v<=0)throw Error('Проверьте положительные значения замеров.');
  if(request.fat>=100||request.muscle>request.weight)throw Error('Проверьте показатели состава тела.');
  const scale=(request.height??c.height)/c.height;
  if(scale<.8||scale>1.2)throw Error('Рост за пределами поддерживаемого диапазона модели.');
  const prior=new Array(4).fill(0);
  if(visual){const ref=(gender==='male'?75:60)*(c.height*scale/(gender==='male'?175:160))**2;
    if(request.weight){prior[0]=clamp((1-request.weight/ref)*1.25,0,.65);prior[2]=clamp((request.weight/ref-1)*1.25,0,.65)}
    if(request.muscle)prior[1]=clamp((request.muscle/(gender==='male'?32:24)-.75)*.6,0,.65);
    if(request.fat)prior[3]=clamp((request.fat-(gender==='male'?18:25))/25,0,.65);
  }
  const n=c.keys.length, selected=c.keys.map((k,i)=>i).filter(i=>Object.hasOwn(request,c.keys[i]));
  const base=c.base.map((b,i)=>b+prior.reduce((a,w,j)=>a+w*c.jacobian[i][n+j],0));
  const w=new Array(n).fill(0), residual=base.map((v,i)=>v-(request[c.keys[i]]??v)/scale);
  // Bounded coordinate descent for regularized least-squares on the precomputed Jacobian.
  for(let iter=0;iter<180;iter++){let change=0;for(let j=0;j<n;j++){
    let gradient=.1225*w[j],norm=.1225;for(const i of selected){const a=c.jacobian[i][j];gradient+=a*residual[i];norm+=a*a;}
    const next=clamp(w[j]-gradient/norm,-.85,1),d=next-w[j];w[j]=next;change=Math.max(change,Math.abs(d));for(const i of selected)residual[i]+=c.jacobian[i][j]*d;
  }if(change<1e-7)break;}
  const weights=Object.fromEntries([...w,...prior].map((v,i)=>[c.names[i],v]).filter(([,v])=>Math.abs(v)>1e-6));
  const residuals=Object.fromEntries(selected.map(i=>[c.keys[i],residual[i]*scale]));if(request.height)residuals.height=c.height*scale-request.height;
  return {scale,weights,residuals};
}
