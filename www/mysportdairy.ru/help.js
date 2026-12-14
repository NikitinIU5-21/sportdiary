import {defaults} from "./help-data.js?v=20261214-noavatar1-catalog5";
import {helpScreens} from "./help-screens.js?v=20261206-smart2";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const icons={start:"✦",training:"▰",plan:"▦",progress:"↗",body:"♙",awards:"★",mobile:"▣",settings:"⚙",exercises:"▦",advanced:"⇅",clock:"◷",offline:"◌",troubleshoot:"?",coach:"♧",admin:"▤"};
const roles={all:"Все пользователи",coach:"Тренеры",admin:"Администраторы"};
const targets=["","overview","plan","templates","achievements","history","progress","catalog","body","anatomy","settings","coach","coach-admin","users","achievement-settings","help-admin"];
const targetNames=["Без ссылки","Обзор","Мой план","Каталог тренировок","Достижения","История","Прогресс","Упражнения","Моё тело","Анатомия","Настройки","Мои подопечные","Тренеры","Пользователи","Настройки достижений","Редактор справки"];
const copy=x=>JSON.parse(JSON.stringify(x));
export const visible=(cs,role)=>cs.filter(c=>c.published&&(c.role==="all"||role[c.role])).map(c=>({...c,articles:c.articles.filter(a=>a.published)})).filter(c=>c.articles.length);
export const matches=(c,a,q)=>[c.title,a.title,c.description,...a.steps,a.tip].join(" ").toLocaleLowerCase("ru").includes(q.trim().toLocaleLowerCase("ru"));
let topic="";
export const setHelpTopic=v=>{topic=v;};
async function request(admin=false,body){
 const r=await fetch("./api/help"+(admin?"/admin":""),body===undefined?{cache:"no-store"}:{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
 if(!r.ok){let message="Справочник недоступен.";try{message=(await r.json()).error||message;}catch{}throw new Error(message);}
 return r.json();
}
const btn=(act,label)=>'<button type="button" class="button" data-h="'+act+'">'+label+'</button>';
const illustration=a=>({timer:'<div class="help-diagram"><strong>01:30</strong><span>−15 с　 ▶　 +15 с</span></div>',super:'<div class="help-diagram">Упражнение 1 → Упражнение 2 → Отдых</div>',drop:'<div class="help-diagram">Основной подход → Меньший вес → Меньший вес</div>',offline:'<div class="help-diagram">Нет сети → Очередь → Синхронизация</div>',levels:'<div class="help-diagram">Текущий уровень　 ▰▰▰▱▱　 Следующий уровень</div>'}[a.id]||"");
const articleScreens = {
 "generator-select":"generator-select","generator-atlas":"generator-atlas","generator-result":"generator-result","generator-week":"generator-week",
  "exercise-feedback":"workout-feedback", "workout-summary":"workout-summary",  "atlas-overview":"atlas-front", "atlas-deep":"atlas-deep", "atlas-quality":"atlas-detail", "atlas-views":"atlas-back", "atlas-female":"atlas-female",
  first:"start", record:"training", draft:"training", video:"exercises", history:"history", templates:"templates",
  super:"advanced", drop:"advanced", "exercise-order":"advanced", timer:"timer-panel", roles:"coach-roles", 
  calendar:"plan", charts:"progress-search",  levels:"awards", medals:"awards",
  iphone:"mobile", android:"mobile", offline:"offline", "troubleshoot-sync":"offline",
  push:"settings", coachview:"coach", edithelp:"admin"
};
function guideFigure(key, zoom=false){
 const shot=helpScreens[key];
 if(!shot)return "";
 const photo='<span class="help-shot-photo help-shot-'+key+'"><img '+(zoom?'':'loading="lazy" ')+'width="'+shot.width+'" height="'+shot.height+'" src="./help-screens/'+key+'.webp" alt="'+esc(shot.caption)+'"><span class="help-shot-pin" aria-hidden="true">1</span></span>';
 return '<figure class="help-shot">'+(zoom?photo:'<button type="button" class="help-shot-open" data-h-zoom="'+key+'" aria-label="Увеличить скриншот">'+photo+'</button>')+'<figcaption><strong>1.</strong> '+esc(shot.caption)+'</figcaption></figure>';
}
export async function mountHelp(host,role){
 if(!host)return;
 let cs=visible(defaults,role),q="",selected="",category="",offline=false;
 const initial=topic;topic="";
 function draw(){
  if(!host.isConnected)return;

  host.innerHTML='<section class="panel help-intro"><h2>Как пользоваться дневником</h2><p>Найди нужную функцию или выбери тему. Короткие инструкции помогут освоить приложение.</p><label>Поиск по справке<input type="search" data-h-search placeholder="Например, таймер или суперсет" value="'+esc(q)+'"></label>'+(offline?'<small>Открыта встроенная версия справки. Для обновлений нужна связь.</small>':'')+'</section><div data-h-results></div><section class="panel"><h2>О приложении</h2><p>Личный дневник силовых тренировок. История, планирование и отслеживание результатов.</p><small>Версия встроенной справки: 06.12.2026</small><details><summary>Что нового</summary><p>Добавлены инструкции по PWA, тренировкам, достижениям и ролям.</p></details><details><summary>Почему не начисляется серия?</summary><p>Серия учитывает завершённые недели с выполненным планом.</p></details><details><summary>Что делать, если запись не синхронизировалась?</summary><p>Проверь соединение, войди в тот же аккаунт и дождись синхронизации. Не очищай данные браузера.</p></details></section>';
  const results=host.querySelector("[data-h-results]");
  function list(){
   const found=cs.flatMap(c=>c.articles.map(a=>({c,a}))).find(x=>x.a.id===selected);
   const entries=cs.flatMap(c=>c.articles.filter(a=>matches(c,a,q)).map(a=>({c,a})));
   if(q.trim()){results.innerHTML='<section class="panel"><h2>Результаты поиска</h2>'+(entries.length?entries.map(({c,a})=>articleButton(a,c.title)).join(""):'<p>Ничего не найдено. Попробуй другое слово.</p>')+'</section>';return;}
   if(found){const {a,c}=found; const allowed=a.target&&(!["coach","coach-admin","users","achievement-settings","help-admin"].includes(a.target)|| (a.target==="coach"?role.coach:role.admin));
    results.innerHTML='<section class="panel help-article">'+btn("back","← К теме")+'<nav class="help-crumb" aria-label="Навигация справочника">'+btn('root','Все темы')+' <span>›</span> '+btn('back',esc(c.title))+'</nav><h2>'+esc(a.title)+'</h2>'+(a.image?'<img loading="lazy" class="help-image" alt="Иллюстрация к инструкции" src="'+esc(a.image)+'">':(guideFigure(articleScreens[a.id]||a.id)||illustration(a)))+'<ol>'+a.steps.map((s,i)=>'<li><span class="help-step-no">'+(i+1)+'</span><span>'+esc(s)+'</span></li>').join("")+'</ol>'+(a.tip?'<aside class="help-tip"><strong>Важно</strong><p>'+esc(a.tip)+'</p></aside>':'')+(allowed?'<a class="button primary" href="#'+esc(a.target)+'">Открыть: '+esc(targetNames[targets.indexOf(a.target)])+'</a>':'')+'<nav class="help-adjacent">'+c.articles.filter((x,i)=>Math.abs(i-c.articles.indexOf(a))===1).map(x=>articleButton(x,x===c.articles[c.articles.indexOf(a)-1]?"Предыдущая инструкция":"Следующая инструкция")).join("")+'</nav></section>';return;}
   const c=cs.find(c=>c.id===category);
   if(c){results.innerHTML='<section class="panel">'+btn("back","← Все темы")+'<h2>'+esc(c.title)+'</h2>'+guideFigure(["troubleshoot","offline-guide"].includes(c.id)?"offline":c.id==="clock"?"timer-panel":c.id)+c.articles.map(a=>articleButton(a,"")).join("")+'</section>';return;}
   results.innerHTML='<div class="help-grid">'+cs.map(c=>'<button class="panel help-category" type="button" data-h-cat="'+esc(c.id)+'"><span class="help-symbol">'+(icons[c.id]||"▤")+'</span><strong>'+esc(c.title)+'</strong><span>'+esc(c.description)+'</span><small>'+c.articles.length+' инструкций →</small></button>').join("")+'</div>';
  }
  const articleButton=(a,c)=>'<button type="button" class="help-link" data-h-article="'+esc(a.id)+'"><span>'+esc(a.title)+(c?'<small>'+esc(c)+'</small>':'')+'</span> →</button>';
  list();
  host.querySelector("[data-h-search]").oninput=e=>{q=e.target.value;selected="";category="";list();};
  results.onclick=e=>{
   const b=e.target.closest("button");if(!b)return;
   if(b.dataset.hZoom&&helpScreens[b.dataset.hZoom]){
    const dialog=document.createElement("dialog");dialog.className="help-shot-dialog";
    dialog.setAttribute("aria-label","Увеличенный скриншот справочника");
    dialog.innerHTML='<form method="dialog"><button class="button" autofocus>Закрыть</button></form>'+guideFigure(b.dataset.hZoom,true);
    document.body.append(dialog);
    dialog.addEventListener("close",()=>{dialog.remove();if(b.isConnected)b.focus();},{once:true});
    dialog.showModal();
    return;
   }
   if(b.dataset.hArticle){selected=b.dataset.hArticle;category=cs.find(c=>c.articles.some(a=>a.id===selected))?.id||"";q="";draw();}
   else if(b.dataset.hCat){category=b.dataset.hCat;draw();}
   else if(b.dataset.h==="back"){if(selected)category=cs.find(c=>c.articles.some(a=>a.id===selected))?.id||"";else category="";selected="";q="";draw();}
   else if(b.dataset.h==="root"){selected="";category="";q="";draw();}
  };
 }
 if(initial){const hit=cs.flatMap(c=>c.articles).find(a=>initial==="generator"?a.id==="generator-select":a.target===initial);if(hit)selected=hit.id;}
 draw();
 try{const data=await request();if(data.categories!==null){cs=visible([...data.categories,...defaults.filter(c=>c.id==="smart-editor"&&!data.categories.some(x=>x.id===c.id))],role);if(selected&&!cs.some(c=>c.articles.some(a=>a.id===selected)))selected="";}draw();}catch{offline=true;draw();}
}
export async function mountHelpAdmin(host){
 if(!host)return;
 let cs,rev=0,ci=0,ai=0,dirty=false;
 try{const data=await request(true);cs=copy(data.categories?[...data.categories,...defaults.filter(c=>c.id==="smart-editor"&&!data.categories.some(x=>x.id===c.id))]:defaults);rev=data.revision;}catch(e){host.textContent=e.message;return;}
 if(!host.isConnected)return;
 const id=()=> "custom-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,8);
 const opts=(values,selected)=>values.map(([value,label])=>'<option value="'+esc(value)+'" '+(String(value)===String(selected)?"selected":"")+'>'+esc(label)+'</option>').join("");
 const input=(label,key,value)=>'<label>'+label+'<input data-field="'+key+'" value="'+esc(value)+'"></label>';
 function draw(){
  const c=cs[ci],a=c?.articles[ai];
  host.innerHTML='<section class="panel stack"><h2>Редактор справки</h2><p>Изменения появятся после сохранения. Скрытые категории и статьи не отображаются пользователям.</p><div class="actions">'+btn("newcat","＋ Категория")+btn("save","Сохранить изменения")+'</div><p role="status" data-status></p><label>Категория<select data-select="category">'+opts(cs.map((c,i)=>[i,c.title]),ci)+'</select></label>'+(c?'<div class="actions">'+btn("cup","↑ Категория")+btn("cdown","↓ Категория")+btn("delcat","Удалить категорию")+'</div>'+input("Название","ct",c.title)+input("Описание","cd",c.description)+'<label>Видимость для<select data-field="role">'+opts(Object.entries(roles),c.role)+'</select></label><label><input type="checkbox" data-field="cp" '+(c.published?"checked":"")+'> Опубликована</label><hr>'+btn("newarticle","＋ Статья")+'<label>Статья<select data-select="article">'+opts(c.articles.map((a,i)=>[i,a.title]),ai)+'</select></label>':'')+(a?'<div class="actions">'+btn("aup","↑ Статья")+btn("adown","↓ Статья")+btn("delarticle","Удалить статью")+'</div>'+input("Заголовок","at",a.title)+'<label>Шаги (каждая строка — отдельный шаг)<textarea rows="8" data-field="steps">'+esc(a.steps.join("\n"))+'</textarea></label><label>Совет<textarea rows="3" data-field="tip">'+esc(a.tip)+'</textarea></label><label>Переход в раздел<select data-field="target">'+opts(targets.map((t,i)=>[t,targetNames[i]]),a.target)+'</select></label><label><input type="checkbox" data-field="ap" '+(a.published?"checked":"")+'> Опубликована</label><label>Иллюстрация PNG/JPEG/WebP (автосжатие до 60 КБ)<input type="file" data-image accept="image/png,image/jpeg,image/webp"></label>'+(a.image?'<img loading="lazy" class="help-image" alt="Иллюстрация" src="'+esc(a.image)+'">'+btn("delimage","Удалить изображение"):''):'')+'</section>';
  host.oninput=e=>{
   const k=e.target.dataset.field,v=e.target.value;
   if(!k)return;dirty=true;
   if(k==="ct")c.title=v;if(k==="cd")c.description=v;if(k==="role")c.role=v;if(k==="cp")c.published=e.target.checked;
   if(k==="at")a.title=v;if(k==="tip")a.tip=v;if(k==="steps")a.steps=v.split("\n");if(k==="target")a.target=v;if(k==="ap")a.published=e.target.checked;
  };
  host.onchange=async e=>{
   if(e.target.dataset.select==="category"){ci=+e.target.value;ai=0;draw();}
   if(e.target.dataset.select==="article"){ai=+e.target.value;draw();}
   if(e.target.hasAttribute("data-image")){const f=e.target.files[0];if(!f)return;const article=a;try{const compressed=await compressHelpImage(f);article.image=compressed;dirty=true;draw();}catch(err){host.querySelector("[data-status]").textContent=err.message;}}
  };
  const move=(arr,i,d)=>{const j=i+d;if(j<0||j>=arr.length)return i;[arr[i],arr[j]]=[arr[j],arr[i]];return j;};
  host.onclick=async e=>{
   const b=e.target.closest("[data-h]");if(!b)return;const act=b.dataset.h;
   if(act==="save"){b.disabled=true;try{const payload=copy(cs);for(const c of payload)for(const a of c.articles)a.steps=a.steps.map(s=>s.trim()).filter(Boolean);const result=await request(true,{categories:payload,revision:rev});rev=result.revision;dirty=false;host.querySelector("[data-status]").textContent="Справочник сохранён.";}catch(e){host.querySelector("[data-status]").textContent=e.message;}finally{b.disabled=false;}return;}
   if(act==="newcat"){cs.push({id:id(),title:"Новая категория",description:"",role:"all",published:false,articles:[]});ci=cs.length-1;ai=0;}
   if(act==="newarticle"){c.articles.push({id:id(),title:"Новая статья",steps:["Опиши действие"],tip:"",image:"",target:"",published:false});ai=c.articles.length-1;}
   if(act==="cup")ci=move(cs,ci,-1);if(act==="cdown")ci=move(cs,ci,1);
   if(act==="aup")ai=move(c.articles,ai,-1);if(act==="adown")ai=move(c.articles,ai,1);
   if(act==="delcat"&&confirm("Удалить категорию со статьями?")){cs.splice(ci,1);ci=Math.max(0,ci-1);ai=0;}
   if(act==="delarticle"&&confirm("Удалить статью?")){c.articles.splice(ai,1);ai=Math.max(0,ai-1);}
   if(act==="delimage")a.image="";
   dirty=true;draw();
  };
 }
 draw();
}

export async function compressHelpImage(file){
 if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>15000000)throw new Error("Выбери PNG, JPEG или WebP до 15 МБ.");
 const url=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});
 try{
  const img=new Image();img.src=url;await img.decode();
  const canvas=document.createElement("canvas");
  let ratio=Math.min(1,800/Math.max(img.width,img.height));
  for(let attempt=0;attempt<5;attempt++){
   canvas.width=Math.max(1,Math.round(img.width*ratio));canvas.height=Math.max(1,Math.round(img.height*ratio));
   canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
   for(const q of [.85,.72,.6,.48,.35]){
    const data=canvas.toDataURL("image/webp",q);
    if(data.startsWith("data:image/webp;")&&data.length<=53350)return data;
   }
   ratio*=.8;
  }
  throw new Error("Не удалось сжать изображение до 40 КБ.");
 }finally{}
}
