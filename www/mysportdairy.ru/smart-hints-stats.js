/* Descriptive insights only. No training prescriptions or private data sent to server. */
const shift=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const validDay=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d));
const fmt=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1}).format(n);
export function deriveInsights({workouts=[],entries=[],achievement=null,today,getExercise=()=>null}={}){
 const out={};if(!validDay(today))return out;
 const rows=workouts.filter(w=>validDay(w.date)&&w.date<=today);
 const recent=shift(today,-29),prior=shift(today,-59),groups=new Map();
 for(const w of rows){
  if(w.date<prior)continue;
  for(const item of w.items??[]){
   if(!item.id||(item.tracking??'strength')!=='strength')continue;
   const values=(item.sets??[]).filter(s=>s.completed!==false&&!s.drop&&Number.isFinite(s.kg)&&s.kg>0&&Number.isFinite(s.reps)&&s.reps>0).map(s=>s.kg);
   if(!values.length)continue;
   const g=groups.get(item.id)??[new Map(),new Map()],bucket=g[w.date>=recent?1:0];
   bucket.set(w.date,Math.max(bucket.get(w.date)??0,...values));groups.set(item.id,g);
  }
 }
 const growth=[];
 for(const [id,[old,now]] of groups){
  if(old.size<2||now.size<2)continue;
  const from=Math.max(...old.values()),to=Math.max(...now.values()),pct=(to/from-1)*100,name=getExercise(id)?.name;
  if(name&&pct>=2&&Math.round(pct*10)>0)growth.push({id,name,from,to,pct});
 }
 growth.sort((a,b)=>b.pct-a.pct||String(a.id).localeCompare(String(b.id)));
 if(growth.length){const g=growth[0];out['insight-weight']=g.name+': максимальный записанный вес за последние 30 дней — '+fmt(g.to)+' кг, против '+fmt(g.from)+' кг за предыдущие 30 дней (+'+fmt(g.pct)+'%).';}
 const monday=shift(today,-((new Date(today+'T00:00:00Z').getUTCDay()+6)%7)),start=shift(monday,-7),end=shift(monday,-1);
 const week=entries.filter(x=>validDay(x.date)&&x.date>=start&&x.date<=end);
 if(week.length>=2&&week.every(x=>x.status==='done'))out['insight-plan']='За прошлую календарную неделю выполнены все запланированные тренировки: '+week.length+' из '+week.length+'.';
 const recentRows=rows.filter(w=>w.date>=shift(today,-6));
 const counts=new Map();
 for(const w of recentRows)for(const item of w.items??[]){
  const group=getExercise(item.id)?.group;
  if(!group)continue;
  const count=(item.sets??[]).filter(s=>s.completed!==false&&!s.drop&&['reps','seconds','meters'].some(k=>Number.isFinite(s[k])&&s[k]>0)).length;
  if(count)counts.set(group,(counts.get(group)??0)+count);
 }
 const ranked=[...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
 if(recentRows.length>=2&&ranked.length>=2&&ranked[0][1]>ranked[1][1])out['insight-load']='За последние 7 дней больше всего записанных обычных подходов в группе «'+ranked[0][0]+'»: '+ranked[0][1]+'. Это число подходов, а не оценка восстановления мышц.';
 const next=achievement?.next,target=next?.target,count=achievement?.values?.count;
 if(Number.isInteger(target)&&Number.isInteger(count)&&target-count>=1&&target-count<=3&&next.name)out['insight-level']='До уровня «'+next.name+'» осталось тренировок: '+(target-count)+'.';
 return out;
}
