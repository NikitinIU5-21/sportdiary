import {licensedImages} from "./exercise-licensed-data.js?v=20261209-media1";
const aliases={
 "bench":["жим лежа","bench press"],"squat":["присед","присед со штангой","squat"],
 "pulldown":["вертикальная тяга","тяга к груди","lat pulldown"],
 "default-deadlift":["становая","deadlift"],"default-romanian-deadlift":["румынка","рдл"],
 "default-hip-thrust":["хип траст","hip thrust"],"default-barbell-row":["тяга к поясу","barbell row"],
 "default-lateral-raise":["махи в стороны","разведения в стороны"]
};
export const normalizeExercise=v=>String(v??"").trim().toLocaleLowerCase("ru").replaceAll("ё","е");
export function matchesExercise(item,query){
 const hay=normalizeExercise([item.name,...(item.personal?[]:aliases[item.id]??[])].join(" "));
 return normalizeExercise(query).split(/\s+/).every(word=>hay.includes(word));
}
export function equipment(item){
 if(!item.personal&&item.group==="Растяжка и мобильность"&&item.id?.startsWith("stretch-"))return "Собственный вес";
 const n=normalizeExercise(item.name);
 if(/смит|тренажер|гравитрон|бабочка|т грифа|гакк|жим ногами/.test(n))return "Тренажёр";
 if(/блок|кроссовер|канат/.test(n))return "Блок";
 if(/гантел/.test(n))return "Гантели";
 if(/штанг|гриф/.test(n))return "Штанга";
 if(/гир/.test(n))return "Гиря";
 if(/планк|отжиман|подтягиван|собственным весом/.test(n))return "Собственный вес";
 return "Другое";
}
export function gallery(item){
 return item.personal ? [] : (licensedImages[item.id] ?? []);
}

// Movement families are explicit: a muscle group alone does not imply interchangeability.
const alternativeFamilies=[
 ["bench","default-dumbbell-bench","default-chest-press"],
 ["default-incline-barbell","default-incline-dumbbell"],
 ["default-dumbbell-fly","default-cable-fly","default-pec-deck"],
 ["pulldown","default-neutral-pulldown","default-assisted-pullup","default-weighted-pullup"],
 ["default-barbell-row","default-dumbbell-row","default-cable-row"],
 ["squat","default-front-squat","default-goblet-squat","default-leg-press","default-hack-squat"],
 ["default-dumbbell-lunge","default-bulgarian-split-squat"],
 ["default-leg-curl","default-seated-leg-curl"],
 ["default-standing-calf","default-seated-calf"],
 ["default-overhead-press","default-seated-dumbbell-press"],
 ["default-lateral-raise","default-cable-lateral-raise"],
 ["default-rear-delt-fly","default-reverse-pec-deck"],
 ["default-barbell-curl","default-dumbbell-curl","default-ez-curl","default-preacher-curl","default-incline-dumbbell-curl"],
 ["default-triceps-pushdown","default-rope-pushdown"],
 ["default-skullcrusher","default-overhead-triceps-rope"],
 ["default-cable-crunch","default-machine-crunch","default-decline-crunch"]
];
export function alternatives(item,items,shared=false){
 if(item.personal)return [];
 const family=alternativeFamilies.find(f=>f.includes(item.id));
 if(!family)return [];
 return items.filter(x=>!x.archived&&!x.removed&&!x.personal&&x.id!==item.id&&family.includes(x.id)).sort((a,b)=>a.name.localeCompare(b.name,"ru"));
}
