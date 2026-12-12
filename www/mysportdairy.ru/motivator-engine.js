import {breathingSequence,breathingFps} from './character/breathing-pilot.js';
import {clapPilotFps,clapPilotSequence} from './character/clap-pilot.js';
import {walkStrideMs,poseAtlases,walkPhaseDistances,registeredWalkScale} from './character/pose-atlas-manifest.js?v=9';
import {defaults,normalizeSettings} from "./character/preferences.js?v=3";
import {occurrenceDates,recurrenceWeekday} from "./recurrence.js";
export {defaults,normalizeSettings};
export const actions=Object.freeze({"start":["wave","salute","fist"],"return":["wave","highfive","cheer","thumb"],"set":["thumb","nod","clap","fist","cheer","highfive"],"exercise":["clap","flex","thumb","cheer","highfive","victory"],"rest":["water","towel","sit","breathe","stretch"],"ready":["watch","point","nod","thumb","cheer"],"record":["flex","jump","fist","joy","trophy","medal","saluteWin","dance"],"idle":["breathe","stretch","water","watch","nod","peek","ponder","surprise","sleep","yawn","sneak","stumble"],"finish":["victory","clap","joy","wave","highfive","saluteWin"],"week":["victory","clap","joy","trophy","dance"],"medal":["medal","trophy","victory","clap"],"level":["trophy","victory","joy","saluteWin","dance"]});
export const priorities=Object.freeze({idle:0,start:1,return:1,rest:2,set:3,ready:4,exercise:5,record:6,finish:7,week:8,medal:9,level:10});
export const reactionMood=Object.freeze({start:'welcome',return:'welcome',set:'approval',exercise:'approval',rest:'calm',ready:'ready',record:'celebrate',idle:'curious',finish:'farewell',week:'celebrate',medal:'celebrate',level:'celebrate'});
const originalPhrases={"start":["Ну что, погнали!","Сегодня работаем в своём темпе.","Начинаем с хорошей разминки.","Время для себя.","Спокойно и уверенно.","Сначала техника, потом вес.","Хорошее начало — уже шаг вперёд.","Сосредоточься на движении.","У каждого подхода своя цель.","Работаем без спешки.","Сегодня важна последовательность.","Готов? Начнём!"],"set":["Отличная работа!","Подход записан. Так держать!","Хорошо поработал.","Ещё один шаг к цели.","Сохраняй контроль.","Движение за движением.","Качественная работа!","Дай себе восстановиться.","Уверенно, без спешки.","Подход сделан!","Продолжай в своём темпе.","Маленькие шаги складываются в прогресс.","Отметка есть — молодец!","Хороший повод выдохнуть.","Техника важнее числа на дисках.","Слушай своё тело.","Стабильность приносит результат.","Работа выполнена."],"exercise":["Упражнение завершено!","Отлично, переходим дальше.","Ещё одна часть тренировки позади.","Хорошая последовательность.","Пора оценить самочувствие.","Удели минуту восстановлению.","Ты держишь свой ритм.","Один этап готов.","Так строится привычка.","Отличная отметка в дневнике."],"rest":["Восстанавливаемся.","Можно сделать глоток воды.","Дыши спокойно.","Отдых — часть работы.","Не торопись.","Расслабь плечи.","Дай мышцам восстановиться.","Проверь, как себя чувствуешь.","Глоток воды и спокойное дыхание.","Отдыхай столько, сколько нужно.","Хороший момент собраться.","Пауза заслужена."],"ready":["Таймер завершён. Готов к следующему?","Если восстановился — продолжаем.","Проверь самочувствие перед подходом.","Пора оценить готовность.","Следующий подход ждёт, когда будешь готов.","Без спешки: техника прежде всего.","Отдых закончился по таймеру.","Соберись, если готов.","Продолжай, когда удобно.","Можно продлить отдых, если нужно."],"record":["Новый рекорд по весу!","Вес выше твоего прежнего максимума!","Вес выше прежнего максимума!","Личный рекорд — отличная работа!","Новый максимум в текущем подходе!","Прогресс заметен!","Новый личный максимум. Береги технику.","Вот это достижение!","Ты превысил прежний максимум!","Отличный результат — восстановись."],"idle":["Я рядом.","Дыши ровно.","Не спеши.","Держи фокус.","Работай в своём темпе.","Каждый подход имеет значение.","Слушай своё тело.","Проверь технику.","Вода и отдых — тоже часть тренировки.","Сосредоточься на качестве.","Не сравнивай себя с другими.","Твой темп — твой выбор.","Сегодня достаточно сделать посильное.","Постепенность важна.","Хорошая привычка начинается с малого.","Сохраняй внимание.","Отдыхать нормально.","Двигайся осознанно."],"finish":["Тренировка завершена!","Хорошая работа сегодня!","Ещё один день в копилке.","Время восстановиться.","Ты сделал своё дело.","Отличная запись в дневнике.","Сегодняшняя работа позади.","Отдохни и набирайся сил.","Тренировка сохранена. Так держать!","Увидимся на следующей тренировке."]};
export const phrases=Object.freeze({...originalPhrases,return:["Рад снова тебя видеть!","С возвращением! Начнём в своём темпе.","Приятно снова тренироваться вместе.","Хорошо, что нашлось время для себя."],week:["Весь план на эту неделю выполнен!","Недельный план закрыт. Отличная работа!","Все запланированные тренировки недели позади."],medal:["Новая награда в твоей коллекции!","Поздравляю с новой медалью!","Ещё одно заслуженное достижение!"],level:["Ты достиг нового уровня!","Новый уровень — отличный результат!","Поздравляю с переходом на следующий уровень!"]});
export const cooldowns=Object.freeze({rare:90000,normal:45000,often:20000,events:12000});

