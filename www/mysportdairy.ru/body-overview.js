// Pure, date-aware overview summaries. A missing measurement is never zero.
const ms=86400000;
export function metricHistory(rows,key,today){
 const now=Date.parse(today);
 return rows.filter(r=>Number.isFinite(Date.parse(r.day))&&Date.parse(r.day)<=now&&Number.isFinite(r.values?.[key])&&r.values[key]>0).sort((a,b)=>a.day.localeCompare(b.day)).map(r=>({day:r.day,value:r.values[key]}));
}
export function metricSummary(rows,key,today,days=30){
 const all=metricHistory(rows,key,today),latest=all.at(-1)??null;
 const recent=all.filter(r=>Date.parse(r.day)>=Date.parse(today)-days*ms);
 const delta=recent.length>=2?recent.at(-1).value-recent[0].value:null;
 return {latest,recent,delta,from:recent[0]?.day??null,to:recent.at(-1)?.day??null};
}
export function overviewKeys(fields,selected){
 const priority=['weight','muscle','fat','waist','chest','hips','bicepsL','bicepsR'];
 return [...new Set([...priority,...Object.keys(fields)])].filter(k=>Object.hasOwn(fields,k)&&selected.includes(k));
}
export function sparkPoints(points,width=300,height=72){
 if(!points.length)return [];
 const vals=points.map(p=>p.value),lo=Math.min(...vals),hi=Math.max(...vals),a=Date.parse(points[0].day),b=Date.parse(points.at(-1).day);
 return points.map(p=>[b>a?8+(Date.parse(p.day)-a)/(b-a)*(width-16):width/2,hi>lo?8+(hi-p.value)/(hi-lo)*(height-16):height/2]);
}
