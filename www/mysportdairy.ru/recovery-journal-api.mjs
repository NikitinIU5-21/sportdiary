import {validateRecoveryJournal} from './recovery-journal.mjs?v=1';
export function createRecoveryJournalApi(request){
 if(typeof request!=='function')throw new TypeError('Request adapter required');
 const endpoint='recovery/journal';
 const dayKey=day=>{if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day))throw new RangeError('Invalid day');const t=Date.parse(day+'T00:00:00Z');if(Number(day.slice(0,4))<1000||!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==day)throw new RangeError('Invalid day');return day;};
 const rev=(n,min)=>{if(!Number.isSafeInteger(n)||n<min)throw new RangeError('Invalid revision');return n;};
 return {
  async read(day){return (await request(endpoint+'?day='+encodeURIComponent(dayKey(day)))).journal;},
  async save(day,data,revision=0){return (await request(endpoint,{action:'save',day:dayKey(day),data:validateRecoveryJournal(data),revision:rev(revision,0)})).journal;},
  async remove(day,revision){return (await request(endpoint,{action:'delete',day:dayKey(day),revision:rev(revision,1)})).journal;}
 };
}
