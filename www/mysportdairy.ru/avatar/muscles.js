// Reference: OpenStax Anatomy and Physiology 2e, sections 11.3–11.6.
// Coordinates are normalized reference locations on the existing avatar, in metres.
// Deep muscle locations are surface projections, not segmented internal geometry.
const definitions = [
 ["neck","Грудино-ключично-сосцевидная","Sternocleidomastoideus","Наклоняет голову и поворачивает её в противоположную сторону.", "front",.055,1.46,.06],
 ["pecUpper","Большая грудная, ключичная часть","Pectoralis major, pars clavicularis","Сгибает плечо и участвует в приведении руки.", "front",.107,1.375,.119],
 ["pecLower","Большая грудная, грудино-рёберная часть","Pectoralis major, pars sternocostalis","Приводит и вращает плечо внутрь.", "front",.112,1.29,.116],
 ["deltFront","Передняя часть дельтовидной","Deltoideus, pars clavicularis","Сгибает плечо.", "front",.188,1.375,.093],
 ["deltMiddle","Средняя часть дельтовидной","Deltoideus, pars acromialis","Отводит руку в сторону.", "both",.231,1.34,.04],
 ["deltRear","Задняя часть дельтовидной","Deltoideus, pars spinalis","Разгибает плечо и отводит его назад.", "back",.19,1.34,-.065],
 ["biceps","Двуглавая мышца плеча","Biceps brachii","Сгибает локоть и супинирует предплечье.", "front",.286,1.29,.124],
 ["triceps","Трёхглавая мышца плеча","Triceps brachii","Разгибает локоть.", "back",.29,1.27,.005],
 ["brachioradialis","Плечелучевая","Brachioradialis","Сгибает локоть, особенно при нейтральном положении предплечья.", "front",.358,1.19,.166],
 ["flexors","Сгибатели запястья","Musculi flexores carpi","Сгибают кисть в лучезапястном суставе.", "front",.404,1.14,.203],
 ["extensors","Разгибатели запястья","Musculi extensores carpi","Разгибают кисть в лучезапястном суставе.", "rearArm",.394,1.15,.095],
 ["trapsUpper","Верхняя часть трапециевидной","Trapezius, pars descendens","Поднимает лопатку и участвует в её вращении вверх.", "back",.079,1.42,-.071],
 ["trapsMid","Средняя часть трапециевидной","Trapezius, pars transversa","Приближает лопатку к позвоночнику.", "back",.089,1.334,-.099],
 ["trapsLow","Нижняя часть трапециевидной","Trapezius, pars ascendens","Опускает лопатку и помогает вращать её вверх.", "back",.056,1.252,-.092],
 ["lats","Широчайшая мышца спины","Latissimus dorsi","Приводит плечо, разгибает и вращает его внутрь.", "back",.138,1.18,-.087],
 ["erector","Мышца, выпрямляющая позвоночник","Erector spinae","Разгибает позвоночник и участвует в боковом наклоне.", "back",.046,1.096,-.095],
 ["serratus","Передняя зубчатая","Serratus anterior","Перемещает лопатку вперёд и вращает её вверх.", "front",.154,1.228,.077],
 ["rectus","Прямая мышца живота","Rectus abdominis","Сгибает туловище.", "front",.05,1.09,.127],
 ["externalOblique","Наружная косая мышца живота","Obliquus externus abdominis","Участвует в наклоне и повороте туловища.", "front",.129,1.106,.102],
 ["gluteMax","Большая ягодичная","Gluteus maximus","Разгибает и вращает бедро наружу.", "back",.108,.908,-.092],
 ["gluteMed","Средняя ягодичная","Gluteus medius","Отводит бедро и стабилизирует таз при опоре на одну ногу.", "back",.156,.994,-.027],
 ["rectusFem","Прямая мышца бедра","Rectus femoris","Разгибает колено и сгибает бедро.", "front",.108,.705,.102],
 ["vastusLat","Латеральная широкая мышца бедра","Vastus lateralis","Разгибает колено.", "front",.155,.650,.082],
 ["vastusMed","Медиальная широкая мышца бедра","Vastus medialis","Разгибает колено.", "front",.077,.555,.102],
 ["adductor","Длинная приводящая","Adductor longus","Приводит бедро.", "front",.054,.76,.092],
 ["hamLat","Двуглавая мышца бедра","Biceps femoris","Сгибает колено. Длинная головка также разгибает бедро.", "back",.138,.704,-.060],
 ["hamMed","Полусухожильная","Semitendinosus","Сгибает колено и разгибает бедро.", "back",.066,.688,-.063],
 ["calf","Икроножная","Gastrocnemius","Поднимает пятку и помогает сгибать колено.", "back",.101,.371,-.055],
 ["tibialis","Передняя большеберцовая","Tibialis anterior","Поднимает передний отдел стопы и участвует в инверсии.", "front",.104,.34,.102],
 ["rotator","Подостная","Infraspinatus","Вращает плечо наружу и стабилизирует плечевой сустав.", "back",.137,1.316,-.077,true],
 ["transverse","Поперечная мышца живота","Transversus abdominis","Сжимает брюшную стенку.", "front",.085,1.105,.12,true],
 ["vastusInter","Промежуточная широкая мышца бедра","Vastus intermedius","Разгибает колено.", "front",.111,.69,.10,true],
 ["soleus","Камбаловидная","Soleus","Сгибает стопу в подошвенном направлении.", "back",.106,.276,-.06,true]
];
export const muscles = Object.fromEntries(definitions.flatMap(([id,name,latin,action,face,x,y,z,deep=false],i)=>
 [["r","правая",1],["l","левая",-1]].map(([side,label,sign])=>{
  const key=id+"-"+side;
  return [key,{key,name,latin,action,face,x:x*sign,y,z,deep,side:label,color:i%5}];
 })));
const layers=[false,true].map(deep=>Object.values(muscles).filter(m=>m.deep===deep));
export function muscleAt(x,y,z,deep) {
 let nearest="", distance=1;
 for(const m of layers[Number(deep)]){
  if(Math.sign(x)!==Math.sign(m.x))continue;
  if((m.face==="front"&&z<.045)||(m.face==="back"&&z>.035)||(m.face==="rearArm"&&z>.135))continue;
  const d=((x-m.x)/.078)**2+((y-m.y)/.147)**2+((z-m.z)/.15)**2;
  if(d<distance){nearest=m.key;distance=d;}
 }
 return nearest;
}
