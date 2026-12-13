import {hints} from "./anatomy.js?v=20261213-guide1";
export const styles=["classic","comic","realistic"];
const load={
 "classic:male":()=>import("./body-guide-media/classic-male.js"),
 "classic:female":()=>import("./body-guide-media/classic-female.js"),
 "comic:male":()=>import("./body-guide-media/comic-male.js"),
 "comic:female":()=>import("./body-guide-media/comic-female.js"),
 "realistic:male":()=>import("./body-guide-media/realistic-male.js"),
 "realistic:female":()=>import("./body-guide-media/realistic-female.js")
};
const cache=new Map();
export function styleOf(hero){return styles[hero]??styles[2];}
export async function loadGuideMedia(hero,sex){
 const key=styleOf(hero)+":"+sex;if(!Object.hasOwn(load,key))return null;
 if(!cache.has(key))cache.set(key,load[key]().then(m=>m.default).catch(()=>{cache.delete(key);return null;}));
 return cache.get(key);
}
const flipped=new Set(["classic:female:forearmR","comic:female:forearmL","realistic:male:forearmL"]);
const warnings={abdomen:"Лента должна проходить точно через пупок, даже если на иллюстрации она немного ниже.",waist:"Ориентируйся на костные точки, не на пояс одежды.",calf:"Измеряй стоя, обе стопы на полу.",forearm:"Расслабь кисть, даже если на иллюстрации она сжата.",weight:"Взвешивайся босиком.",fat:"Изображение весов условное: нужен анализатор состава тела.",muscle:"Изображение весов условное: нужен анализатор мышечной массы в кг."};
const errors={neck:"Не затягивай ленту и не располагай её на гортани.",shoulderWidth:"Не измеряй по дуге, попроси помощника.",shoulders:"Не поднимай плечи, не опускай ленту на грудь.",chest:"Не сдавливай грудь и не меняй уровень ленты.",waist:"Не втягивай живот и не измеряй по поясу одежды.",abdomen:"Не смещай ленту выше или ниже пупка.",hips:"Не наклоняй ленту и не меняй положение ног.",biceps:"Не меняй степень сгибания руки или напряжения мышцы.",forearm:"Не измеряй у запястья или со сжатым кулаком.",thigh:"Не напрягай бедро и не меняй высоту ленты.",calf:"Не вставай на носки и не измеряй ниже максимальной окружности.",weight:"Не ставь весы на ковёр.",fat:"Не сравнивай разные приборы и условия.",muscle:"Не сравнивай разные методы анализа."};
const kind=k=>k.replace(/[LR]$/,"");
export function guideInstruction(k,sex){if(k==="chest"&&sex==="female")return "Встань прямо в мягком белье без уплотнения. Лента горизонтально по наиболее выступающим точкам груди при обычном выдохе, без сдавливания.";if(k==="shoulderWidth")return hints[k]+" Попроси помощника.";if(k==="fat"||k==="muscle")return hints[k]+(sex==="female"?" Выбери женский профиль прибора.":sex==="male"?" Выбери мужской профиль прибора.":"");return hints[k]??"";}
export function guideWarning(k){return warnings[kind(k)]??"";}
export function guideError(k){return errors[kind(k)]??"";}
export function imageMarkup(media,hero,sex,key){
 const src=media?.[key];if(typeof src!=="string"||!/^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(src))return "";
 const mirror=flipped.has(styleOf(hero)+":"+sex+":"+key);
 return '<img alt="Статичная иллюстрация техники замера" decoding="async" style="display:block;width:100%;max-width:320px;max-height:320px;object-fit:contain;margin:auto;border-radius:12px;'+(mirror?'transform:scaleX(-1);':'')+'" src="'+src+'">';
}
