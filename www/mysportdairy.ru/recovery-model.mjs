// Observed training history, not physiological readiness.
export function describeRecovery({dailyLoads=[],journal=null,historyAvailable=false}={}){
 const valid=dailyLoads.filter(x=>Number.isInteger(x.daysAgo)&&x.daysAgo>=0&&Number.isFinite(x.strength)&&x.strength>0);
 const daysSinceLoad=valid.length?Math.min(...valid.map(x=>x.daysAgo)):null;
 const recentLoad=valid.filter(x=>x.daysAgo<7).reduce((sum,x)=>sum+x.strength,0);
 return {
  status:!historyAvailable?'unavailable':daysSinceLoad===null?'no-observed-load':'observed',
  daysSinceLoad:historyAvailable?daysSinceLoad:null,
  recentLoad:historyAvailable?recentLoad:null,
  readiness:null,
  journal:journal?{sleepMinutes:journal.sleepMinutes??null,fatigue:journal.fatigue??null,soreness:journal.soreness??null,energy:journal.energy??null}:null
 };
}

export function describeRecoveryAreas({areaOptions,dailyLoads=[],journal=null,historyAvailable=false}){
 return Object.fromEntries(areaOptions.map(([id])=>[id,describeRecovery({
  dailyLoads:dailyLoads.map(day=>({daysAgo:day.daysAgo,strength:day.areas?.[id]?.strength??0})),
  journal,historyAvailable
 })]));
}
