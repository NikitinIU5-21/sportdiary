/* Pure rendering component shared by the workout editor and isolated tutorial. */
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
export const trackingNames=Object.freeze({kg:"Вес, кг",reps:"Повторы",seconds:"Время, с",meters:"Дистанция, м"});
export function formatDuration(seconds){
 if(seconds==null||seconds==="")return "";
 const n=Number(seconds);
 if(!Number.isSafeInteger(n)||n<0)return "";
 return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(v=>String(v).padStart(2,"0")).join(":");
}
export function parseDuration(value){
 if(typeof value!=="string"||!/^\d{1,2}:[0-5]\d:[0-5]\d$/.test(value))return null;
 const [h,m,s]=value.split(":").map(Number),total=h*3600+m*60+s;
 return total>=1&&total<=86400?total:null;
}
export function setTableHead(keys,{hms=false}={}){
 return '<thead><tr><th scope="col">Подход</th>'+keys.map(k=>'<th scope=col>'+(k==='seconds'&&hms?'Время, ч:м:с':trackingNames[k])+'</th>').join('')+'<th scope="col"><span class="sr">Действия</span></th></tr></thead>';
}
export function setMetricInput(k,key,value,exerciseName,ordinal,{required=false,max=null,hms=false}={}){
 if(!Object.hasOwn(trackingNames,k))throw new TypeError('Unknown metric');
 const label=trackingNames[k]+': '+exerciseName+', подход '+ordinal;
 if(k==="seconds"&&hms){
  const title="Часы:минуты:секунды, например 01:05:30 (до 24:00:00)";
  const pattern="(?!(?:0|00):00:00$)(?:(?:[01]?[0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]|24:00:00)";
  return '<input class="duration-hms" aria-label="'+esc('Время (часы:минуты:секунды): '+exerciseName+', подход '+ordinal)+'" name="'+esc(k+'-'+key)+'" type="text" inputmode="text" autocomplete="off" spellcheck="false" maxlength="8" placeholder="00:00:00" title="'+esc(title)+'" pattern="'+esc(pattern)+'" value="'+esc(formatDuration(value))+'" '+(required?'required':'')+'>';
 }
 return '<input aria-label="'+esc(label)+'" name="'+esc(k+'-'+key)+'" type="number" step="'+(["kg","meters"].includes(k)?"any":"1")+'" min="'+(k==="kg"?0:1)+'" inputmode="decimal" value="'+esc(value)+'" '+(required?'required':'')+(Number.isFinite(max)?' max="'+max+'"':'')+'>';
}
