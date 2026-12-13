import {mountOnboardingEntry} from '/onboarding-flow.js?v=14';
import {mountContextEntry} from '/onboarding-context.js?v=10';
import {setOnboardingAccount} from '/onboarding-settings.js?v=6';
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
 catalog:'<header class="page-head"><button data-action="exercise-form" data-tour-id="catalog-custom">Добавить</button></header><div class="filters" data-tour-id="catalog-filters"><input name="catalog-search" data-tour-id="catalog-search"></div><div id="catalog-list" data-tour-id="catalog-results">Жим</div>',
 history:'<header class="page-head"><button data-action="new" data-value="workout" data-tour-id="history-new">Записать</button></header><div class="empty" data-tour-id="history-record">Нет истории</div>',
 progress:'<select name="progress-exercise" data-tour-id="progress-exercise"><option>Жим</option></select><select name="progress-metric" data-tour-id="progress-metric"><option>Вес</option></select><div id="progress-results" data-tour-id="progress-chart">График</div>',
 achievements:'<div class="award-hero" data-tour-id="award-level">Уровень</div><button class="award-track" data-tour-id="award-next">Награда</button><div class="award-grid" data-tour-id="award-collection">Коллекция</div>',
 body:'<div id="body-page"><div class="body-tabs" data-tour-id="body-tabs"><button data-value="measure" data-tour-id="body-measure">Замеры</button><button data-value="progress" data-tour-id="body-progress">Прогресс</button><button data-value="avatar" data-tour-id="body-avatar">Аватар</button></div></div>',
 coach:'<select id="coach-athlete" data-tour-id="coach-switch"><option>Мой дневник</option></select><div id="coach-summary"><select data-coach-filter data-tour-id="coach-filter"><option>Все</option></select><div class="coach-list" data-tour-id="coach-list">Подопечные</div></div>',
 templates:'<header class="page-head"><button data-action="new" data-value="template" data-tour-id="template-new">Создать</button></header><section><a class="button" href="#generator" data-tour-id="template-generator">Открыть генератор</a></section><div class="record" data-tour-id="template-list">Шаблон</div>',
 character:'<div id="motivator-settings"><form data-tour-id="character-settings">Настройки</form><div class="character-preview-model" data-tour-id="character-preview">Предпросмотр</div></div>'
};
window.openContextFixture=page=>{
 container.innerHTML=window.contextFixtures[page];
 mountContextEntry(container,{page,owner:'fixture',appRoot:root,canStart:()=>true,coach:true});
};
window.testCharacter=async hero=>{
 const {createTutorialGuide}=await import('/onboarding-guide.js?v=2');
 const {saveMotivatorSettings}=await import('/motivator.js?v=5.1.48-breath-tour1');
 const host=document.createElement('div');host.className='ld-tour-guide';document.body.append(host);
 saveMotivatorSettings('guide-fixture',{hero,enabled:true});
 const guide=createTutorialGuide(host,{owner:'guide-fixture'});
 guide.showStep('create');
 const ok=await guide.ready;
 window.guideFixture={host,guide};
 return ok;
};
window.clearCharacter=()=>{window.guideFixture.guide.destroy();window.guideFixture.host.remove();};
