/* Account-scoped onboarding settings and revision-aware transport. */
export const defaultSettings=Object.freeze({intro:true,contextual:true,mascot:true});
export function normalizeSettings(value){
 return Object.fromEntries(Object.entries(defaultSettings).map(([k,v])=>[k,typeof value?.[k]==='boolean'?value[k]:v]));
}
export function normalizeRemote(value){
 if(!value||value.version!==1||!Number.isSafeInteger(value.revision)||value.revision<0||!['legacy','pending','accepted','skipped'].includes(value.welcome))return null;
 return {version:1,revision:value.revision,welcome:value.welcome,...(typeof value.winterTheme==="boolean"?{winterTheme:value.winterTheme}:{}),settings:normalizeSettings(value.settings),tours:value.tours&&typeof value.tours==='object'?value.tours:{},hints:{...normalizeHintState(value.hints),mode:normalizeHintMode(value.hints?.mode)}};
}
let client=null;
import {createProgressSync} from './onboarding-sync.js?v=3';
import {normalizeHintState,normalizeHintMode} from './smart-hints-engine.js?v=1';
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const btn=(text,handler)=>{const b=el('button','button quiet',text);b.type='button';b.addEventListener('click',handler);return b;};
export function createOnboardingClient({owner,request,valid=()=>true,storage}){
 let state=null,queue=Promise.resolve(),connected=false;
 const key='lift-diary.onboarding.settings.v1.'+encodeURIComponent(owner);
 try{state=normalizeRemote(JSON.parse(storage?.getItem(key)||'null'));}catch{}
 function persist(){try{storage?.setItem(key,JSON.stringify(state));}catch{}}
 function accept(value){const next=normalizeRemote(value);if(!next)throw Error('Некорректный ответ обучения');if(!valid())throw Error('Сменился аккаунт');if(!state||next.revision>=state.revision){state=next;persist();}return state;}
 async function fetchState(){
  if(!valid())return null;
  try{const r=await request('onboarding');connected=true;return accept(r.onboarding);}
  catch{connected=false;return state;}
 }
 function send(change){
  const task=queue.catch(()=>{}).then(async()=>{
   if(!valid())throw Error('Сменился аккаунт');
   if(!connected)await fetchState();
   if(!connected||!state||!valid())throw Error('Для сохранения на сервере требуется связь.');
   const revision=state.revision;
   try{const r=await request('onboarding',{version:1,revision,...change});return accept(r.onboarding);}
   catch(e){if(e.status===409&&e.result?.onboarding)accept(e.result.onboarding);else if(!e.status||e.status>=500||e.status===401||e.status===403)connected=false;throw e;}
  });
  queue=task.catch(()=>{});return task;
 }
 const progress=createProgressSync({owner,storage,valid,get:()=>state,send,refresh:async()=>{await fetchState();return connected;}});
 async function refresh(){const r=await fetchState();if(connected)await progress.flush();return state??r;}
 return Object.freeze({owner,refresh,send,progress,get:()=>state,settings:()=>normalizeSettings(state?.settings),connected:()=>connected});
}
export function setOnboardingAccount(opts){
 if(!opts){client=null;return null;}
 if(client?.owner!==opts.owner){let storage;try{storage=window.localStorage;}catch{}client=createOnboardingClient({...opts,storage});}
 return client;
}
export function onboardingSettings(){return client?.settings()??normalizeSettings();}
export function onboardingClient(){return client;}
export function mountLearningSettings(container,{refresh}={}){
 if(!container||!client||container.querySelector('.ld-learning-settings'))return;
 const c=client,section=el('section','panel stack ld-learning-settings'),status=el('p','muted');
 const fields={};section.append(el('h2','','Интерактивное обучение'));
 for(const [key,text] of [['intro','Включить интерактивное обучение'],['contextual','Подсказки в разделах'],['mascot','Помощь Подходыча']]){
  const label=el('label','body-check'),input=el('input');input.type='checkbox';input.checked=c.settings()[key];fields[key]=input;label.append(input,document.createTextNode(text));section.append(label);
 }
 const updateFields=()=>{fields.contextual.disabled=fields.mascot.disabled=!fields.intro.checked;};
 fields.intro.addEventListener('change',updateFields);updateFields();
 const save=btn('Сохранить настройки',async()=>{
  save.disabled=true;status.textContent='';
  try{await c.send({kind:'settings',settings:Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.checked]))});status.textContent='Сохранено в аккаунте.';refresh?.();}
  catch(e){status.textContent=e.message||'Не удалось сохранить.';for(const [k,v] of Object.entries(fields))v.checked=c.settings()[k];updateFields();}
  finally{save.disabled=false;}
 });
 section.append(el('small','muted','При выключении предложения и подсказки скрываются во всех разделах. Прогресс обучения сохраняется.'),save,status);container.prepend(section);return section;
}
export function mountWelcome(container,{canStart,start,refresh}={}){
 const c=client,state=c?.get();
 if(!container||!c?.connected()||state?.welcome!=='pending'||!state.settings.intro||!canStart()||container.querySelector('.ld-welcome'))return;
 const section=el('section','panel stack ld-welcome'),status=el('p','muted');
 const choose=async(decision)=>{
  if(!canStart())return;
  yes.disabled=no.disabled=true;
  try{await c.send({kind:'welcome',decision});section.remove();if(decision==='accepted'&&canStart())start?.();else refresh?.();}
  catch(e){status.textContent=e.message||'Не удалось сохранить выбор.';yes.disabled=no.disabled=false;}
 };
 const yes=btn('Начать знакомство',()=>choose('accepted'));yes.className='button primary';
 const no=btn('Я разберусь самостоятельно',()=>choose('skipped'));
 section.append(el('h2','','Добро пожаловать в Lift Diary!'),el('p','','Восемь шагов помогут записать первую учебную тренировку. Результаты не попадут в историю.'),yes,no,status);
 container.prepend(section);
}
