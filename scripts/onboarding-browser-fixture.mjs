import {mountOnboardingEntry} from '/onboarding-flow.js?v=10';
import {mountContextEntry} from '/onboarding-context.js?v=7';
import {setOnboardingAccount} from '/onboarding-settings.js?v=4';
let state={version:1,revision:0,welcome:'accepted',settings:{intro:true,contextual:true,mascot:false},tours:{}};
const copy=v=>JSON.parse(JSON.stringify(v));
const root=document.querySelector('#app'),container=document.querySelector('#content');
window.realWrites=0;document.querySelector('[data-action=new]').onclick=()=>window.realWrites++;
window.syncClient=setOnboardingAccount({owner:'fixture',valid:()=>true,request:async(endpoint,body)=>{
 if(endpoint!=='onboarding')throw Error('unexpected endpoint '+endpoint);
 if(body){if(body.revision!==state.revision)throw Object.assign(Error('conflict'),{status:409,result:{onboarding:copy(state)}});state.revision++;if(body.kind==='tour')state.tours[body.tour]=copy(body);}
 return {onboarding:copy(state)};
}});
await window.syncClient.refresh();
const opts={accountId:'fixture',characterOwner:'fixture',catalog:[{id:'bench',name:'Жим штанги лёжа',tracking:'strength'}],typeOf:e=>e.tracking,canStart:()=>true,appRoot:root,startReal:()=>{window.realWrites++;}};
mountOnboardingEntry(container,opts);
window.showContext=()=>mountContextEntry(container,{page:'plan',owner:'fixture',appRoot:root,canStart:()=>true});
window.ready=true;

window.contextFixtures={
 catalog:'<header class="page-head"><button data-action="exercise-form">Добавить</button></header><div class="filters"><input name="catalog-search"></div><div id="catalog-list">Жим</div>',
 history:'<header class="page-head"><button data-action="new" data-value="workout">Записать</button></header><div class="empty">Нет истории</div>',
 progress:'<select name="progress-exercise"><option>Жим</option></select><select name="progress-metric"><option>Вес</option></select><div id="progress-results">График</div>',
 achievements:'<div class="award-hero">Уровень</div><button class="award-track">Награда</button><div class="award-grid">Коллекция</div>',
 body:'<div id="body-page"><div class="body-tabs"><button data-value="measure">Замеры</button><button data-value="progress">Прогресс</button><button data-value="avatar">Аватар</button></div></div>',
 coach:'<select id="coach-athlete"><option>Мой дневник</option></select><div id="coach-summary"><select data-coach-filter><option>Все</option></select><div class="coach-list">Подопечные</div></div>',
 templates:'<header class="page-head"><button data-action="new" data-value="template">Создать</button></header><section><a class="button" href="#generator">Открыть генератор</a></section><div class="record">Шаблон</div>',
 character:'<div id="motivator-settings"><form>Настройки</form><div class="character-preview-model">Предпросмотр</div></div>'
};
window.openContextFixture=page=>{
 container.innerHTML=window.contextFixtures[page];
 mountContextEntry(container,{page,owner:'fixture',appRoot:root,canStart:()=>true,coach:true});
};
window.testCharacter=async hero=>{
 const {createTutorialGuide}=await import('/onboarding-guide.js?v=1');
 const {saveMotivatorSettings}=await import('/motivator.js?v=5.1.48-breath');
 const host=document.createElement('div');host.className='ld-tour-guide';document.body.append(host);
 saveMotivatorSettings('guide-fixture',{hero,enabled:true});
 const guide=createTutorialGuide(host,{owner:'guide-fixture'});
 guide.showStep('create');
 const ok=await guide.ready;
 window.guideFixture={host,guide};
 return ok;
};
window.clearCharacter=()=>{window.guideFixture.guide.destroy();window.guideFixture.host.remove();};
