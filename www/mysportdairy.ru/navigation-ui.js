const progressIds=["history","progress","achievements"];
const mainIds=["overview","plan",...progressIds];
const groups=[["Тренировки",["templates","generator","catalog","gym"]],["Физическая форма",["body","anatomy","recovery"]],["Приложение",["settings","help"]]];
export const defaultBottomLayout=Object.freeze(["overview","plan","progress"]);
export const bottomSections=Object.freeze({
 overview:["Обзор","home","Обзор"],plan:["План","calendar","Мой план"],progress:["Прогресс","chart","Прогресс"],history:["История","clock","История тренировок"],achievements:["Награды","award","Достижения"],templates:["Тренировки","layers","Каталог тренировок"],generator:["Генератор","wand","Генератор тренировок"],catalog:["Упражнения","library","Каталог упражнений"],gym:["Мой зал","gym","Мой зал"],body:["Моё тело","body","Моё тело"],anatomy:["Анатомия","anatomy","Анатомия"],settings:["Настройки","settings","Настройки"],help:["Справка","bookOpen","О приложении"]
});
export function cleanBottomLayout(value){
 return Array.isArray(value)&&value.length>=1&&value.length<=3&&new Set(value).size===value.length&&value.every(id=>typeof id==="string"&&Object.hasOwn(bottomSections,id))?[...value]:null;
}
export function bottomActive(current,items=defaultBottomLayout){
 const layout=cleanBottomLayout(items)??defaultBottomLayout;
 if(layout.includes(current))return current;
 if(layout.includes("progress")&&progressIds.includes(current))return "progress";
 if(layout.includes("settings")&&(current.startsWith("settings-")||current==="character"))return "settings";
 return "more";
}
export function extraMainSections(items=defaultBottomLayout){
 const layout=cleanBottomLayout(items)??defaultBottomLayout;
 return mainIds.filter(id=>!layout.includes(id)&&!(layout.includes("progress")&&progressIds.includes(id)));
}
export function bottomSlots(items=defaultBottomLayout){
 const layout=cleanBottomLayout(items)??defaultBottomLayout;
 return [...layout.slice(0,Math.ceil(layout.length/2)),"start",...layout.slice(Math.ceil(layout.length/2)),"more"];
}
const pendingKey=owner=>"lift.nav.bottom.pending.v1."+encodeURIComponent(owner);
export function readBottomPending(owner,storage){
 try{const p=JSON.parse(storage.getItem(pendingKey(owner))||"null"),base=cleanBottomLayout(p?.base),items=cleanBottomLayout(p?.items);return base&&items?{base,items}:null;}catch{return null;}
}
export function saveBottomPending(owner,value,storage){
 const base=cleanBottomLayout(value?.base),items=cleanBottomLayout(value?.items);
 if(!base||!items)throw Error("Некорректная нижняя панель.");
 storage.setItem(pendingKey(owner),JSON.stringify({base,items}));
}
export function clearBottomPending(owner,storage){try{storage.removeItem(pendingKey(owner));}catch{}}
const currentAttr=(yes)=>yes?' aria-current="page"':"";
export function bottomNavigation(current,icon,items=defaultBottomLayout){
 const selected=bottomActive(current,items),slots=bottomSlots(items);
 const link=(id,label,symbol,full=label)=>'<a href="#'+id+'" aria-label="'+full+'"'+currentAttr(selected===id)+'>'+icon(symbol)+'<span>'+label+'</span></a>';
 return '<nav class="bottom-nav" data-nav-size="'+slots.length+'" aria-label="Основная навигация">'+slots.map(id=>id==="start"?'<button type="button" class="bottom-start" data-action="mobile-start" aria-label="Начать тренировку"><span class="bottom-plus">'+icon("plus")+'</span><span>Записать</span></button>':id==="more"?link("more","Ещё","menu"):link(id,...bottomSections[id])).join("")+'</nav>';
}
export function progressNavigation(current,icon){
 if(!progressIds.includes(current))return "";
 return '<nav class="progress-navigation" aria-label="Разделы прогресса">'+[["history","История","clock"],["progress","Прогресс","chart"],["achievements","Достижения","award"]].map(([id,label,symbol])=>'<a href="#'+id+'"'+currentAttr(current===id)+'>'+icon(symbol)+'<span>'+label+'</span></a>').join("")+'</nav>';
}
export function moreMenu({nav,adminNav,clubNav={},admin,clubAdmin=false,coach,own,login,icon,esc,pendingImport,bottomLayout=defaultBottomLayout}){
 const row=(id,label,symbol)=>'<a class="more-row" href="#'+id+'"><span class="more-icon">'+icon(symbol)+'</span><strong>'+esc(label)+'</strong>'+icon("chevronRight")+'</a>';
 const group=(title,rows)=>'<section class="more-group"><h2>'+title+'</h2><div class="more-card">'+rows.join("")+'</div></section>';
 const profile=own?'<a class="more-profile panel" href="#settings-account"><span class="more-profile-avatar">'+icon("person")+'</span><span><strong>'+esc(login)+'</strong><small>Личный аккаунт</small></span>'+icon("chevronRight")+'</a>':'<div class="more-profile panel"><span class="more-profile-avatar">'+icon("person")+'</span><span><strong>'+esc(login)+'</strong><small>Дневник подопечного</small></span></div>';
 const extra=extraMainSections(bottomLayout);
 const configure=own?'<a class="button bottom-configure-link" href="#settings-navigation">'+icon("settings")+' Настроить нижнюю панель</a>':"";
 return '<div class="more-menu">'+profile+configure+(extra.length?group("Основные разделы",extra.map(id=>row(id,...nav[id]))):"")+groups.map(([title,ids])=>group(title,ids.filter(id=>id!=="recovery"||((own||coach)&&!admin&&!clubAdmin&&Object.hasOwn(nav,"recovery"))).map(id=>row(id,...nav[id])))).join("")+(coach?group("Тренер",[row("coach","Мои подопечные","athletes")]):"")+(clubAdmin?group("Мой клуб",Object.entries(clubNav).map(([id,[label,symbol]])=>row(id,label,symbol))):"")+(admin?group("Администрирование",Object.entries(adminNav).map(([id,[label,symbol]])=>row(id,label,symbol))):"")+pendingImport+'<small class="more-footer">MySportDairy</small></div>';
}
export function desktopNavigation({nav,adminNav,clubNav={},current,coach,admin,clubAdmin=false,own,icon}){
 const link=(id,label,symbol)=>'<a href="#'+id+'"'+currentAttr(current===id||id==="settings"&&(current.startsWith("settings-")||current==="character"))+' title="'+label+'">'+icon(symbol)+'<span>'+label+'</span></a>';
 const section=(title,ids)=>'<div class="desktop-nav-group"><small>'+title+'</small>'+ids.filter(id=>id!=="recovery"||((own||coach)&&!admin&&!clubAdmin&&Object.hasOwn(nav,"recovery"))).map(id=>link(id,...nav[id])).join("")+'</div>';
 return '<nav id="sections" class="desktop-navigation" aria-label="Разделы">'+section("Главное",["overview","plan","history","progress","achievements"])+groups.map(([title,ids])=>section(title,ids)).join("")+(coach?'<div class="desktop-nav-group"><small>Тренер</small>'+link("coach","Мои подопечные","athletes")+'</div>':"")+(clubAdmin?'<div class="desktop-nav-group"><small>Мой клуб</small>'+Object.entries(clubNav).map(([id,[label,symbol]])=>link(id,label,symbol)).join("")+'</div>':"")+(admin?'<div class="desktop-nav-group"><small>Администрирование</small>'+Object.entries(adminNav).map(([id,[label,symbol]])=>link(id,label,symbol)).join("")+'</div>':"")+'</nav>';
}
