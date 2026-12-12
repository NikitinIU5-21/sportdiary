// Optional visual annotation; never used to count or validate a recorded set.
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
export function setCompletionMark(key,checked,exerciseName,ordinal){
 return '<label class="set-completion"><input class="sr" type="checkbox" name="done-'+esc(key)+'" '+(checked?"checked":"")+' aria-label="'+esc(exerciseName+", подход "+ordinal+": личная отметка")+'"><span class="set-completion-icon" aria-hidden="true"></span></label>';
}
// The carry tracking type accepts weight and either seconds or meters, like server validation.
export function hasRecordedMetrics(set,fields){
 if(!set||!Array.isArray(fields)||!fields.length)return false;
 const valid=k=>Number.isFinite(set[k])&&(k==="kg"?set[k]>=0:set[k]>0)&&(!["reps","seconds"].includes(k)||Number.isInteger(set[k]));
 if(fields.length===3&&["kg","seconds","meters"].every(k=>fields.includes(k)))return valid("kg")&&(valid("seconds")||valid("meters"))&&fields.every(k=>set[k]==null||valid(k));
 return fields.every(valid);
}
