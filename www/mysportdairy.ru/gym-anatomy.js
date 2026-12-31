import {exerciseAnatomicalAreas,areaOptions} from './muscle-classification.js?v=20261220-anatomy2';
export function machineAnatomicalAreas(machine,catalog){
 if(!machine?.verified||machine.archived)return [];
 const byId=catalog instanceof Map?catalog:new Map(catalog.map(e=>[e.id,e]));
 const keys=new Set();
 for(const id of machine.exerciseIds||[]){const e=byId.get(id);if(e&&!e.personal&&!e.archived&&!e.removed)for(const area of exerciseAnatomicalAreas(e,'primary'))keys.add(area);}
 return areaOptions.map(([k])=>k).filter(k=>keys.has(k));
}
export function machineAreaLabels(machine,catalog){const keys=machineAnatomicalAreas(machine,catalog);return areaOptions.filter(([k])=>keys.includes(k)).map(([,label])=>label).join(' · ');}
export function matchingEquipment(machines,{gymId="",search="",group="",exerciseId="",area="",catalog=[]}={}){
 const q=search.trim().toLocaleLowerCase("ru").replaceAll("ё","е");
 return machines.filter(m=>!m.archived&&(!gymId||m.gymId===gymId)&&(!group||m.groups.includes(group))&&(!area||machineAnatomicalAreas(m,catalog).includes(area))&&(!exerciseId||(m.verified&&m.exerciseIds.includes(exerciseId)))&&
 (!q||[m.name,m.brand,m.model,m.zone,...m.groups,m.displayClass==='dumbbell'?'Гантели':m.displayClass==='standard_loadable_plate'?'Диски блины':''].join(" ").toLocaleLowerCase("ru").replaceAll("ё","е").includes(q)));
}
