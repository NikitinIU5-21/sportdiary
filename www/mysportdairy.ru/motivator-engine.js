import {defaults,normalizeSettings} from "./character/preferences.js?v=1";
export {defaults,normalizeSettings};
export const actions=Object.freeze({"start":["wave","warmup"],"set":["thumb","nod","clap","fist"],"exercise":["clap","flex","thumb"],"rest":["water","breathe","stretch"],"ready":["watch","point","nod"],"record":["flex","jump","fist"],"idle":["breathe","stretch","warmup","water","watch","nod"],"finish":["victory","clap","jump"]});
export const phrases=Object.freeze({"start":["Ну что, погнали!","Сегодня работаем в своём темпе.","Начинаем с хорошей разминки.","Время для себя.","Спокойно и уверенно.","Сначала техника, потом вес.","Хорошее начало — уже шаг вперёд.","Сосредоточься на движении.","У каждого подхода своя цель.","Работаем без спешки.","Сегодня важна последовательность.","Готов? Начнём!"],"set":["Отличная работа!","Подход записан. Так держать!","Хорошо поработал.","Ещё один шаг к цели.","Сохраняй контроль.","Движение за движением.","Качественная работа!","Дай себе восстановиться.","Уверенно, без спешки.","Подход сделан!","Продолжай в своём темпе.","Маленькие шаги складываются в прогресс.","Отметка есть — молодец!","Хороший повод выдохнуть.","Техника важнее числа на дисках.","Слушай своё тело.","Стабильность приносит результат.","Работа выполнена."],"exercise":["Упражнение завершено!","Отлично, переходим дальше.","Ещё одна часть тренировки позади.","Хорошая последовательность.","Пора оценить самочувствие.","Удели минуту восстановлению.","Ты держишь свой ритм.","Один этап готов.","Так строится привычка.","Отличная отметка в дневнике."],"rest":["Восстанавливаемся.","Можно сделать глоток воды.","Дыши спокойно.","Отдых — часть работы.","Не торопись.","Расслабь плечи.","Дай мышцам восстановиться.","Проверь, как себя чувствуешь.","Глоток воды и спокойное дыхание.","Отдыхай столько, сколько нужно.","Хороший момент собраться.","Пауза заслужена."],"ready":["Таймер завершён. Готов к следующему?","Если восстановился — продолжаем.","Проверь самочувствие перед подходом.","Пора оценить готовность.","Следующий подход ждёт, когда будешь готов.","Без спешки: техника прежде всего.","Отдых закончился по таймеру.","Соберись, если готов.","Продолжай, когда удобно.","Можно продлить отдых, если нужно."],"record":["Новый рекорд по весу!","Вес выше твоего прежнего максимума!","Вес выше прежнего максимума!","Личный рекорд — отличная работа!","Новый максимум в текущем подходе!","Прогресс заметен!","Новый личный максимум. Береги технику.","Вот это достижение!","Ты превысил прежний максимум!","Отличный результат — восстановись."],"idle":["Я рядом.","Дыши ровно.","Не спеши.","Держи фокус.","Работай в своём темпе.","Каждый подход имеет значение.","Слушай своё тело.","Проверь технику.","Вода и отдых — тоже часть тренировки.","Сосредоточься на качестве.","Не сравнивай себя с другими.","Твой темп — твой выбор.","Сегодня достаточно сделать посильное.","Постепенность важна.","Хорошая привычка начинается с малого.","Сохраняй внимание.","Отдыхать нормально.","Двигайся осознанно."],"finish":["Тренировка завершена!","Хорошая работа сегодня!","Ещё один день в копилке.","Время восстановиться.","Ты сделал своё дело.","Отличная запись в дневнике.","Сегодняшняя работа позади.","Отдохни и набирайся сил.","Тренировка сохранена. Так держать!","Увидимся на следующей тренировке."]});
export const cooldowns=Object.freeze({rare:90000,normal:45000,often:20000,events:12000});

export function createMotivation({random=Math.random,now=Date.now}={}){
 let last=-Infinity,lastAction="",recent=[];
 const choose=items=>items[Math.min(items.length-1,Math.floor(Math.max(0,random())*items.length))];
 return {next(event,settings=defaults,{silent=false}={}){
  if(!Object.hasOwn(actions,event)||!settings.enabled)return null;
  if(event==="idle"&&settings.frequency==="events")return null;
  const time=now();
  // Frequency governs spontaneous appearances, not explicit workout actions.
  if(event==="idle"&&time-last<(cooldowns[settings.frequency]??cooldowns.normal))return null;
  const calm={start:["wave"],set:["nod","thumb"],exercise:["clap","thumb"],rest:["water","breathe"],ready:["watch","nod"],record:["flex","thumb"],idle:["breathe","stretch"],finish:["clap","wave"]};
  const pool=settings.behavior==="calm"?calm[event]:actions[event];
  const alternatives=pool.filter(a=>a!==lastAction);
  const action=choose(alternatives.length?alternatives:pool);
  lastAction=action;last=time;
  const available=phrases[event].filter(p=>!recent.includes(p));
  const playful={set:["В дневнике плюс один. Красота!","Ещё один в копилку!"],record:["Ого! Вот это новый вес!"],idle:["Я тут, не отвлекаю."],rest:["Мышцам тоже нужна пауза."],finish:["На сегодня миссия выполнена!"]};
  const jokes=settings.behavior==="funny"?(playful[event]??[]).filter(p=>!recent.includes(p)):[];
  const phrase=silent||settings.speech===false||event==="idle"&&random()<0.65?"":choose(available.length?[...available,...jokes]:phrases[event]);
  if(phrase)recent=[...recent,phrase].slice(-8);
  return {action,phrase,event};
 }};
}
export function isWeightRecord(history,id,set,draftId){
 if(!Number.isFinite(set?.kg)||set.kg<=0||!Number.isFinite(set.reps)||set.reps<=0)return false;
 const past=(history??[]).filter(w=>w.id!==draftId).flatMap(w=>(w.items??[]).filter(i=>i.id===id).flatMap(i=>i.sets??[])).filter(s=>Number.isFinite(s.kg)&&Number.isFinite(s.reps)&&s.reps>0);
 return past.length>0&&set.kg>past.reduce((max,s)=>Math.max(max,s.kg),-Infinity);
}