export function createMotivation({random=Math.random,now=Date.now}={}){
 let last=-Infinity,recentActions=[],recent=[];
 const choose=items=>items[Math.min(items.length-1,Math.floor(Math.max(0,random())*items.length))];
 return {next(event,settings=defaults,{silent=false}={}){
  if(!Object.hasOwn(actions,event)||!settings.enabled)return null;
  if(event==="idle"&&settings.frequency==="events")return null;
  const time=now();
  // Frequency governs spontaneous appearances, not explicit workout actions.
  if(event==="idle"&&time-last<(cooldowns[settings.frequency]??cooldowns.normal))return null;
  const calm={start:["wave","salute"],return:["wave","thumb"],set:["nod","thumb","clap"],exercise:["clap","thumb","nod"],rest:["water","breathe","watch","sit"],ready:["watch","nod","point"],record:["flex","thumb","medal"],idle:["breathe","stretch","ponder","water","watch","sit","nod"],finish:["clap","wave","thumb"],week:["clap","thumb","victory"],medal:["medal","clap","thumb"],level:["trophy","clap","victory"]};
  const lively={...actions,idle:["stretch","peek","water","nod","surprise","breathe","watch"]};
  const pool=(settings.behavior==="calm"?calm:settings.behavior==="lively"?lively:actions)[event];
  // Many legacy actions map to the same full-body atlas. Rotate the actual
  // visible gestures first, not the internal action names or their frequency.
  const groups=new Map();
  for(const a of pool){const visible=visibleReactionAction(event,a);if(!groups.has(visible))groups.set(visible,[]);groups.get(visible).push(a);}
  const variants=[...groups.keys()];
  const lastSeen=v=>recentActions.lastIndexOf(v);
  const oldest=Math.min(...variants.map(lastSeen));
  const visible=choose(variants.filter(v=>lastSeen(v)===oldest));
  const action=choose(groups.get(visible));
  recentActions=[...recentActions,visible].slice(-5);last=time;
  const available=phrases[event].filter(p=>!recent.includes(p));
  const playful={set:["В дневнике плюс один. Красота!","Ещё один в копилку!"],record:["Ого! Вот это новый вес!"],idle:["Я тут, не отвлекаю."],rest:["Мышцам тоже нужна пауза."],finish:["На сегодня миссия выполнена!"]};
  const jokes=settings.behavior==="funny"?(playful[event]??[]).filter(p=>!recent.includes(p)):[];
  const phrase=silent||settings.speech===false||event==="idle"&&random()<0.65?"":choose(available.length?[...available,...jokes]:phrases[event]);
  if(phrase)recent=[...recent,phrase].slice(-8);
  return {action,phrase,event,mood:reactionMood[event],holdMs:visibleReactionAction(event,action)==='breathe'?3000:settings.behavior==="calm"?2600:event==="level"||event==="medal"||event==="week"?4800:event==="finish"?4200:event==="record"?4000:event==="idle"?2200:3000};
 }};
}
export function isWeightRecord(history,id,set,draftId){
 if(!Number.isFinite(set?.kg)||set.kg<=0||!Number.isFinite(set.reps)||set.reps<=0)return false;
 const past=(history??[]).filter(w=>w.id!==draftId).flatMap(w=>(w.items??[]).filter(i=>i.id===id).flatMap(i=>i.sets??[])).filter(s=>Number.isFinite(s.kg)&&Number.isFinite(s.reps)&&s.reps>0);
 return past.length>0&&set.kg>past.reduce((max,s)=>Math.max(max,s.kg),-Infinity);
}

