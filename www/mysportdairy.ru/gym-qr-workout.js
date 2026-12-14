export function qrDraftChoices(entries){
 return entries.filter(e=>e&&e.kind==="workout"&&!e.editing&&!e.shared&&typeof e.id==="string"&&Array.isArray(e.items));
}
export function qrAppend(entry,exercise,tracking,fields){
 if(!entry||entry.kind!=="workout"||entry.editing||entry.shared||!exercise||exercise.archived||exercise.removed||exercise.personal||!Array.isArray(entry.items)||!Array.isArray(fields)||!fields.length)throw Error("Упражнение или тренировка недоступны.");
 if(entry.items.some(i=>i.id===exercise.id))return false;
 entry.items.push({id:exercise.id,tracking,sets:[Object.fromEntries(fields.map(k=>[k,null]))]});return true;
}
export function qrPrevious(sets,format){
 return Array.isArray(sets)?sets.filter(s=>s&&["kg","reps","seconds","meters"].some(k=>typeof s[k]==="number"&&Number.isFinite(s[k]))).slice(0,5).map(format):[];
}
