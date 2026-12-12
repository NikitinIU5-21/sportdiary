/* Pure rendering component shared by the workout editor and isolated tutorial. */
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
export const trackingNames=Object.freeze({kg:"Вес, кг",reps:"Повторы",seconds:"Время, с",meters:"Дистанция, м"});
export function setTableHead(keys){
 return '<thead><tr><th scope="col">Подход</th>'+keys.map(k=>'<th scope=col>'+trackingNames[k]+'</th>').join('')+'<th scope="col"><span class="sr">Действия</span></th></tr></thead>';
}
export function setMetricInput(k,key,value,exerciseName,ordinal,{required=false,max=null}={}){
 if(!Object.hasOwn(trackingNames,k))throw new TypeError('Unknown metric');
 const label=trackingNames[k]+': '+exerciseName+', подход '+ordinal;
 return '<input aria-label="'+esc(label)+'" name="'+esc(k+'-'+key)+'" type="number" step="'+(["kg","meters"].includes(k)?"any":"1")+'" min="'+(k==="kg"?0:1)+'" inputmode="decimal" value="'+esc(value)+'" '+(required?'required':'')+(Number.isFinite(max)?' max="'+max+'"':'')+'>';
}
