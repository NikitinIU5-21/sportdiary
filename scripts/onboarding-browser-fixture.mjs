import {mountOnboardingEntry} from '/onboarding-flow.js?v=7';
import {mountContextEntry} from '/onboarding-context.js?v=5';
import {setOnboardingAccount} from '/onboarding-settings.js?v=3';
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
const opts={accountId:'fixture',characterOwner:'fixture',catalog:[{id:'bench',name:'Жим штанги лёжа',tracking:'strength'}],typeOf:e=>e.tracking,canStart:()=>true,appRoot:root};
mountOnboardingEntry(container,opts);
window.showContext=()=>mountContextEntry(container,{page:'plan',owner:'fixture',appRoot:root,canStart:()=>true});
window.ready=true;