// All dates are calendar dates in the account's existing local timezone.
function dayNumber(date){if(typeof date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(date))return null;const t=Date.parse(date);return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===date?t/86400000:null;}
export function returnGapDays(history,today,exclude){
 const now=dayNumber(today);if(now===null)return null;
 const days=(history??[]).filter(w=>w.id!==exclude).map(w=>dayNumber(w.date)).filter(d=>d!==null&&d<=now);
 return days.length?now-Math.max(...days):null;
}
export function greetingEvent(history,today,exclude){return (returnGapDays(history,today,exclude)??0)>=14?"return":"start";}
export function weeklyPlanComplete(diary,today){
 const now=dayNumber(today);if(now===null||!diary)return false;
 const monday=now-recurrenceWeekday(today),sunday=monday+6;
 const inWeek=date=>{const n=dayNumber(date);return n!==null&&n>=monday&&n<=sunday;};
 const key=(id,date)=>JSON.stringify([id,date]),slots=new Set();
 for(const plan of diary.plans??[])for(const date of occurrenceDates(plan.date,plan.recurrence))if(inWeek(date))slots.add(key(plan.id,date));
 if(!slots.size)return false;
 const done=new Set((diary.workouts??[]).filter(w=>w.planId&&inWeek(w.date)&&dayNumber(w.date)<=now).map(w=>key(w.planId,w.planDate)));
 return [...slots].every(k=>done.has(k));
}
export function completionEvent(before,after,{weekBefore=false,weekAfter=false,offline=false}={}){
 if(offline||!before||!after)return "finish";
 if(Number(after.level?.number)>Number(before.level?.number))return "level";
 const earned=new Set((before.medals??[]).filter(m=>m.earned).map(m=>m.key));
 if((after.medals??[]).some(m=>m.earned&&!earned.has(m.key)))return "medal";
 if(!weekBefore&&weekAfter)return "week";
 return "finish";
}

/** Staging is independent from artwork: no body parts or interface controls are modified. */
export function reactionScene(event,behavior="lively",action="idle",random=Math.random){
 const celebration=["record","week","medal","level","finish"].includes(event);
 const urgent=event==="ready"||celebration;
 const quiet=behavior==="calm";
 const playful=behavior==="funny";
 const style=urgent?"pop":event==="idle"&&playful&&action==="peek"?"peek":event==="rest"?"settle":"walk";
 return {style,anchor:event==="rest"||event==="ready"?"timer":event==="set"||event==="exercise"?"editor":style==="peek"?"edge":"center",
  arrival:quiet||event==="rest"?"walk":style==="peek"?"sneak":celebration||event==="return"?"run":"walk",
  enterMs:urgent?320:style==="peek"?420:quiet?1200:850,exitMs:urgent?420:quiet?1100:750,
  accent:celebration?"celebrate":event==="set"||event==="exercise"?"approve":event==="ready"?"ready":"none"};
}
export function reactionPlacement(w,h,box,scene,side="left",target=null){
 const maxX=Math.max(0,w-box.w-8),maxY=Math.max(0,h-box.h-8);
 const bound=(v,max)=>Math.round(Math.max(0,Math.min(max,v)));
 let x=(w-box.w)/2,y=(h-box.h)*.55;
 if(scene.anchor==="edge"){x=side==="left"?8:maxX;y=(h-box.h)*.42;}
 if(target&&["timer","editor"].includes(scene.anchor)&&[target.left,target.right,target.top,target.bottom].every(Number.isFinite)&&target.bottom>0&&target.top<h&&target.right>0&&target.left<w){
  x=(target.left+target.right-box.w)/2;y=target.top-box.h-8;
  if(y<8)y=target.bottom+8;
  if(y>maxY)y=(target.top+target.bottom-box.h)/2;
 }
 return {x:bound(x,maxX),y:bound(y,maxY),side};
}
export function pendingAfterEvent(pending,event){
 // An expired rest-start should never follow a ready signal.
 return event==="ready"&&pending?.reaction?.event==="rest"?null:pending;
}

