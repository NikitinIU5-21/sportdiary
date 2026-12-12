export const heroes=["Классический","Комикс","Реалистичный атлет","Минималистичный","РобоБро","Бадди"];
export const outfits=["Летний","Тренировочный","Повседневный","Спортивный","Туристический","Пляжный","Зимний"];
export const frequencies={rare:"Редко · 4 мин",normal:"Обычно · 90 с",often:"Часто · 45 с",events:"Только по событиям"};
export const behaviors={calm:"Спокойный",lively:"Бодрый",funny:"Шутливый"};
export const idleIntervals={rare:240000,normal:90000,often:45000,events:0};
export const defaults=Object.freeze({name:"Подходыч",enabled:true,hero:2,outfit:0,size:100,frequency:"normal",behavior:"funny",speech:true,hideOnInput:true});
export function normalizeSettings(v={}){
 const flag=k=>typeof v?.[k]==="boolean"?v[k]:defaults[k];
 const index=(k,limit)=>Number.isInteger(v?.[k])&&v[k]>=0&&v[k]<limit?v[k]:defaults[k];
 const name=typeof v?.name==="string"?Array.from(v.name.replace(/[\x00-\x1f\x7f]/g,"").trim()).slice(0,30).join(""):"";
 return {name:name||defaults.name,enabled:flag("enabled"),hero:index("hero",heroes.length),outfit:index("outfit",outfits.length),size:Number.isInteger(v?.size)&&v.size>=50&&v.size<=150?v.size:v?.size==="small"?80:100,frequency:Object.hasOwn(frequencies,v?.frequency)?v.frequency:defaults.frequency,behavior:Object.hasOwn(behaviors,v?.behavior)?v.behavior:defaults.behavior,speech:flag("speech"),hideOnInput:flag("hideOnInput")};
}

// 5.0 release scope: one fixed existing look per hero. Legacy outfit is
// retained in saved settings for compatibility, but never selects render art.
export const fixedOutfits=Object.freeze([0,0,0,0,0,0]);
export function fixedAppearance(value={}){const s=normalizeSettings(value);return {...s,outfit:fixedOutfits[s.hero]};}
