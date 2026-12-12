/* Per-account durable outbox. Remote wins on same-tour conflicts, never replay against a new baseline. */
const names=new Set(['start','resume','step_view','step_complete','paused','skipped','complete']);
const tours=new Set(['main','plan','catalog','history','progress','achievements','body','coach','templates','character']);
const clone=v=>JSON.parse(JSON.stringify(v));
const fingerprint=v=>typeof v?.op==='string'?v.op:v?JSON.stringify([v.status,v.stepId]):null;
const operation=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'-'+Math.random().toString(36).slice(2);
export function createProgressSync({owner,storage,valid=()=>true,get,send,refresh}){
 const key='lift-diary.onboarding.outbox.v1.'+encodeURIComponent(owner);
 let pending={},conflicts=new Set(),busy=null,storageFailed=false;
 try{const saved=JSON.parse(storage?.getItem(key)||'null');if(saved&&typeof saved==='object')for(const [k,v] of Object.entries(saved)){if(tours.has(k)&&v?.change?.tour===k&&typeof v.change.op==='string'&&v.change.events&&typeof v.change.events==='object')pending[k]=v;}}catch{}
 function persist(){try{if(!storage)throw Error();storage.setItem(key,JSON.stringify(pending));}catch{storageFailed=true;}}
 function remote(tour){return get()?.tours?.[tour]??null;}
 function read(tour){return pending[tour]?.change??remote(tour);}
 function record(tour,{status,stepId,draft},event,eventStep=stepId,elapsedMs){
  if(!valid()||!tours.has(tour)||!['in_progress','completed','skipped'].includes(status)||typeof stepId!=='string')return false;
  const old=pending[tour];
  // Never mutate an in-flight operation; newer local events form a successor.
  const inflight=old?.sending===true;
  const events=old&&!inflight?clone(old.change.events):{};
  if(names.has(event)&&typeof eventStep==='string'&&eventStep.length<=60){
   const counts=events[eventStep]??(events[eventStep]={});
   counts[event]=Math.min(1000,(counts[event]??0)+1);
  }
  const timing=old&&!inflight?clone(old.change.timing??{}):{};
  if(event==='step_complete'&&Number.isSafeInteger(elapsedMs)&&elapsedMs>=0&&elapsedMs<=1800000){
   const row=timing[eventStep]??{samples:0,totalMs:0};
   if(row.samples<1000)timing[eventStep]={samples:row.samples+1,totalMs:row.totalMs+elapsedMs};
  }
  const change={kind:'tour',tour,status,stepId,op:operation(),events,timing};
  if(tour==='main'&&status==='in_progress')change.draft=clone(draft??null);
  pending[tour]={base:old?(inflight?old.change.op:old.base):fingerprint(remote(tour)),change};
  // Keep the sent operation durable as a predecessor until acknowledged.
  if(inflight)pending[tour].predecessor={base:old.base,change:old.change};
  else if(old?.predecessor)pending[tour].predecessor=old.predecessor;
  conflicts.delete(tour);persist();return true;
 }
 function flush(){
  if(busy)return busy;
  busy=(async()=>{
   if(!valid())return;
   const online=await refresh();if(online===false||!valid()||!get())return;
   for(const tour of Object.keys(pending)){
    while(valid()&&pending[tour]){
     const entry=pending[tour],part=entry.predecessor??entry;
     const remoteKey=fingerprint(remote(tour));
     if(remoteKey===part.change.op){
      if(entry.predecessor)delete entry.predecessor;else delete pending[tour];persist();continue;
     }
     if(remoteKey!==part.base){delete pending[tour];conflicts.add(tour);persist();break;}
     if(!entry.predecessor){entry.sending=true;persist();}
     try{
      await send(part.change);
      const latest=pending[tour];
      if(latest?.change.op===part.change.op)delete pending[tour];
      else if(latest?.predecessor?.change.op===part.change.op)delete latest.predecessor;
      persist();
     }catch(e){
      // Keep sending=true: an ambiguous failure may already have committed.
      if(e?.status===409){const r=fingerprint(remote(tour));if(r!==part.base&&r!==part.change.op){delete pending[tour];conflicts.add(tour);persist();break;}}
      persist();return; // retry later; no blind overwrite
     }
    }
   }
  })().finally(()=>{busy=null;});
  return busy;
 }
 return Object.freeze({read,record,flush,conflicted:tour=>conflicts.has(tour),pending:tour=>!!pending[tour],storageFailed:()=>storageFailed});
}