/** Pilot display policy: only show distinct, currently available full-body
 * gestures. Retain the full event/reaction engine and speech. Do not depict
 * drinking, applause or props with unrelated warped poses. */
export function visibleReactionAction(event,action){
 switch(event){
 case 'start':case 'return':return 'wave';
 case 'set':return action==='clap'||action==='nod'?action:'thumb';
 case 'ready':return action==='watch'?'watch':'thumb';
 case 'exercise':return action==='clap'||action==='nod'?action:action==='victory'||action==='cheer'?'victory':'thumb';
 case 'record':case 'week':case 'medal':case 'level':return 'victory';
 case 'finish':return action==='wave'?'wave':'victory';
 case 'rest':return action==='breathe'?'breathe':action==='water'||action==='sit'?'water':'watch';
 case 'idle':return ['watch','water','breathe'].includes(action)?action:'nod';
 default:return 'idle';
 }
}

/** Approximate planting of the support foot at source-frame boundaries.
 * Discrete poses remain at 5 fps; CSS interpolates the container position
 * between measured contacts, not the character's anatomy.
 */
export function walkTravelPlan({viewportWidth,boxWidth,laneX,spriteHeight,spriteWidth=Math.round(spriteHeight*.78),hero=2,side='left',behavior='lively',phase='arrival'}){
 const rate=behavior==='calm'?.8:1,period=walkStrideMs,sign=side==='left'?-1:1;
 // object-fit:contain on the atlas canvas matches its actual visible scale.
 const scale=registeredWalkScale(hero,spriteWidth,spriteHeight);
 const intervals=walkPhaseDistances(hero,phase),sum=intervals.reduce((a,b)=>a+b,0);
 const nominal=scale*sum,room=Math.max(0,sign<0?laneX+boxWidth:viewportWidth-laneX);
 // A shortened stride would break the support calibration: fade in place
 // instead if the measured path cannot fit.
 const walking=nominal>=24&&room>=nominal;
 const distance=walking?nominal:0,outer=laneX+sign*distance;
 let cumulative=0;const progress=walking?[0,...intervals.map(v=>(cumulative+=v)/sum)]:[0,.25,.5,.75,1];
 return {from:phase==='departure'?laneX:outer,to:phase==='departure'?outer:laneX,
  distance,rate,duration:walking?period/rate:240,walking,startMs:phase==='departure'?period:0,
  segmentMs:walking?period:null,progress};
}

// A completed one-shot gesture can hand off to the original neutral sprite.
// Leave a visible terminal pose and a minimum neutral tail before departure.
export function neutralAfterGestureMs(action,hero,hold){
 const track=poseAtlases[hero+':0']?.[action==='breathe'?'nod':action];
 if(!track||track.playback!=='once'||!Number.isFinite(hold))return null;
 const originalMs=(track.sequence.length-1)*1000/track.fps;
 const duration=action==='breathe'?Math.max(originalMs,(breathingSequence.length-1)*1000/breathingFps):action==='clap'?Math.max(originalMs,(clapPilotSequence.length-1)*1000/clapPilotFps):originalMs;
 const delay=Math.ceil(duration)+150;
 return hold>=delay+350?delay:null;
}
export function smileAfterGestureMs(event,action,hero,hold){
 if(!['start','return','set','exercise','record','finish','week','medal','level'].includes(event)||!['wave','thumb','clap','nod','victory'].includes(action))return null;
 const delay=neutralAfterGestureMs(action,hero,hold);
 return delay!==null&&hold>=delay+1000?delay:null;
}
