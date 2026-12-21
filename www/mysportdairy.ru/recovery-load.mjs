// Read-only aggregation of completed diary records. Not a physiological recovery score.
function calendarDate(value){if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return NaN;const n=Date.parse(value+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===value?n:NaN;}
export function aggregateRecoveryLoad({workouts, getExercise, areaOptions, exerciseAnatomicalAreas, activityKind, today, period=7}) {
  if (![7,30].includes(period)) throw new RangeError('Unsupported recovery period');
  const end=calendarDate(today);
  if (!Number.isFinite(end)) throw new RangeError('Invalid date');
  const start=end-(period-1)*86400000;
  const areas=Object.fromEntries(areaOptions.map(([id])=>[id,{strength:0,cardio:0,mobility:0}]));
  let sessions=0,unmapped=0;
  for (const workout of workouts??[]) {
    const date=calendarDate(workout.date);
    if (!Number.isFinite(date)||date<start||date>end) continue;
    sessions++;
    for (const item of workout.items??[]) {
      const exercise=getExercise(item.id);
      if (!exercise) {unmapped++;continue;}
      const kind=activityKind(exercise);
      const sets=Array.isArray(item.sets)?item.sets.filter(s=>s&&!s.drop).length:0;
      const weights=new Map();
      for (const [role,weight] of [['primary',1],['secondary',0.5],['stabilizer',0.25]]) {
        for (const id of exerciseAnatomicalAreas(exercise,role)) {
          if (Object.hasOwn(areas,id)) weights.set(id,Math.max(weights.get(id)??0,weight));
        }
      }
      if (!weights.size) {unmapped++;continue;}
      for (const [id,weight] of weights) {
        if (kind==='strength') areas[id].strength+=sets*weight;
        else if (kind==='cardio'||kind==='mobility') areas[id][kind]+=sets;
      }
    }
  }
  return {period,sessions,unmapped,areas};
}
