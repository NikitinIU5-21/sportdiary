const progressIds=["history","progress","achievements"];
const mainIds=["overview","plan",...progressIds];
const groups=[["Тренировки",["templates","generator","catalog","gym"]],["Физическая форма",["body","anatomy"]],["Приложение",["settings","help"]]];
const active=(current,id)=>id==="progress"?progressIds.includes(current):id==="more"?!mainIds.includes(current):current===id;
const currentAttr=(yes)=>yes?' aria-current="page"':"";
export function bottomNavigation(current,icon){
 const link=(id,label,symbol)=>'<a href="#'+id+'"'+currentAttr(active(current,id))+'>'+icon(symbol)+'<span>'+label+'</span></a>';
 return '<nav class="bottom-nav" aria-label="Основная навигация">'+link("overview","Обзор","home")+link("plan","План","calendar")+'<button type="button" class="bottom-start" data-action="mobile-start" aria-label="Начать тренировку"><span class="bottom-plus">'+icon("plus")+'</span><span>Записать</span></button>'+link("progress","Прогресс","chart")+link("more","Ещё","menu")+'</nav>';
}
export function progressNavigation(current,icon){
 if(!progressIds.includes(current))return "";
 return '<nav class="progress-navigation" aria-label="Разделы прогресса">'+[["history","История","clock"],["progress","Прогресс","chart"],["achievements","Достижения","award"]].map(([id,label,symbol])=>'<a href="#'+id+'"'+currentAttr(current===id)+'>'+icon(symbol)+'<span>'+label+'</span></a>').join("")+'</nav>';
}
export function moreMenu({nav,adminNav,admin,coach,own,login,icon,esc,pendingImport}){
 const row=(id,label,symbol)=>'<a class="more-row" href="#'+id+'"><span class="more-icon">'+icon(symbol)+'</span><strong>'+esc(label)+'</strong>'+icon("chevronRight")+'</a>';
 const group=(title,rows)=>'<section class="more-group"><h2>'+title+'</h2><div class="more-card">'+rows.join("")+'</div></section>';
 const profile=own?'<a class="more-profile panel" href="#settings-account"><span class="more-profile-avatar">'+icon("person")+'</span><span><strong>'+esc(login)+'</strong><small>Личный аккаунт</small></span>'+icon("chevronRight")+'</a>':'<div class="more-profile panel"><span class="more-profile-avatar">'+icon("person")+'</span><span><strong>'+esc(login)+'</strong><small>Дневник подопечного</small></span></div>';
 return '<div class="more-menu">'+profile+groups.map(([title,ids])=>group(title,ids.map(id=>row(id,...nav[id])))).join("")+(coach?group("Тренер",[row("coach","Мои подопечные","athletes")]):"")+(admin?group("Администрирование",Object.entries(adminNav).map(([id,[label,symbol]])=>row(id,label,symbol))):"")+pendingImport+'<small class="more-footer">MySportDairy</small></div>';
}
export function desktopNavigation({nav,adminNav,current,coach,admin,own,icon}){
 const link=(id,label,symbol)=>'<a href="#'+id+'"'+currentAttr(current===id||id==="settings"&&(current.startsWith("settings-")||current==="character"))+' title="'+label+'">'+icon(symbol)+'<span>'+label+'</span></a>';
 const section=(title,ids)=>'<div class="desktop-nav-group"><small>'+title+'</small>'+ids.map(id=>link(id,...nav[id])).join("")+'</div>';
 return '<nav id="sections" class="desktop-navigation" aria-label="Разделы">'+section("Главное",["overview","plan","history","progress","achievements"])+groups.map(([title,ids])=>section(title,ids)).join("")+(coach?'<div class="desktop-nav-group"><small>Тренер</small>'+link("coach","Мои подопечные","athletes")+'</div>':"")+(admin?'<div class="desktop-nav-group"><small>Администрирование</small>'+Object.entries(adminNav).map(([id,[label,symbol]])=>link(id,label,symbol)).join("")+'</div>':"")+'</nav>';
}
