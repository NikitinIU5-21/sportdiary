import {loadGuideMedia,guideInstruction,guideWarning,guideError,imageMarkup} from "./body-guide-static.js?v=6";
import {silhouette,hints} from "./anatomy.js?v=20261213-guide1";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=x=>Number(x).toLocaleString("ru",{maximumFractionDigits:1});
export function previousValue(rows,key,day){return rows.filter(r=>r.day<day&&r.values[key]!=null).sort((a,b)=>b.day.localeCompare(a.day))[0];}
export function illustration(key,sex){
 if(["weight","fat","muscle"].includes(key)){
 const label=key==="weight"?"кг":key==="fat"?"%":"кг мышц";
 return `<svg viewBox="0 0 240 160" role="img" aria-label="Весы или анализатор состава тела"><rect x="45" y="12" width="150" height="136" rx="26" fill="#52525b" stroke="#a1a1aa"/><rect x="83" y="25" width="74" height="30" rx="6" fill="#18181b"/><text x="120" y="45" fill="#fff" text-anchor="middle" font-size="12">${label}</text><g fill="#a1a1aa"><ellipse cx="88" cy="99" rx="17" ry="33"/><ellipse cx="152" cy="99" rx="17" ry="33"/></g></svg>`;
 }
 const parts={neck:"75 35 90 60",shoulderWidth:"45 53 150 65",shoulders:"45 60 150 80",chest:"48 68 144 85",waist:"65 115 110 65",abdomen:"65 132 110 65",hips:"55 152 130 80"};
 const side=key.endsWith("L")?1:-1;
 const limb=key.startsWith("biceps")?[113,75]:key.startsWith("forearm")?[162,75]:key.startsWith("thigh")?[225,80]:[280,75];
 const crop=parts[key]||`${120+side*(key.startsWith("biceps")||key.startsWith("forearm")?53:20)-48} ${limb[0]-limb[1]/2} 96 ${limb[1]}`;
 return silhouette({},sex,"front",key).replace('viewBox="0 0 240 345"',`viewBox="${crop}"`).replace('role="group"','role="img"');
}
export function mountGuide(form,rows,sex,initial="guided",hero=2){
 const cards=[...form.querySelectorAll("[data-measure-key]")],panel=form.querySelector("[data-guide-panel]");
 if(!panel||!cards.length)return;
 let mode=initial,step=0,media=null;
 const art=key=>imageMarkup(media,hero,sex,key)||illustration(key,sex);
 const note=key=>[guideWarning(key),guideError(key)?"Типичная ошибка: "+guideError(key):""].filter(Boolean).map(t=>`<p class="muted">${esc(t)}</p>`).join("");
 const firstEmpty=cards.findIndex(c=>c.querySelector("input").value==="");
 if(cards.some(c=>c.querySelector("input").value!=="")&&firstEmpty>=0)step=firstEmpty;
 for(const card of cards){
  const help=card.querySelector("details");
  if(help?.querySelector("small"))help.querySelector("small").textContent=guideInstruction(card.dataset.measureKey,sex);
  if(help)help.addEventListener("toggle",()=>{if(help.open&&!help.querySelector(".guide-illustration")){const diagram=document.createElement("div");diagram.className="guide-illustration";diagram.innerHTML=art(card.dataset.measureKey)+note(card.dataset.measureKey);help.append(diagram);}});
 }

 const nav=document.createElement("div");nav.className="guide-nav";form.querySelector(".guide-fields").after(nav);
 function refresh(rebuild=true){
  cards.forEach((card,i)=>{card.hidden=mode==="guided"&&i!==step;const key=card.dataset.measureKey,input=card.querySelector("input"),unit=key==="fat"?"%":key==="weight"||key==="muscle"?"кг":"см",previous=previousValue(rows,key,form.elements.day.value),out=card.querySelector("[data-previous]");out.textContent=previous?`Прошлый: ${fmt(previous.values[key])} ${unit} · ${previous.day}`:"Нет предыдущего замера";if(previous&&input.value!==""&&input.validity.valid){const d=Number(input.value)-previous.values[key];out.textContent+=` · Изменение: ${d>0?"+":""}${fmt(d)} ${unit}`;}}); 
  panel.hidden=nav.hidden=mode!=="guided";
  const photo=form.querySelector(".photo-fields");if(photo)photo.hidden=mode==="guided";
  const progress=panel.querySelector(".guide-progress");if(progress)progress.textContent=`Шаг ${step+1} из ${cards.length} · заполнено ${cards.filter(c=>c.querySelector("input").value!=="").length}`;
  form.querySelectorAll("[data-guide-mode]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.guideMode===mode)));
  if(!rebuild)return;
  const current=cards[step],key=current.dataset.measureKey;
  panel.innerHTML=`<p class="guide-progress">Шаг ${step+1} из ${cards.length} · заполнено ${cards.filter(c=>c.querySelector("input").value!=="").length}</p><progress max="${cards.length}" value="${step+1}"></progress><h3 tabindex="-1">${esc(current.querySelector("label").firstChild.textContent.trim())}</h3><div class="guide-illustration">${art(key)}</div><p>${esc(guideInstruction(key,sex))}</p>${note(key)}<small>${key.endsWith("L")?"Измеряй свою левую сторону.":key.endsWith("R")?"Измеряй свою правую сторону.":""} ${["weight","fat","muscle"].includes(key)?"Используй один и тот же прибор.":"Лента прилегает без сдавливания. Повторяй замер в той же позе."}</small>`;
  nav.innerHTML=`<button type="button" class="button" data-guide-action="back" ${step===0?"disabled":""}>Назад</button><button type="button" class="button primary" data-guide-action="next">${step===cards.length-1?"К итогам":"Далее"}</button><button type="button" class="button" data-guide-action="skip">${step===cards.length-1?"К списку":"Пропустить"}</button>`;
 }
 form.addEventListener("click",ev=>{const b=ev.target.closest("[data-guide-mode],[data-guide-action]");if(!b)return;if(b.dataset.guideMode)mode=b.dataset.guideMode;else if(b.dataset.guideAction==="back")step=Math.max(0,step-1);else{if(b.dataset.guideAction==="next"&&!cards[step].querySelector("input").reportValidity())return;if(step===cards.length-1)mode="quick";else step++;}refresh();if(mode==="guided"&&b.dataset.guideAction)panel.querySelector("h3")?.focus({preventScroll:true});else if(["next","skip"].includes(b.dataset.guideAction)&&step===cards.length-1){const photo=form.querySelector(".photo-fields");if(photo){photo.scrollIntoView({block:"start"});photo.querySelector("legend")?.focus({preventScroll:true});}}});
 form.addEventListener("input",()=>refresh(false));
 form.addEventListener("invalid",ev=>{const i=cards.findIndex(c=>c.contains(ev.target));if(i>=0&&cards[i].hidden){mode="quick";refresh();}},true);
 refresh();
 loadGuideMedia(hero,sex).then(result=>{
  if(!result||!form.isConnected)return;media=result;
  for(const card of cards){const diagram=card.querySelector("details .guide-illustration");if(diagram)diagram.innerHTML=art(card.dataset.measureKey)+note(card.dataset.measureKey);}
  refresh();
 });
}
