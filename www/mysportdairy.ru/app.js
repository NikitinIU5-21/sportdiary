import {defaultLayout,cleanLayout,metricMarkup,overviewMarkup,mountOverviewEditor,readOverviewPending,saveOverviewPending,clearOverviewPending} from './overview-builder.js?v=5-catalog4';
import {periodStats,exerciseWidget,measurementWidget} from './overview-analytics.js?v=1.2';
import {periods} from './overview-builder.js?v=5-catalog4';
import {weeklySummary,weeklyMarkup} from './training-overview.js?v=1';
import {analytics,analyticsContext,analyticsConsentPanel,analyticsOffline} from './analytics.js?v=3';
import {mountMotivator,clearMotivator,mountMotivatorSettings,motivatorSet,mountMotivatorFinish,hydrateMotivatorSettings,loadMotivatorSettings} from './motivator.js?v=5.1.48-breath-tour1';
import {weeklyPlanComplete,completionEvent} from './motivator-engine.js?v=2.20';
import {setCompletionMark,hasRecordedMetrics} from './set-completion.js?v=1';
import {mountWorkoutLibrary} from './workout-library-ui.js?v=3-map';
import {mountWorkoutGymFit} from './gym-workout-fit-ui.js?v=1';
import {mountGym,mountGymExercise} from './gym.js?v=17-boomerang-qr';
import {mountClubAdmin,mountClubStaffAdmin} from './club-admin.js?v=9-boomerang-members';
import {mountClubJoin,activatePendingClub,readPendingClub} from './club-join.js?v=3';
import {createMotionPass} from './motion-gym-pass.js?v=6-resume';
import {parseQrHash,mountQrCard,fetchQrCard,clubJoinReturnQrKey} from './gym-qr.js?v=7';
import {qrSignupFields,clearQrAnalytics} from './gym-qr-analytics.js?v=1';
import {qrDraftChoices,qrAppend,qrPrevious} from './gym-qr-workout.js?v=1';
import {muscles as smartMuscles} from './muscle-classification-data.js?v=20261204-muscles1';
import {types as trackingTypes,fields as trackingFields,typeOf,candidates,replaceItem,formatSet,levels as smartLevels} from './smart-editor.js?v=2-hms';
import {mountLoadMap} from "./plan-map.js?v=2";
import {mountPlanLoad} from "./plan-load.js?v=20261206-smart2";
import {mountPhotoAdmin} from "./body-photos.js?v=20261214-retention1";
import {matchesClassification,muscleLabels,classificationFields,mountClassification,readClassification,classificationFilter,updateClassificationFilter} from "./muscle-classification.js?v=20261204-muscles1";
import {matchesExercise,equipment,gallery,alternatives} from "./catalog-enhance.js?v=20261209-media1";
import {mountExerciseDrag,moveItem} from "./exercise-drag.js?v=20261204-planedit";
import {mountHelp,mountHelpAdmin,setHelpTopic,compressHelpImage} from "./help.js?v=20261214-noavatar1-catalog5";
import {mountPush} from "./push-ui.js?v=20261203-pwa";
import {scopeKey,enqueue,pending,flush,saveSnapshot,readSnapshot,clearSnapshot,mountStatus,currentPwaLaunch} from "./pwa.js?v=20261203-pwa2-canonical1";
import {deriveInsights} from "./smart-hints-stats.js?v=1";
import {planEntries} from "./planner.js?v=20261208-loadmap1-tour1-catalog4";
import {mountPlanner} from "./planner.js?v=20261208-loadmap1-tour1-catalog4";
import {coachBar,mountCoachSummary,mountCoachAdmin,mountCoachConsent} from "./coach.js?v=20261204-training1-tour1-acl1";
import { mountBody } from "./body.js?v=20261214-overview2-privacy1-retention1-ov3-acl1";
import {settingsRoutes,settingsMenu,mountTimerSettings,mountLearningPreferences} from "./settings-ui.js?v=6-motion";
import {mountPrivacy} from "./privacy.js?v=3";
import {winterEnabled,isWinterSeason,winterGarland,winterCard,winterAwards,winterPreferenceRow,mountWinterPreference,mountWinterPortrait,winterFinishGreeting} from "./winter-theme.js?v=2";
import {bottomNavigation,moreMenu,progressNavigation,desktopNavigation,defaultBottomLayout,cleanBottomLayout,readBottomPending,saveBottomPending,clearBottomPending} from "./navigation-ui.js?v=5-club-admin";
import {mountBottomBuilder} from "./bottom-navigation-builder.js?v=3-catalog5";
import {createLayoutAutosave} from "./layout-autosave.js?v=1";
import { mountWorkoutNames } from "./workout-names.js?v=20261203-names";
import { defaults as restDefaults, mountRest, autoRest } from "./rest-timer.js?v=20261217-compact2";
import { calculateAchievements, categories, levels, metals, defaultThresholds } from './achievements.js?v=20261203-settings';
import { request, legacyRecords, importLegacy, setAthlete, getAthlete } from "./account.js?v=20261204-video7";
import { occurrenceDates, recurrenceMaxDays, recurrenceWeekday } from "./recurrence.js";
import { sortedWorkouts, plannedDates, lastSets, lastExercise, fillMissingSets, workoutStats, exerciseProgress } from "./model.js?v=20261213-workout1";
import { exerciseVideo, exerciseVideoSearch } from "./exercise-videos.js?v=20261204-video7";

import { mountOnboardingEntry, reconcileOnboarding, pauseOnboarding, isOnboardingActive } from "./onboarding-flow.js?v=15";
import { mountContextEntry, pauseContextTour, isContextActive } from "./onboarding-context.js?v=13-catalog5";
import { setOnboardingAccount, onboardingSettings, onboardingClient, mountLearningSettings, mountWelcome } from "./onboarding-settings.js?v=7";
import {mountHintSettings,mountInfoHints} from "./smart-hints-ui.js?v=3";
import {mountPersonalBackup} from "./personal-backup.js?v=2-catalog5";
import {clearSmartHints,queueSmartHint,markSmartFeature} from "./smart-hints-controller.js?v=5-catalog5";
import {hasRepeatedWorkout} from "./smart-hints-engine.js?v=3-catalog5";

import {setTableHead,setMetricInput,formatDuration,parseDuration} from "./workout-set-ui.js?v=2-hms";
import {filterPicker,pickerRow,pickerSearch} from "./workout-picker-ui.js?v=1";
import {mountExternalLogin} from "./yandex-login.js?v=5-qr05b";
const root = document.querySelector("#app");
const dialog = document.querySelector("#dialog");
const notification = document.querySelector("#notification");
let catalog=[], sharedTemplates=[], account, adminAccounts=[], pendingImport=[], importOffered=false, generatorModule, clubAdmin=false;
const exercises = new Map();
const adminNav={"onboarding-report":["Аналитика обучения","chart"],"gym-admin":["Оборудование залов","gymAdmin"],"club-staff-admin":["Администраторы клубов","users"],"anatomy-extra-admin":["Шуточный режим","extraAccess"],"photo-admin":["Фотодневник","camera"],"help-admin":["Редактор справки","bookEdit"],"coach-admin":["Тренеры","coach"],"achievement-settings":["Настройки достижений","awardSettings"],users:["Пользователи","users"],common:["Общий каталог","library"],"shared-templates":["Готовые тренировки","shared"]};
let bottomLayout=[...defaultBottomLayout],bottomBase=[...defaultBottomLayout];
let overviewLayout=[...defaultLayout],overviewBase=[...defaultLayout],overviewDraft=null;
const overviewOwner=()=>!getAthlete()&&account&&!account.temporary&&!account.admin&&account.role!=="club_admin"?(offlineOwner??account.login):null;
const layoutClients={};let layoutSyncDepth=0;
function buildLayoutClient(kind,{read,write,clear,clean,endpoint,key}){
 const isOverview=kind==="overview",selector=isOverview?"[data-ov-status]":"[data-nb-status]";
 return createLayoutAutosave({
  read:owner=>read(owner,localStorage),write:(owner,value)=>write(owner,value,localStorage),clear:owner=>clear(owner,localStorage),clean,
  valid:owner=>overviewOwner()===owner,online:()=>navigator.onLine,
  send:async(owner,pending)=>{try{return (await request(endpoint,{owner,...pending}))[key];}catch(error){if(error.status===409)throw Object.assign(new Error(error.message),{status:409,result:error.result?.[key]});throw error;}},
  onStatus:(owner,text)=>{const el=root.querySelector(selector);if(el)el.textContent=text;},
  onUpdate:(owner,base,items,conflict)=>{
   if(isOverview){overviewBase=base;overviewLayout=items;if(overviewDraft?.owner===owner)overviewDraft.items=items;}
   else{bottomBase=base;bottomLayout=items;}
   const snapshot=readSnapshot();if(snapshot?.offlineOwner===owner)saveSnapshot({...snapshot,[key]:base});
   if(conflict){notify(isOverview?"Обзор изменился на другом устройстве. Загружена версия из аккаунта.":"Нижняя панель изменена на другом устройстве. Загружена версия из аккаунта.");if(!draft&&!layoutSyncDepth&&diary)render();}
  }
 });
}
layoutClients.overview=buildLayoutClient("overview",{read:readOverviewPending,write:saveOverviewPending,clear:clearOverviewPending,clean:cleanLayout,endpoint:"overview/config",key:"overviewConfig"});
layoutClients.bottom=buildLayoutClient("bottom",{read:readBottomPending,write:saveBottomPending,clear:clearBottomPending,clean:cleanBottomLayout,endpoint:"navigation/config",key:"bottomNavigation"});
function flushLayouts(owner=overviewOwner()){if(!owner)return Promise.resolve();return Promise.all(Object.values(layoutClients).map(client=>client.flush(owner)));}

let restSettings={...restDefaults}, coachInfo={role:false,athletes:[],coaches:[]}, actorAccount;
const clubNav={"club-admin":["Кабинет клуба","gymAdmin"]};
const nav = {
 overview:["Обзор","home"], plan:["Мой план","calendar"], templates:["Каталог тренировок","layers"], generator:["Генератор","wand"],
 achievements:["Достижения","award"], history:["История","clock"], progress:["Прогресс","chart"], catalog:["Каталог упражнений","library"], gym:["Мой зал","gym"], body:["Моё тело","body"],anatomy:["Анатомия","anatomy"], settings:["Настройки","settings"], help:["О приложении","bookOpen"]
};
const effort = {easy:"Легко",normal:"Нормально",hard:"Сложно"};
const metrics = {seconds:"Длительность, с",meters:"Дистанция, м",weight:"Максимальный вес, кг",volume:"Объём нагрузки, кг",reps:"Всего повторений",difficulty:"Сложность, 1–5"};
const weekdays = ["Пн","Вт","Ср","Чт","Пт","Сб","Вс"];
const difficultyLabels = ["Очень легко","Легко","Умеренно","Тяжело","Очень тяжело"];
const difficultyBadge = value => Number.isInteger(value) && value>=1 && value<=5
 ? '<span class="difficulty difficulty-'+value+'" title="'+difficultyLabels[value-1]+'">Сложность '+value+'/5</span>' : "";
const noteBlock = (label,value) => value ? '<p class="workout-note"><strong>'+label+'</strong> '+esc(value)+'</p>' : "";
let progressSearch="";
let achievementConfig={thresholds:defaultThresholds,revision:0}, achievementHistory=[], diary, draft, weekOffset=0, progressExercise="", progressMetric="weight", toastTimer;
let draftStorageError=false;
let desktopCollapsed=false;try{desktopCollapsed=localStorage.getItem('lift.nav.desktop.collapsed')==='1';}catch{}
const paths={
 snowflake:"M12 2v20 M3.34 7l17.32 10 M3.34 17L20.66 7 M9 4l3 3 3-3 M9 20l3-3 3 3 M4 10l4-1-1-4 M20 14l-4 1 1 4 M4 14l4 1-1 4 M20 10l-4-1 1-4",
 wand:"M4 20L17 7l3 3L7 23z M5 3v6 M2 6h6 M17 1v4 M15 3h4",
 person:"M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M4 21v-2a8 8 0 0 1 16 0v2",
 chevronRight:"M9 5l7 7-7 7",

 gymAdmin:"M4 3h16v18H4z M8 7h8 M8 11h3 M8 15h3 M15 14l2 2-2 2-2-2z",
 gym:"M3 21V4h18v17 M3 8h18 M7 12v5 M17 12v5 M5 14h4 M15 14h4 M9 14h6",
 calculator:"M5 3h14v18H5z M8 6h8v4H8z M8 14h2 M14 14h2 M8 18h2 M14 18h2",
 extraAccess:"M3 3h18v18H3z M3 8h18 M7 5.5h.01 M10 5.5h.01 M8 13h8v5H8z M12 10v3",
 bookOpen:"M3 4h5q4 0 4 3v14q0-3-4-3H3z M12 7q0-3 4-3h5v14h-5q-4 0-4 3",
 bookEdit:"M3 3h12v18H3z M6 7h6 M6 11h3 M13 15l7-7 2 2-7 7-3 1z",
 camera:"M3 6h4l2-3h6l2 3h4v14H3z M12 10a4 4 0 1 0 0 8 4 4 0 0 0 0-8",
 anatomy:"M12 2v20 M8 4l-3 4 3 4-3 4 3 4 M16 4l3 4-3 4 3 4-3 4",
 body:"M12 2a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5 M7 10l5-2 5 2 3 6 M4 16l3-6 M12 8v8 M9 22l3-6 3 6",
 settings:"M10 3h4l1 3 3 1 3-1 2 4-2 2v3l2 2-2 4-3-1-3 1-1 2h-4l-1-2-3-1-3 1-2-4 2-2v-3l-2-2 2-4 3 1 3-1z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
 coach:"M12 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6 M5 20v-3a7 7 0 0 1 14 0v3 M3 11h4 M17 11h4 M9 14l3 3 3-3",
 users:"M9 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6 M2 21v-3a7 7 0 0 1 14 0v3 M17 4a3 3 0 0 1 0 6 M19 13a5 5 0 0 1 3 5v3",
 athletes:"M12 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6 M7 20v-3a5 5 0 0 1 10 0v3 M2 11h4 M4 9v4 M18 11h4 M20 9v4",
 awardSettings:"M8 3h8v8l-4 3-4-3z M10 14v6l2-2 2 2v-6 M3 6h2 M19 6h2 M3 10h2 M19 10h2",
 library:"M3 4h5v16H3z M10 4h4v16h-4z M16 5l4-1 3 15-4 1z",
 shared:"M3 4h12v15H3z M6 8h6 M6 12h6 M17 8h4v13H8v-2",

 award:"M12 3l3 3 4 1-1 5-3 3 1 6-4-3-4 3 1-6-3-3-1-5 4-1z",
 home:"M3 10l9-7 9 7v10H3z M9 20v-6h6v6",
 calendar:"M4 5h16v15H4z M4 10h16 M8 3v4 M16 3v4",
 layers:"M3 8l9-5 9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5",
 clock:"M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18 M12 7v5l3 2",
 chart:"M4 19V5 M4 19h16 M8 14l4-4 3 2 5-6",
 dumbbell:"M2 12h2 M20 12h2 M4 8h4v8H4z M16 8h4v8h-4z M8 12h8",
 bell:"M5 17h14l-2-3V9a5 5 0 0 0-10 0v5z M10 20h4 M12 2v2",
 backup:"M4 5c0-4 16-4 16 0s-16 4-16 0z M4 5v13c0 4 16 4 16 0V5 M4 11c0 4 16 4 16 0",
 lock:"M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3",
 plus:"M12 5v14 M5 12h14", menu:"M4 6h16 M4 12h16 M4 18h16",
 up:"M12 19V5 M5 12l7-7 7 7", down:"M12 5v14 M5 12l7 7 7-7", trash:"M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 10v7 M14 10v7", message:"M4 4h16v12H9l-5 4z", star:"M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z", play:"M8 5l12 7-12 7z", check:"M5 12l4 4L19 6", repeat:"M19 11a7 7 0 1 0-2 6 M19 5v6h-6"
};
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const icon=name=>paths[name]?`<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`:"";
const button=(action,label,{value="",day="",variant="",symbol="",aria="",tour=""}={})=>
 `<button type="button" class="button ${variant}" data-action="${action}" data-value="${esc(value)}" data-day="${esc(day)}"${tour?` data-tour-id="${esc(tour)}"`:""}${aria?` aria-label="${esc(aria)}"`:""}>${icon(symbol)}${label}</button>`;
const navButton=(page,text,tour="")=>`<a class="button" href="#${page}"${tour?` data-tour-id="${esc(tour)}"`:""}>${text}</a>`;
const heading=(text,actions="")=>`<header class="page-head"><h1>${text}</h1>${actions?`<div class="actions">${actions}</div>`:""}</header>`;
const panel=html=>`<section class="panel">${html}</section>`;
const empty=(title,text,action="")=>`<div class="empty"><h2>${title}</h2><p>${text}</p>${action}</div>`;
const input=(label,name,value="",type="text",attrs="")=>`<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${attrs}></label>`;
const select=(label,name,options,selected="",tour="")=>`<label>${label}<select name="${name}"${tour?` data-tour-id="${esc(tour)}"`:""}>${options.map(([id,text])=>`<option value="${esc(id)}" ${id===selected?"selected":""}>${esc(text)}</option>`).join("")}</select></label>`;
const tz="Europe/Moscow";
const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:tz}).format(new Date());
const winterAllowed=()=>!!account&&!account.temporary&&!account.admin&&!getAthlete()&&!draft&&isWinterSeason(today());
function applyWinter(enabled=winterEnabled(onboardingClient()?.get())){root.classList.toggle("winter-active",winterAllowed()&&enabled);}
const plus=(date,days)=>new Date(Date.parse(date)+days*86400000).toISOString().slice(0,10);
const fmt=(date,opts={day:"numeric",month:"short"})=>new Intl.DateTimeFormat("ru",{...opts,timeZone:"UTC"}).format(new Date(date));
const num=value=>new Intl.NumberFormat("ru",{maximumFractionDigits:2}).format(value);
const newButton=(kind,text,day="",tour="")=>button("new",text,{value:kind,day,symbol:"plus",variant:"primary",tour});
const planOpenButton=(id,day)=>button("open-plan","Открыть",{value:id,day,symbol:"calendar"});
const startButton=(id,day="")=>button("start","Начать",{value:id,day,symbol:"play",variant:"primary"});
const collection=kind=>({workout:"workouts",plan:"plans",template:"templates"})[kind];
const pageFor=kind=>({workout:"history",plan:"plan",template:"templates"})[kind];
const qrReturnKey="lift.qr.return.v1";let qrAuth=false;
const qrRoute=()=>parseQrHash(location.hash);
function rememberQr(){const token=qrRoute();if(token)try{sessionStorage.setItem(qrReturnKey,JSON.stringify({token,at:Date.now()}));}catch{}}
function restoreQr(){try{const saved=JSON.parse(sessionStorage.getItem(qrReturnKey)||"null"),valid=saved&&Number.isFinite(saved.at)&&Date.now()>=saved.at&&Date.now()-saved.at<30*60*1000&&parseQrHash("#gym-qr/"+saved.token);if(valid&&(!location.hash||location.hash==="#overview"||qrRoute()===saved.token)){history.replaceState(null,"","#gym-qr/"+saved.token);qrAuth=true;}else sessionStorage.removeItem(qrReturnKey);}catch{}}
const page=()=>{
 const id=location.hash.slice(1);
 if(account?.role==="super_admin"&&!account.temporary&&!getAthlete()){
  const allowed=new Set(["admin-home","club-admin","settings-account","help",...Object.keys(adminNav)]);
  return allowed.has(id)?id:"admin-home";
 }
 if(qrRoute()&&!getAthlete())return "gym-qr";
 const clubRoute=!getAthlete()&&(account?.admin||clubAdmin)&&(Object.hasOwn(clubNav,id)||id==="gym-admin");
 const publicClubRoute=id==="club-join"&&!getAthlete();
 return id==="more"||Object.hasOwn(nav,id)||settingsRoutes.includes(id)&&!getAthlete()||id==="character"&&!getAthlete()||id==="coach"&&coachInfo.role||account?.admin&&Object.hasOwn(adminNav,id)||clubRoute||publicClubRoute?id:"overview";
};
const getExercise=id=>exercises.get(id);
const activity=(id,day)=>day?diary.plans.find(item=>item.id===id):diary.templates.find(item=>item.id===id);
const numberOrNull=value=>value===""||value==null?null:Number(value);
const legacySetText=set=>`${set.drop?"↳ ":""}${set.kg==null?"—":num(set.kg)+" кг"} × ${set.reps==null?"—":num(set.reps)}`;
const setText=set=>set.seconds!=null||set.meters!=null||set.kg==null?esc(formatSet(set)):legacySetText(set);
const statList=entries=>`<dl class="stat-grid">${entries.map(([label,value])=>`<div class="stat"><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl>`;
const badge=text=>`<span class="pill">${text}</span>`;

const isAutosaved=entry=>entry&&!entry.editing&&(entry.kind==="template"||entry.kind==="workout");
const draftPrefix=()=>getAthlete()?`lift-diary.coach-draft.v1.${actorAccount?.login}:${getAthlete()}:`:`lift-diary.draft.v1.${account.login}:`;
function saveDraft() {
 if(!isAutosaved(draft)||!account)return;
 try{
  const key=draftPrefix()+draft.id;
  if(!draft.name.trim()&&!draft.items.length&&!draft.effort&&draft.date===today()&&!draft.planId&&!localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify({...draft,updatedAt:Date.now()}));
  draftStorageError=false;
 }catch{
  if(!draftStorageError)notify("Браузер не смог сохранить черновик. Оставь форму открытой.");
  draftStorageError=true;
 }
}
function readDrafts() {
 try{
  const prefix=draftPrefix();
  return Object.keys(localStorage).filter(key=>key.startsWith(prefix)).flatMap(key=>{
   try{
    const entry=JSON.parse(localStorage.getItem(key));
    if(isAutosaved(entry)&&(!entry.shared||account.admin)&&key===prefix+entry.id&&typeof entry.name==="string"&&Array.isArray(entry.items)&&
      Number.isFinite(entry.updatedAt)&&!(entry.shared?sharedTemplates:diary?.[collection(entry.kind)])?.some(record=>record.id===entry.id))return [entry];
   }catch{}
   return [];
  }).sort((a,b)=>b.updatedAt-a.updatedAt);
 }catch{return [];}
}
function forgetDraft(id) {
 try{localStorage.removeItem(draftPrefix()+id);}
 catch{notify("Браузер не смог удалить черновик.");}
}
function draftCards(kind,shared=false) {
 const entries=readDrafts().filter(entry=>entry.kind===kind&&!!entry.shared===shared);
 if(!entries.length)return "";
 return `<section class="stack"><h2>Черновики</h2><div class="cards">${entries.map(entry=>`<article class="record">
  <div class="record-head"><h3>${esc(entry.name.trim()||(kind==="template"?"Новая тренировка для каталога":"Новая тренировка"))}</h3>${badge(icon("clock")+" Черновик")}</div>
  <small>${kind==="workout"&&Number.isFinite(Date.parse(entry.date))?esc(fmt(entry.date))+" · ":""}Упражнений: ${entry.items.length}</small>
  <div class="actions">${button("resume-draft","Продолжить",{value:entry.id,variant:"primary",symbol:"play"})}
  ${button("discard-draft","Удалить черновик",{value:entry.id,variant:"quiet"})}</div></article>`).join("")}</div></section>`;
}

function calendar(now,plans,workouts) {
 const monday=plus(now,weekOffset*7-recurrenceWeekday(now));
 const days=Array.from({length:7},(_,i)=>{
  const day=plus(monday,i);
  const records=workouts.filter(w=>w.date===day);
  const slots=plans.filter(entry=>entry.date===day);
  return `<section class="day${day===now?" today":""}"${day===now?' aria-current="date"':""}>
   <h3><time datetime="${day}">${weekdays[i]} · ${fmt(day,{day:"numeric"})}</time>${day===now?" <small>Сегодня</small>":""}</h3>
   ${records.map(w=>`<div class="day-entry"><strong>${esc(w.name)}</strong>${badge("Завершена")}${button("detail","Результат",{value:w.id})}</div>`).join("")}
   ${slots.map(({plan})=>`<div class="day-entry"><strong>${esc(plan.name)}</strong><span class="pill planned">В плане</span>${planOpenButton(plan.id,day)}${startButton(plan.id,day)}</div>`).join("")}
   ${!records.length&&!slots.length?"<small>Нет тренировок</small>":""}
   ${button("new","Добавить",{value:"plan",day,symbol:"plus",variant:"quiet",aria:"Добавить тренировку на "+fmt(day)})}</section>`;
 }).join("");
 return `<div class="section-head"><div><h2>Моя неделя</h2><small>${fmt(monday)} — ${fmt(plus(monday,6),{day:"numeric",month:"short",year:"numeric"})}</small></div>
  <div class="actions">${button("week","Назад",{value:"-1",aria:"Предыдущая неделя"})}${button("week","Сегодня",{value:"today"})}${button("week","Дальше",{value:"1",aria:"Следующая неделя"})}</div></div>
  <div class="week">${days}</div>`;
}
const achievementState=()=>calculateAchievements(diary,today(),achievementHistory,achievementConfig.thresholds);
const awardImage=(key,alt="")=>`<img src="./awards/${key}.svg" alt="${esc(alt)}" width="120" height="120">`;
const awardProgress=(value,target)=>`<progress class="award-progress" value="${Math.min(value,target)}" max="${target}"></progress>`;
function achievementOverview(){
 const a=achievementState();
 return panel(`<div class="section-head"><h2>Мои достижения</h2>${navButton("achievements","Все")}</div><div class="award-overview">${awardImage("level-"+a.level.number,"Текущий уровень: "+a.level.name)}<div><h3>Уровень ${a.level.number} · ${a.level.name}</h3><small>${a.next?'До следующего уровня: '+a.values.count+' / '+a.next.target:'Максимальный уровень'}</small>${a.next?awardProgress(a.values.count,a.next.target):""}</div>${a.next?awardImage("level-"+a.next.number,"Следующий уровень: "+a.next.name):""}</div>${statList([["Серия",a.hasPlan?a.streak+" нед.":"Нет плана"],["Медали",a.medals.filter(m=>m.earned).length+"/12"],["Тренировки",a.values.count]])}`);
}
function awardDetail(m){
 return `<div class="award-detail">${awardImage(m.key,m.metal)}<h3>${m.metal}</h3><p>${esc(m.description)}</p><p>Цель: ${m.target} ${m.unit}</p>${awardProgress(m.value,m.target)}<p>${m.value} / ${m.target} ${m.unit}</p><p>${m.earned?"Получена "+fmt(m.date,{day:"numeric",month:"long",year:"numeric"}):"Ещё не получена"}</p></div>`;
}
function medalTile(m){
 return `<button type="button" class="award-tile ${m.earned?"earned":"locked"}" data-action="award-detail" data-value="${m.key}">${awardImage(m.key)}<strong>${m.metal}</strong><small>${m.target} ${m.unit}</small><span>${m.earned?"Получена":"Не получена"}</span></button>`;
}
function awardTrack(a,c){
 const medals=a.medals.filter(m=>m.id===c.id);
 const current=medals.filter(m=>m.earned).at(-1);
 const next=medals.find(m=>!m.earned);
 const target=next??current;
 const left=current?awardImage(current.key,"Получена: "+current.metal):`<span class="award-outline" role="img" aria-label="Наград пока нет">${awardImage(medals[0].key)}</span>`;
 return `<button type="button" class="award-next award-track" data-action="award-detail" data-value="${target.key}">${left}<div><strong>${c.name} · ${target.metal}</strong><small>${next?next.value+" / "+next.target+" "+next.unit:"Все награды получены"}</small>${next?awardProgress(next.value,next.target):""}</div>${next?awardImage(next.key,"Следующая награда: "+next.metal):""}</button>`;
}
function achievementsPage(){
 const a=achievementState();
 return `<div class="stack">${heading("Достижения")}<section class="award-hero" data-tour-id="award-level">${awardImage("level-"+a.level.number,"Текущий уровень: "+a.level.name)}<div><small>УРОВЕНЬ ${a.level.number}</small><h2>${a.level.name}</h2>${a.next?`<p>До уровня «${a.next.name}»: ${a.values.count} / ${a.next.target}</p>${awardProgress(a.values.count,a.next.target)}<small>Осталось тренировок: ${a.next.target-a.values.count}</small>`:"<p>Максимальный уровень</p>"}</div>${a.next?awardImage("level-"+a.next.number,"Следующий уровень: "+a.next.name):""}</section>${statList([["Текущая серия",a.hasPlan?a.streak+" нед.":"Нет плана"],["Лучшая серия",a.longest+" нед."],["Всего тренировок",a.values.count]])}<section class="panel stack" data-tour-id="award-next"><h2>Ближайшие награды</h2><div data-hint-info="awards"></div>${categories.map(c=>awardTrack(a,c)).join("")}</section><section class="panel stack" data-tour-id="award-collection"><div class="section-head"><h2>Коллекция наград</h2><span>${a.medals.filter(m=>m.earned).length}/12</span></div>${categories.map(c=>`<h3>${c.name}</h3><div class="award-grid">${a.medals.filter(m=>m.id===c.id).map(medalTile).join("")}</div>`).join("")}</section>${getAthlete()?"":winterAwards(diary.workouts,today(),icon)}</div>`;
}
function showNewAchievements(before,after){
 const earned=after.medals.filter(m=>m.earned&&!before.medals.find(old=>old.key===m.key)?.earned);
 const levelUp=after.level.number>before.level.number;
 if(!earned.length&&!levelUp)return false;
 openDialog("Новое достижение!",`<div class="stack">${levelUp?`<div class="award-detail">${awardImage("level-"+after.level.number)}<h3>Уровень ${after.level.number} · ${after.level.name}</h3></div>`:""}${earned.map(m=>`<div class="award-next">${awardImage(m.key)}<div><strong>${m.name}</strong><p>${m.metal} · ${m.target} ${m.unit}</p></div></div>`).join("")}${button("close-dialog","Продолжить",{variant:"primary"})}</div>`);
 return true;
}
function personalName(){return !getAthlete()&&typeof account?.firstName==="string"?account.firstName.trim():"";}
function greeting(){const hour=new Date().getHours();return hour<5?"Доброй ночи":hour<12?"Доброе утро":hour<18?"Добрый день":"Добрый вечер";}
function overview() {
 const now=today(), plans=plannedDates(diary), workouts=sortedWorkouts(diary);
 const next=plans.find(slot=>slot.date>=now);
 const week=weeklySummary(diary,now),number=new Intl.NumberFormat("ru",{maximumFractionDigits:2});
 const cache=new Map(),stats=row=>{const p=row.settings.period;if(!cache.has(p))cache.set(p,periodStats(diary,now,p));return cache.get(p);};
 const widgets={count:row=>metricMarkup("Тренировки",number.format(stats(row).count),periods[row.settings.period]),sets:row=>metricMarkup("Подходы",number.format(stats(row).sets),periods[row.settings.period]),volume:row=>metricMarkup("Тоннаж",number.format(stats(row).volume)+" кг",periods[row.settings.period]),time:row=>{const s=stats(row);return metricMarkup("Время",s.timed?number.format(s.minutes)+" мин":"—",periods[row.settings.period]+" · "+(s.timed?s.timed+" из "+s.count+" с длительностью":"Нет записанной длительности"));},exercise:row=>exerciseWidget(diary,row,now,getExercise),measurement:row=>'<div data-overview-measurement="'+row.id+'"><section class="panel stack"><p>Загрузка замеров…</p></section></div>',week:()=>weeklyMarkup(week),next:()=>`<section class="panel stack"><h2>Ближайшая тренировка</h2>
   ${next?`<div><h3>${esc(next.plan.name)}</h3><small>${fmt(next.date)}</small></div><div class="actions">${planOpenButton(next.plan.id,next.date)}${startButton(next.plan.id,next.date)}${navButton("plan","Мой план")}</div>`:
    empty("План пока свободен","Выбери дату для следующей тренировки.",button("new","Добавить в план",{value:"plan"}))}</section>`,last:()=>`<section class="panel stack"><h2>Последняя тренировка</h2>
   ${workouts.length?`<div><h3>${esc(workouts[0].name)}</h3><small>${fmt(workouts[0].date)}</small></div><div class="actions">${button("detail","Результат",{value:workouts[0].id})}${navButton("history","Вся история")}</div>`:
    empty("Первый результат","Заверши тренировку, чтобы увидеть её здесь.")}</section>`,calendar:()=>`<section class="panel" id="personal-calendar">${calendar(now,plans,workouts)}</section>`,body:()=>`<section id="body-overview" class="panel stack">Моё тело</section>`,quick:()=>`<div class="overview-quick"><a class="panel overview-shortcut" href="#generator">${icon("wand")}<strong>Генератор</strong><small>Подобрать тренировку</small></a><a class="panel overview-shortcut" href="#templates">${icon("layers")}<strong>Каталог тренировок</strong><small>Мои и готовые тренировки</small></a></div>`,achievements:()=>`<div data-tour-id="overview-insight">${achievementOverview()}</div>`};
 const editable=!!overviewOwner(),editing=editable&&overviewDraft?.owner===overviewOwner();
 return `<div class="stack"><section class="hero training-hero"><div><p>${fmt(now,{weekday:"long",day:"numeric",month:"long"})}</p><h1>${personalName()?esc(greeting()+", "+personalName()+"!"):"Обзор тренировок"}</h1>
   <div class="actions">${newButton("workout","Начать тренировку")}${button("new","Запланировать",{value:"plan",symbol:"calendar"})}</div></div></section>
  ${draftCards("workout")}
  ${overviewMarkup({items:editing?overviewDraft.items:editable?overviewLayout:defaultLayout,editing,editable,widgets})}
  ${getAthlete()?"":winterCard(workouts,now,icon)}
 </div>`;
}
function planCards(){return heading("Мой план",newButton("plan","Запланировать","","plan-create"))+'<div id="planner" class="stack"></div>';}
function templateActions(template,mode){
  const value=template.id;
  return mode==="admin"?button("shared-edit","Изменить",{value})
   :mode==="shared"?button("shared-start","Начать",{value,symbol:"play",variant:"primary"})+
    button("shared-plan","В план",{value,symbol:"calendar"})+button("shared-copy","Создать личную копию",{value})
   :startButton(value)+button("apply","В план",{value,symbol:"calendar"})+button("edit","Изменить",{value,day:"template"});
}
function templateCards(rows,mode) {
 return `<div class="cards">${rows.map(template=>{
  const actions=templateActions(template,mode);
  return `<article class="record"><h3>${esc(template.name)}</h3>
   <div class="list">${template.items.map(item=>`<div><strong>${esc(getExercise(item.id)?.name||"Упражнение недоступно")}</strong><span class="pill" aria-label="Подходы: ${item.sets.length}">${item.sets.length}</span></div>`).join("")}</div>
   <div class="actions">${actions}</div></article>`;
 }).join("")}</div>`;
}
let workoutCatalogTab="all";
function gymFitSources(tab){return [...(tab!=="ready"?diary.templates.map(record=>({record,origin:"personal"})):[]),...(tab!=="mine"?sharedTemplates.map(record=>({record,origin:"shared"})):[])];}
function templates() {
 const tabs=[["all","Все"],["mine","Мои"],["ready","Готовые"]];
 return heading("Каталог тренировок",newButton("template","Создать тренировку","","template-new"))+`<div class="stack"><div class="actions workout-catalog-tabs" aria-label="Источник тренировок">${tabs.map(([id,label])=>`<button type="button" class="button ${workoutCatalogTab===id?"primary":""}" data-action="workout-catalog-tab" data-value="${id}" aria-pressed="${workoutCatalogTab===id}">${label}</button>`).join("")}</div>
 ${workoutCatalogTab!=="ready"?draftCards("template"):""}
 ${!getAthlete()?'<div id="catalog-gym-fit" data-tour-id="template-list"></div>':""}<div data-gym-fit-ordinary class="stack">
 ${workoutCatalogTab!=="ready"?`<section class="stack" ${getAthlete()?'data-tour-id="template-list"':""}><h2>Мои тренировки</h2>${diary.templates.length?templateCards(diary.templates,"personal"):panel(empty("Создай первую тренировку для каталога","Сохрани набор упражнений. Вес и повторы можно оставить пустыми."))}</section>`:""}
 ${workoutCatalogTab!=="mine"?`<section class="stack"><h2>Готовые тренировки</h2>${sharedTemplates.length?templateCards(sharedTemplates,"shared"):panel(empty("Готовых тренировок пока нет","Можно создать собственную тренировку."))}</section>`:""}
 </div><section class="panel stack"><h2>Генератор тренировок 2.0</h2><p class="muted">Пошаговый подбор тренировки или программы.</p><div class="actions">${navButton("generator","Открыть генератор","template-generator")}</div></section></div>`;
}
function sharedTemplatesAdmin() {
 return heading("Готовые тренировки",button("shared-new","Создать готовую тренировку",{symbol:"plus",variant:"primary"}))+
  `<div class="stack">${draftCards("template",true)}${sharedTemplates.length?templateCards(sharedTemplates,"admin"):
   panel(empty("Готовых тренировок пока нет","Создай тренировку из общего каталога упражнений."))}</div>`;
}
function history() {
 const workouts=sortedWorkouts(diary), months=new Map();
 for(const workout of workouts) {
  const month=workout.date.slice(0,7);
  if(!months.has(month))months.set(month,[]);
  months.get(month).push(workout);
 }
 return heading("История",newButton("workout","Записать тренировку","","history-new"))+(currentScope()&&pending(currentScope()).length?panel("<h2>Ожидают синхронизации</h2>"+pending(currentScope()).map(([_,x])=>"<p>"+esc(x.record.name)+" · "+esc(x.record.date)+"</p>").join("")):"")+
  `<div data-tour-id="history-record">`+(workouts.length?`<div class="stack">${[...months].map(([month,rows])=>`<section class="stack"><h2>${fmt(month+"-01",{month:"long",year:"numeric"})}</h2>
  <div class="cards">${rows.map(workout=>{
   const info=workoutStats(workout);
   return `<article class="record"><div class="record-head"><small>${fmt(workout.date,{weekday:"short",day:"numeric",month:"short"})}</small>
    ${workout.effort?badge(effort[workout.effort]):""}</div><h3>${esc(workout.name)}</h3>
    ${statList([["Подходы",info.sets],["Объём",num(info.volume)+" кг"]])}
    <p class="muted">${workout.items.map(item=>esc(getExercise(item.id)?.name)).join(" · ")}</p>
    <div class="actions">${button("detail","Подробнее",{value:workout.id})}</div></article>`;
  }).join("")}</div></section>`).join("")}</div>`:panel(empty("Здесь будет история","Запиши первую тренировку, чтобы видеть подходы и результаты.")))+`</div>`;
}
const catalogFilters={search:"",group:"",scope:"",equipment:"",subgroup:"",muscle:""};
const selectedExercises=new Set();
function catalogPage(common=false) {
 const groups=[...new Set(catalog.filter(x=>!x.removed&&(!common||!x.personal)).map(item=>item.group))];
 return heading(common?"Общий каталог":"Каталог упражнений",button("exercise-form","Добавить упражнение",{value:common?"common":"personal",variant:"primary",symbol:"plus",tour:"catalog-custom"}))+
  panel(`<div class="stack"><div class="filters" data-tour-id="catalog-filters">
   ${input("Поиск по названию","catalog-search",catalogFilters.search,"search",'placeholder="Например, жим" data-tour-id="catalog-search"')}
   ${select("Группа мышц","catalog-group",[["","Все группы"],...groups.map(group=>[group,group])],catalogFilters.group)}
   ${classificationFilter(catalogFilters)}
   ${select("Оборудование","catalog-equipment",[["","Любое"],...["Штанга","Гантели","Гиря","Блок","Тренажёр","Собственный вес","Другое"].map(x=>[x,x])],catalogFilters.equipment)}
   ${common?"":select("Каталог","catalog-scope",[["","Все"],["common","Общий каталог"],["personal","Мои упражнения"]],catalogFilters.scope)}</div>
   <div id="catalog-bulk">${catalogSelection(common)}</div>
   <div id="catalog-list" class="list" data-tour-id="catalog-results">${catalogRows(common)}</div></div>`);
}
function visibleCatalog(common) {
 const {search,group,scope,equipment:gear}=catalogFilters;
 return catalog.filter(item=>!item.removed&&(common?!item.personal:scope==="personal"?item.personal:!item.archived)&&
  (common||scope!=="common"||!item.personal)&&(!group||item.group===group)&&
  (!gear||equipment(item)===gear)&&matchesClassification(item,catalogFilters.subgroup,catalogFilters.muscle)&&matchesExercise(item,search)).sort((a,b)=>a.name.localeCompare(b.name,"ru"));
}
function catalogSelection(common) {
 if(!common&&catalogFilters.scope!=="personal")return "";
 const rows=visibleCatalog(common);
 const count=selectedExercises.size;
 return `<div class="catalog-bulk-bar">
  <label class="catalog-check"><input type="checkbox" name="catalog-select-all" ${rows.length?"":"disabled"}
   ${rows.length&&rows.every(item=>selectedExercises.has(item.id))?"checked":""}>Выбрать все видимые</label>
  <div class="actions"><span id="catalog-selection-count" class="muted" role="status">Выбрано: ${count}</span>
   ${count?button("clear-exercises","Снять выбор",{variant:"quiet"}):""}
   <button type="button" class="button danger" data-action="confirm-exercise-removal" ${count?"":"disabled"}>Удалить выбранные</button></div></div>`;
}
function catalogRows(common) {
 const selectable=common||catalogFilters.scope==="personal";
 return visibleCatalog(common).map(item=>{
  const label=`<span><strong>${esc(item.name)}</strong><small>${esc(item.group)}</small>${muscleLabels(item)?`<small>${esc(muscleLabels(item))}</small>`:""}</span>`;
  const name=selectable?`<label class="catalog-entry"><input type="checkbox" name="catalog-select" value="${esc(item.id)}"
   ${selectedExercises.has(item.id)?"checked":""}>${label}</label>`:`<div>${label}</div>`;
  return `<div>${name}
   <div class="actions">${item.personal?badge("Личное"):""}${item.archived?badge("В архиве"):""}
   ${techniqueButton(getExercise(item.id))}
   ${(common||item.personal)?button("exercise-form","Изменить",{value:common?"common":"personal",day:item.id}):""}</div></div>`;
 }).join("")||'<p class="muted">Упражнения не найдены.</p>';
}
function refreshCatalogSelection(repaintRows=false) {
 const common=page()==="common";
 const selection=root.querySelector("#catalog-bulk");
 if(!selection)return;
 const hadFocus=selection.querySelector('[name="catalog-select-all"]')===document.activeElement;
 if(repaintRows)root.querySelector("#catalog-list").innerHTML=catalogRows(common);
 selection.innerHTML=catalogSelection(common);
 const all=selection.querySelector('[name="catalog-select-all"]');
 if(!all)return;
 const rows=visibleCatalog(common);
 all.indeterminate=!all.checked&&rows.some(item=>selectedExercises.has(item.id));
 if(hadFocus)all.focus();
}
function confirmExerciseRemoval() {
 const common=page()==="common";
 const selected=catalog.filter(item=>!item.removed&&item.personal!==common&&selectedExercises.has(item.id));
 if(!selected.length)return;
 openDialog("Удалить выбранные упражнения?",`<div class="stack"><p>Выбрано: ${selected.length}. Упражнения, которые уже используются в записях, уйдут в архив.</p>
  <ul class="removal-list">${selected.map(item=>`<li>${esc(item.name)}</li>`).join("")}</ul>
  <div class="actions">${button("remove-exercises","Подтвердить удаление",{value:common?"common":"personal",variant:"danger"})}
   ${button("close-dialog","Отмена")}</div><p class="error" role="alert"></p></div>`);
}
async function removeSelectedExercises(control,scope) {
 control.disabled=true;
 try{
  const result=await request("exercises/remove",{scope,ids:[...selectedExercises]});
  selectedExercises.clear();
  await synchronize(true);
  dialog.close();
  notify(`Удалено: ${result.removed}. В архиве: ${result.archived}.`);
 }catch(error){
  dialog.querySelector("[role=alert]").textContent=error.message;
 }finally{control.disabled=false;}
}
function progressOptions(query="") {
 const ids=new Set(diary.workouts.flatMap(workout=>workout.items.map(item=>item.id)));
 return catalog.filter(item=>ids.has(item.id)&&matchesExercise(item,query))
  .sort((a,b)=>a.name.localeCompare(b.name,"ru")).map(item=>[item.id,item.name]);
}
function progressPanel() {
 const options=progressOptions();
 if(!options.length)return heading("Прогресс")+panel('<div data-tour-id="progress-exercise progress-metric progress-chart">'+empty("График пока пуст","Запиши тренировку, чтобы отслеживать результаты по упражнениям.",newButton("workout","Начать тренировку"))+'</div>');
 const filtered=progressOptions(progressSearch);
 if(!filtered.some(([id])=>id===progressExercise))progressExercise=filtered[0]?.[0]??"";
 const shown=filtered.length?filtered:[["","Ничего не найдено"]];
 return heading("Прогресс")+panel('<div class="stack"><div class="filters">'+
  input("Поиск упражнения","progress-search",progressSearch,"search",'placeholder="Название или синоним"')+
  select("Упражнение","progress-exercise",shown,progressExercise,"progress-exercise")+
  '<div data-hint-info="progress-metric">'+select("Показатель","progress-metric",Object.entries(metrics),progressMetric,"progress-metric")+'</div>'+
  '</div><div class="stack" id="progress-results" data-tour-id="progress-chart">'+chart()+'</div></div>');
}
function chart() {
 const points=exerciseProgress(diary,progressExercise,progressMetric);
 if(!points.length)return "<p>"+(progressExercise?"Пока нет данных для этого показателя.":"Упражнения по запросу не найдены.")+"</p>";
 const numbers=points.map(point=>point.value), min=progressMetric==="difficulty"?1:Math.min(...numbers), max=progressMetric==="difficulty"?5:Math.max(...numbers);
 const first=Date.parse(points[0].date), span=Date.parse(points.at(-1).date)-first;
 const coords=points.map((point,i)=>[
  span?60+(Date.parse(point.date)-first)/span*412:points.length===1?260:60+i/(points.length-1)*412,
  min===max?77:134-(point.value-min)/(max-min)*113
 ]);
 const guides=(min===max?[[77,min]]:[[21,max],[77,(max+min)/2],[134,min]]).map(([y,n])=>
  `<path class="chart-grid" d="M60 ${y}H472"/><text x="53" y="${y+4}" text-anchor="end">${num(n)}</text>`).join("");
 return `<div><h2>${num(points.at(-1).value)}</h2><small>Последний результат · ${esc(metrics[progressMetric])}</small></div>
  <div><svg class="chart" viewBox="0 0 500 148" role="img" aria-label="${esc(metrics[progressMetric])} по датам">
   ${guides}<polyline class="chart-line" points="${coords.map(p=>p.join(",")).join(" ")}"/>
   ${coords.map(([x,y],i)=>`<circle class="chart-point" cx="${x}" cy="${y}" r="4"><title>${fmt(points[i].date)} · ${num(points[i].value)}</title></circle>`).join("")}</svg>
   <div class="chart-dates"><span>${fmt(points[0].date)}</span>${span?`<span>${fmt(points.at(-1).date)}</span>`:""}</div></div>
  <table class="results"><thead><tr><th scope="col">Дата</th><th scope="col">Результат</th><th scope="col">Комментарий</th></tr></thead><tbody>${points.slice().reverse().map(point=>
   `<tr><td>${fmt(point.date)}</td><td>${num(point.value)}${progressMetric==="weight"?" кг × "+(point.reps??"—"):""}</td><td class="workout-note">${esc(point.comment)||"—"}</td></tr>`).join("")}</tbody></table>`;
}

function openEditor(kind,source,day,editing=false,shared=false) {
 const actual=kind==="workout";
 const date=editing?source.date:actual?today():day||today();
 const items=source?structuredClone(source.items):[];if(!editing)for(const item of items)for(const set of item.sets)delete set.completed;
 draft={kind,id:editing?source.id:crypto.randomUUID(),editing,shared,name:source?.name||"",date,
  items:actual&&!editing&&source?.warmupMinutes==null?fillMissingSets(diary,items,date):items,warmupMinutes:source?.warmupMinutes,
  effort:editing?source.effort||"":"",comment:editing&&actual?source.comment||"":"",durationMinutes:editing&&actual?source.durationMinutes??null:null,coachNote:source?.coachNote||"",
  schedule:kind==="plan"?scheduleFromRule(editing?source.recurrence:null):null,
  isSeries:editing&&kind==="plan"&&!!source.recurrence,
  planId:actual&&day?source?.id:editing?source.planId:undefined,
  planDate:actual&&day?day:editing?source.planDate:undefined,
  revision:editing?source.revision:undefined,createdAt:editing?source.createdAt:new Date().toISOString()};
 saveDraft();
 if(actual&&!editing&&!getAthlete()&&!account?.admin)analytics.goal("workout_start");
 render(true);
}
const repeatModes = [["once","Не повторять"],["weekly","Каждую неделю"],["custom","Свой интервал"]];
const fullWeekdays = ["Понедельник","Вторник","Среда","Четверг","Пятница","Суббота","Воскресенье"];
const russianPlural = new Intl.PluralRules("ru");
const russianList = new Intl.ListFormat("ru");
function scheduleFromRule(rule) {
 const weekly=rule?.frequency==="weekly"&&rule.interval===1;
 return {
  mode:rule?weekly?"weekly":"custom":"once",
  frequency:rule?.frequency||"weekly",
  interval:rule?.interval??1,until:rule?.until||"",
  weekdays:rule?.weekdays||[]
 };
}
function readSchedule(form) {
 const {repeatMode,frequency,interval,until}=form.elements;
 return {mode:repeatMode.value,frequency:frequency.value,interval:interval.value,until:until.value,
  weekdays:[...form.querySelectorAll('[name="weekday"]:checked')].map(field=>Number(field.value))};
}
function scheduleRule(schedule) {
 if(schedule.mode==="once")return null;
 const frequency=schedule.mode==="weekly"?"weekly":schedule.frequency;
 return {frequency,interval:schedule.mode==="weekly"?1:Number(schedule.interval),until:schedule.until,
  weekdays:frequency==="weekly"?schedule.weekdays:[]};
}
function schedulePreview(start,schedule) {
 if(!start)return '<p class="muted">Укажи дату первой тренировки, чтобы увидеть расписание.</p>';
 const rule=scheduleRule(schedule);
 if(rule&&!rule.until)return '<p class="muted">Укажи дату окончания серии.</p>';
 if(rule&&(!Number.isInteger(rule.interval)||rule.interval<1||rule.interval>52))return '<p class="muted">Укажи интервал от 1 до 52.</p>';
 if(rule&&rule.until<start)return '<p class="muted">Дата окончания должна быть не раньше даты первой тренировки.</p>';
 if(rule&&rule.until>plus(start,recurrenceMaxDays))return '<p class="muted">Серия может длиться до года.</p>';
 const dates=occurrenceDates(start,rule);
 if(!dates.length)return '<p class="muted">В этом периоде нет выбранных дней недели.</p>';
 let period="Один раз";
 if(rule?.frequency==="daily")period=rule.interval===1?"Каждый день":"Раз в "+rule.interval+" дн.";
 if(rule?.frequency==="weekly"){
  const days=(rule.weekdays.length?rule.weekdays:[recurrenceWeekday(start)]).slice().sort((a,b)=>a-b);
  period=russianList.format(days.map(day=>weekdays[day]))+(rule.interval===1?" каждую неделю":" · раз в "+rule.interval+" нед.");
 }
 const unit={one:"тренировка",few:"тренировки",many:"тренировок",other:"тренировки"}[russianPlural.select(dates.length)];
 return `<strong>${period} · ${dates.length} ${unit}</strong>
  <ul class="repeat-preview-dates">${dates.slice(0,4).map(day=>`<li><time datetime="${day}">${fmt(day,{weekday:"short",day:"numeric",month:"short"})}</time></li>`).join("")}</ul>
  ${dates.length>4?`<small>Ещё ${dates.length-4}</small>`:""}`;
}
let planCalendarMonth="";
function planCalendarMarkup(month,selected){
 const first=month+"-01",day0=recurrenceWeekday(first),last=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).getUTCDate();
 const days=Array.from({length:day0+last},(_,i)=>{
  if(i<day0)return '<span aria-hidden="true"></span>';
  const date=plus(first,i-day0);
  return `<button type="button" class="plan-calendar-day" data-action="plan-pick-date" data-value="${date}" aria-label="${esc(fmt(date,{weekday:"long",day:"numeric",month:"long",year:"numeric"}))}" aria-pressed="${date===selected}" ${date===today()?'aria-current="date"':""}>${i-day0+1}</button>`;
 }).join("");
 return `<div class="plan-calendar-head">${button("plan-calendar-month","‹",{value:"-1",aria:"Предыдущий месяц"})}<strong aria-live="polite">${fmt(first,{month:"long",year:"numeric"})}</strong>${button("plan-calendar-month","›",{value:"1",aria:"Следующий месяц"})}</div><div class="plan-calendar-grid">${weekdays.map(d=>`<small>${d}</small>`).join("")}${days}</div>`;
}
function planDateRow(){
 return `<button type="button" class="schedule-row" data-action="plan-open-date" aria-haspopup="dialog">${icon("calendar")}<span id="plan-date-label">${draft.schedule.mode==="once"?"Дата тренировки":"Первая тренировка"}</span><strong id="plan-date-value">${fmt(draft.date,{day:"numeric",month:"short",year:"numeric"})}</strong>${icon("chevronRight")}</button><input type="hidden" name="date" value="${esc(draft.date)}"><dialog id="plan-date-sheet" class="schedule-sheet" aria-labelledby="plan-date-title"><div class="schedule-sheet-body stack"><div class="schedule-grip" aria-hidden="true"></div><div class="section-head"><h2 id="plan-date-title">Дата тренировки</h2>${button("plan-close-sheet","Готово",{variant:"quiet",value:"date"})}</div><div class="plan-date-quick actions">${button("plan-pick-date","Сегодня",{value:today()})}${button("plan-pick-date","Завтра",{value:plus(today(),1)})}</div><div id="plan-calendar"></div></div></dialog>`;
}
function repeatSummary(schedule){
 if(schedule.mode==="once")return "Не повторять";
 if(schedule.mode==="weekly")return schedule.weekdays.length?schedule.weekdays.slice().sort((a,b)=>a-b).map(i=>weekdays[i]).join(", "):"Каждую неделю";
 const n=Number(schedule.interval);
 return Number.isInteger(n)&&n>0?"Интервал: "+n+" "+(schedule.frequency==="daily"?"дн.":"нед."):"Свой интервал";
}
function recurrenceForm() {
 const schedule=draft.schedule;
 const rule=scheduleRule(schedule);
 const custom=schedule.mode==="custom";
 const next=rule?.frequency==="weekly";
 return `<button type="button" class="schedule-row" data-action="plan-open-repeat" aria-haspopup="dialog">${icon("clock")}<span>Повторение</span><strong id="repeat-summary">${repeatSummary(schedule)}</strong>${icon("chevronRight")}</button><dialog id="plan-repeat-sheet" class="schedule-sheet" aria-labelledby="plan-repeat-title"><div class="schedule-sheet-body stack"><div class="schedule-grip" aria-hidden="true"></div><div class="section-head"><h2 id="plan-repeat-title">Повторение</h2>${button("plan-close-sheet","Готово",{variant:"quiet",value:"repeat"})}</div><fieldset class="repeat-form stack">
  <div class="choices repeat-modes">${repeatModes.map(([id,label])=>`<label><input type="radio" name="repeatMode" value="${id}" ${schedule.mode===id?"checked":""}>${label}</label>`).join("")}</div>
  <fieldset class="stack repeat-parameters" id="repeat-options" ${rule?"":"hidden disabled"}>
   <fieldset class="stack repeat-parameters" id="repeat-custom" ${custom?"":"hidden disabled"}>
    ${select("Единица интервала","frequency",[["daily","Дни"],["weekly","Недели"]],schedule.frequency)}
    ${input("Повторять каждые","interval",schedule.interval,"number",'min="1" max="52" required')}
   </fieldset>
   <fieldset id="repeat-days" ${next?"":"hidden disabled"}><legend>Дни недели</legend>
    <div class="choices">${weekdays.map((label,day)=>`<label><input type="checkbox" name="weekday" value="${day}" aria-label="${fullWeekdays[day]}" ${schedule.weekdays.includes(day)?"checked":""}>${label}</label>`).join("")}</div>
    <small>Если дни не выбраны, используется день недели первой тренировки.</small>
   </fieldset>
   ${input("Повторять до","until",schedule.until,"date",`required min="${draft.date}" max="${plus(draft.date,recurrenceMaxDays)}"`)}
  </fieldset>
  <div class="repeat-preview" ${rule?"":"hidden"}><small>Предпросмотр серии</small><div id="repeat-preview" aria-live="polite">${rule?schedulePreview(draft.date,schedule):""}</div></div></fieldset></div></dialog>`;
}
function refreshSchedule(form,modeChanged) {
 const schedule=readSchedule(form);
 const start=form.elements.date.value;
 const rule=scheduleRule(schedule);
 const options=form.querySelector("#repeat-options");
 const custom=form.querySelector("#repeat-custom");
 const days=form.querySelector("#repeat-days");
 const until=form.elements.until;
 options.hidden=options.disabled=!rule;
 custom.hidden=custom.disabled=schedule.mode!=="custom";
 days.hidden=days.disabled=rule?.frequency!=="weekly";
 until.min=start;
 until.max=start?plus(start,recurrenceMaxDays):"";
 if(modeChanged&&rule&&start&&!until.value)until.value=plus(start,28);
 const current=readSchedule(form); form.querySelector("#repeat-summary").textContent=repeatSummary(current); form.querySelector("#plan-date-label").textContent=rule?"Первая тренировка":"Дата тренировки"; form.querySelector("#plan-date-value").textContent=fmt(start,{day:"numeric",month:"short",year:"numeric"}); const preview=form.querySelector("#repeat-preview");preview.parentElement.hidden=!rule;preview.innerHTML=rule?schedulePreview(start,current):"";
}
const exerciseExpanded=new WeakMap();
const commentExpanded=new WeakMap();
const supersetExpanded=new WeakMap();
const trackingOf=item=>Object.hasOwn(trackingFields,item.tracking)?item.tracking:"strength";

let replacementIndex=-1;
const replacementFilters={level:"recommended",search:"",group:"",equipment:"",scope:"",type:"",muscle:""};
function replacementRows(){
 const original=getExercise(draft.items[replacementIndex].id);
 return candidates(original,pickerCandidates(),replacementFilters).map(r=>'<section class="panel stack"><strong>'+esc(r.exercise.name)+'</strong><span class="smart-level '+r.level+'">'+smartLevels[r.level]+'</span><small>'+esc(r.reasons.join(" · "))+'</small>'+'<div class="actions">'+button("smart-preview",techniqueLabel(r.exercise),{value:r.exercise.id,variant:"quiet"})+button("smart-select","Заменить",{value:r.exercise.id})+'</div>'+'</section>').join("")||'<p>Подходящих упражнений нет.</p>';
}
function openReplacement(index){
 rememberForm(); replacementIndex=index;
 const opts=values=>[["","Все"],...values.map(x=>[x,x])];
 openDialog("Замена упражнения",'<div class="stack">'+input("Поиск","smart-search",replacementFilters.search,"search")+select("Соответствие","smart-level",[["recommended","Рекомендуемые"],["all","Все"],...Object.entries(smartLevels)],replacementFilters.level)+select("Группа","smart-group",opts([...new Set(catalog.map(x=>x.group))]),replacementFilters.group)+select("Мышца","smart-muscle",[["","Все"],...Object.entries(smartMuscles).map(([k,v])=>[k,v.name]).sort((a,b)=>a[1].localeCompare(b[1],"ru"))],replacementFilters.muscle)+select("Оборудование","smart-equipment",opts([...new Set(catalog.map(equipment))]),replacementFilters.equipment)+select("Каталог","smart-scope",[["","Все"],["common","Общий"],["personal","Личный"]],replacementFilters.scope)+select("Тип учёта","smart-type",[["","Все"],...Object.entries(trackingTypes)],replacementFilters.type)+'<div id="smart-results" class="stack">'+replacementRows()+'</div></div>');
}
const staticTimers=new WeakMap();
setInterval(()=>{if(!draft)return;for(const el of root.querySelectorAll("[data-static-time]")){const [i,j]=el.dataset.staticTime.split("-").map(Number);const set=draft.items[i]?.sets[j];const start=set&&staticTimers.get(set);el.textContent=start?formatDuration(Math.floor((Date.now()-start)/1000)):"";}},250);
function exerciseCard(item,index) {
 const exercise=getExercise(item.id);
 const prior=draft.kind==="workout"?lastExercise(diary,item.id,draft.date,draft.id):null;
 const previous=prior?.sets??[];
 const mandatory=draft.kind==="workout"?"required":""; const keys=trackingFields[trackingOf(item)];
 const name=exercise?.name||"Упражнение недоступно";
 const expanded=exerciseExpanded.get(item)??false;
 const feedback=draft.kind==="workout" ? '<div class="exercise-feedback stack">'+
  select("Оценить упражнение","difficulty-"+index,[["","Без оценки"],...difficultyLabels.map((label,i)=>[String(i+1),(i+1)+" · "+label])],String(item.difficulty??""))+
  '<details class="exercise-comment" data-exercise-comment="'+index+'" '+(commentExpanded.get(item)?'open':'')+'><summary>'+icon("message")+'<span data-comment-title>'+(item.comment?.trim()?'Комментарий добавлен':'Добавить комментарий')+'</span><span class="comment-preview" data-comment-preview>'+esc(item.comment)+'</span></summary><label class="sr" for="exercise-comment-'+index+'">Комментарий к упражнению</label><textarea id="exercise-comment-'+index+'" name="comment-'+index+'" maxlength="500" rows="2" placeholder="Заметка к упражнению…">'+esc(item.comment)+'</textarea></details></div>' : "";
 return `<section class="panel stack exercise-card" data-exercise-card data-index="${index}"><div class="exercise-card-head"><button type="button" class="drag-handle" data-drag-handle aria-label="Перетащить ${esc(name)}" title="Перетащить">⠿</button><button type="button" class="exercise-toggle" data-action="toggle-exercise" data-value="${index}" aria-expanded="${expanded}" aria-controls="exercise-content-${index}"><span class="exercise-title">${index+1}. ${esc(name)}</span><small>${item.sets.length} подх. ${draft.kind==="workout"?difficultyBadge(item.difficulty):""}</small><span class="exercise-chevron" aria-hidden="true">${expanded?"⌃":"⌄"}</span></button></div>
   <div class="record-head">
   <div class="actions">${index>0?button("move-up","",{value:index,variant:"quiet exercise-move",symbol:"up",aria:"Выше: "+name}):""}
   ${index<draft.items.length-1?button("move-down","",{value:index,variant:"quiet exercise-move",symbol:"down",aria:"Ниже: "+name}):""}
   </div><div class="actions exercise-tools compact-exercise-tools">${exercise?button("exercise-info","",{value:exercise.id,variant:"quiet technique-tool",symbol:"bookOpen",aria:"Техника: "+name}):""}${exercise?button("smart-replace","",{value:index,variant:"quiet",symbol:"repeat",aria:"Заменить: "+name}):""}${button("drop-exercise","",{value:index,variant:"quiet exercise-remove",symbol:"trash",aria:"Убрать: "+name})}</div></div><div class="stack exercise-content" id="exercise-content-${index}" ${expanded?"":"hidden"}>
  ${exercise?"":"<small>Убери его перед сохранением.</small>"}
  ${item.cardioMinutes?`<p>Кардио · ${item.cardioMinutes} мин. Записывай фактические показатели выбранного типа учёта.</p>`:""}
  ${item.restSeconds!=null?input("Отдых, с","generator-rest-"+index,item.restSeconds,"number",'min="0" max="360" step="1" required'):""}
  ${prior&&(previous.length||difficultyBadge(prior.difficulty))?`<aside class="previous workout-previous"><div class="previous-head"><strong>${icon("clock")}В прошлый раз</strong>${difficultyBadge(prior.difficulty)}</div>${previous.length?`<div class="previous-sets">${previous.map(setText).join(" · ")}</div>`:""}</aside>`:""}
  <details class="superset-details" data-superset-details="${index}" ${supersetExpanded.get(item)?"open":""}><summary><span>Суперсет</span><small data-super-summary>${item.superset?"Группа "+item.superset+" · "+(item.supersetRest??90)+" с":"Обычное упражнение"}</small></summary><div class="special-set-controls" data-hint-info="superset"><label>Суперсет <select name="super-${index}"><option value="">Обычное упражнение</option>${Array.from({length:25},(_,i)=>`<option value="${i+1}" ${item.superset===i+1?"selected":""}>Группа ${i+1}</option>`).join("")}</select></label><label>Отдых после круга, с<input name="super-rest-${index}" type="number" min="1" max="3600" step="1" value="${item.supersetRest??90}"></label><small>Одинаковая группа, число обычных подходов и отдых у всех её упражнений.</small></div></details>
  ${!draft.editing||draft.kind!=="workout"?'<div class="set-table-toolbar"><strong>Подходы</strong>'+select("Тип учёта","smart-tracking-"+index,Object.entries(trackingTypes),trackingOf(item))+'</div>':""}
  <table data-tracking="${trackingOf(item)}" class="sets compact-sets${draft.kind==="workout"&&!draft.editing?" active-sets":""}">${setTableHead(keys,{hms:true})}
  <tbody>${item.sets.map((set,setIndex)=>{
   const key=index+"-"+setIndex;
   return `<tr class="${set.drop?"drop-stage":""}"><th scope="row">${set.drop?"↳ Снижение":setIndex+1}</th>
    ${keys.map(k=>'<td>'+setMetricInput(k,key,set[k],name,setIndex+1,{required:!(trackingOf(item)==="carry"&&k!=="kg")&&!!mandatory,hms:true})+(k==="seconds"&&draft.kind==="workout"?button("static-clock",staticTimers.has(set)?"Остановить":"Старт",{value:key,variant:"quiet"})+'<small data-static-time="'+key+'"></small>':"")+'</td>').join("")}
    <td class="set-actions"><div class="set-actions-inner">${draft.kind==="workout"&&!draft.editing?setCompletionMark(key,set.completed,name,setIndex+1):""}${item.sets.length>1?`<button type="button" class="button quiet remove-set" data-action="drop-set" data-value="${key}" aria-label="Убрать подход ${setIndex+1}">×</button>`:""}</div></td></tr>`;
  }).join("")}</tbody></table>
  <div class="actions exercise-add-actions" data-hint-info="${trackingOf(item)==="strength"?"drop-set":""}">${button("add-set","Добавить подход",{value:index,symbol:"plus"})+(trackingOf(item)==="strength"?button("add-drop","Добавить ступень дроп-сета",{value:index}):"")}${draft.kind==="workout"&&!draft.editing&&restSettings.enabled&&restSettings.auto?button("rest-after-set","Начать отдых",{value:index,variant:"quiet",symbol:"check"}):""}</div>${feedback}</div></section>`;
}
function editorPage() {
 const kind=draft.kind;
 const titles={workout:draft.editing?"Изменить тренировку":"Запись тренировки",plan:draft.editing?"Изменить план":"План тренировки",template:draft.editing?"Изменить тренировку в каталоге":"Новая тренировка для каталога"};
 const plannedEditor=kind==="plan"&&draft.editing;
 const title=draft.shared?(draft.editing?"Изменить готовую тренировку":"Новая готовая тренировка"):titles[kind];
 return heading(title)+(plannedEditor?'<p class="muted">Запланирована · тренировка ещё не начата.</p>':"")+(kind==="workout"&&!draft.editing&&restSettings.enabled?'<section id="rest-panel" class="rest-panel" aria-label="Таймер отдыха"></section>':"")+ `<form id="editor" autocomplete="off">
  <div class="form-layout">
   <section class="panel stack"><h2>Параметры</h2>
    ${kind==="workout"?`<div class="workout-name-picker"><label for="workout-name">Название тренировки</label><div class="workout-name-row"><input id="workout-name" name="name" type="text" maxlength="120" placeholder="Введите или выберите название" value="${esc(draft.name)}" autocomplete="off"><button class="button workout-name-toggle" type="button" aria-label="Показать ранее использованные названия" aria-expanded="false" aria-controls="workout-name-options">▾</button></div><div id="workout-name-options" class="workout-name-options" hidden></div><small class="sr workout-name-status" role="status"></small><small>Можно ввести новое название или выбрать из истории.</small></div>`:input("Название","name",draft.name,"text",'maxlength="120" placeholder="Например, Верх тела"')}
    ${kind==="plan"?planDateRow():kind==="workout"?input("Дата тренировки","date",draft.date,"date","required"):""}
    ${draft.warmupMinutes!=null?input("Разминка, мин","warmupMinutes",draft.warmupMinutes,"number",'min="0" max="20" step="1" required'):""}
    ${kind==="plan"?recurrenceForm():""}
    ${kind==="plan"&&!draft.editing&&getAthlete()? `<details><summary>Назначить также другим подопечным</summary>${coachInfo.athletes.filter(a=>a.id!==getAthlete()).map(a=>`<label class="body-check"><input type="checkbox" name="batchAthlete" value="${esc(a.id)}" ${draft.batchAthletes?.includes(a.id)?"checked":""}>${esc(a.login)}</label>`).join("")}</details>`:""}
    ${getAthlete()&&kind!=="template"?`<label>Комментарий тренера<textarea name="coachNote" maxlength="1000">${esc(draft.coachNote)}</textarea></label>`:draft.coachNote?`<p class="coach-warning">Комментарий тренера: ${esc(draft.coachNote)}</p>`:""}
    ${kind!=="workout"?'<small>Вес и повторы можно заполнить во время тренировки.</small>':""}
    ${draft.shared?'<small>Тренировку увидят все пользователи. Упражнения выбираются из общего каталога.</small>':""}
    ${isAutosaved(draft)?'<small>Черновик сохраняется в этом браузере.</small>':""}
   </section>
   <div class="stack">
    ${kind==="plan"?'<div id="plan-load"></div>':""}
    ${draft.items.length?`<h2>Упражнения</h2><div class="actions">${button("expand-exercises","Развернуть все",{variant:"quiet"})}${button("collapse-exercises","Свернуть все",{variant:"quiet"})}</div><small>Перетащи за ⠿ или используй стрелки.</small><div class="stack" id="exercise-list">${draft.items.map(exerciseCard).join("")}</div>`:""}
    <section class="panel stack"><h2>Добавить упражнения</h2><div class="workout-add-sources">${button("picker","Из каталога упражнений",{symbol:"plus",variant:"primary"})}${draft.shared?"":button("workout-catalog-picker","Из каталога тренировок",{symbol:"layers"})}</div></section>
    ${kind==="workout"?`<fieldset class="panel workout-effort"><legend>Как прошла тренировка?</legend><p class="muted effort-help">Оцени уровень нагрузки</p><div class="choices effort-choices">
     ${Object.entries(effort).map(([id,label],i)=>`<label class="effort-choice effort-${id}"><input class="sr" name="effort" type="radio" value="${id}" ${draft.effort===id?"checked":""}><span class="effort-bars" aria-hidden="true">${[0,1,2].map(j=>`<i class="${j<=i?"filled":""}"></i>`).join("")}</span><strong>${label}</strong><span class="effort-mark" aria-hidden="true"></span></label>`).join("")}</div><div class="stack workout-feedback">${input("Длительность, мин","durationMinutes",draft.durationMinutes,"number",'min="1" max="1440" step="1" inputmode="numeric"')}<label>Комментарий к тренировке<textarea name="workout-comment" maxlength="1000" rows="3">${esc(draft.comment)}</textarea></label></div></fieldset>`:""}
   </div>
  </div>
  <div class="actions save-bar"><button class="button primary" type="submit">${icon("check")}${kind==="workout"&&!draft.editing?"Завершить тренировку":kind==="plan"?(plannedEditor?"Сохранить изменения":"Сохранить в план"):"Сохранить"}</button>
    ${plannedEditor?'<button type="submit" class="button primary" value="save-start">'+icon("play")+'Начать тренировку</button>':""}${button("cancel",isAutosaved(draft)||plannedEditor?"К списку":"Отмена")}${draft.editing&&!draft.shared?button("delete",draft.isSeries?"Удалить серию":"Удалить",{variant:"danger"}):""}</div>
  <p class="error" id="form-error" role="alert"></p>
 </form>`;
}
function rememberForm(form=root.querySelector("#editor")) {
 if(!form||!draft)return;
 const fields=new FormData(form);
 draft.name=fields.get("name");
 draft.batchAthletes=fields.getAll("batchAthlete");
 if(fields.has("warmupMinutes"))draft.warmupMinutes=Number(fields.get("warmupMinutes"));
 if(fields.has("coachNote"))draft.coachNote=fields.get("coachNote");
 draft.date=fields.get("date")||draft.date;
 draft.effort=fields.get("effort")||"";
 if(draft.kind==="workout"){
  draft.comment=String(fields.get("workout-comment")??"");
  draft.durationMinutes=numberOrNull(fields.get("durationMinutes"));
 }
 draft.items.forEach((item,i)=>{
 if(fields.has("generator-rest-"+i))item.restSeconds=Number(fields.get("generator-rest-"+i));
 if(draft.kind==="workout"){
  item.difficulty=numberOrNull(fields.get("difficulty-"+i));
  item.comment=String(fields.get("comment-"+i)??"");
 }
 const group=Number(fields.get("super-"+i));
 if(group){item.superset=group;item.supersetRest=Number(fields.get("super-rest-"+i));}else{delete item.superset;delete item.supersetRest;}
 item.sets.forEach((set,j)=>{
  for(const k of trackingFields[trackingOf(item)])set[k]=k==="seconds"?parseDuration(fields.get(k+"-"+i+"-"+j)):numberOrNull(fields.get(k+"-"+i+"-"+j));
  if(draft.kind==="workout"&&!draft.editing)set.completed=fields.has("done-"+i+"-"+j);
 });});
 if(draft.kind==="plan")draft.schedule=readSchedule(form);
}

async function finishEditor(form,startAfterSave=false,destination=null) {
 rememberForm(form);
 saveDraft();
 if(draft.items.some(i=>i.sets.some(s=>staticTimers.has(s))))throw new Error("Останови секундомер перед сохранением.");
 const entry=draft;
 const login=account.login;
 const {kind,id,name,date,items,planId,planDate,createdAt}=entry;
 const recurrence=kind==="plan"?scheduleRule(draft.schedule):null;
 const startDay=entry.openDay||date;
 if(kind!=="plan"&&!items.length)throw new Error("Добавь хотя бы одно упражнение из каталога.");
 if(items.some(item=>!getExercise(item.id)))throw new Error("Убери недоступные упражнения перед сохранением.");
 if(recurrence){
  if(date>recurrence.until||!occurrenceDates(date,recurrence).length)throw new Error("Проверь дни недели и дату окончания. Серия может длиться до года.");
 }
 if(kind==="workout"&&items.some(i=>trackingOf(i)==="carry"&&i.sets.some(s=>s.seconds==null&&s.meters==null)))throw new Error("Для переноски укажи время или дистанцию.");
 const groups=new Map();
 for(const item of items){for(let j=0;j<item.sets.length;j++){const set=item.sets[j];if(set.drop&&(j===0||(set.kg!=null&&item.sets[j-1].kg!=null&&set.kg>=item.sets[j-1].kg)))throw new Error("Ступень дроп-сета должна иметь меньший вес предыдущего подхода.");}if(item.superset){const g=groups.get(item.superset)||[];g.push(item);groups.set(item.superset,g);}}
 for(const g of groups.values())if(g.length<2||g.some(i=>i.supersetRest!==g[0].supersetRest||i.sets.filter(s=>!s.drop).length!==g[0].sets.filter(s=>!s.drop).length))throw new Error("Для суперсета нужны минимум два упражнения с одинаковым числом кругов и временем отдыха.");
 const record={id,name:name.trim()||"Тренировка в зале",items};
 if(entry.warmupMinutes!=null)record.warmupMinutes=entry.warmupMinutes;
 if(entry.coachNote)record.coachNote=entry.coachNote;
 if(kind!=="template")record.date=date;
 if(kind==="plan")record.recurrence=recurrence;
 if(kind==="workout")Object.assign(record,{effort:entry.effort,comment:entry.comment,durationMinutes:entry.durationMinutes,planId,planDate,createdAt});
 const before=kind==="workout"?achievementState():null;
 const beforeRevision=achievementConfig.revision;
 const reactionDay=today(),weekBefore=kind==="workout"&&weeklyPlanComplete(diary,reactionDay);
 if(kind==="plan"&&!entry.editing&&getAthlete()&&entry.batchAthletes?.length)await request("coach/batch",{athletes:[getAthlete(),...entry.batchAthletes],record});
 else {
 const payload={kind,record,revision:entry.revision};
 try{await request(entry.shared?"templates/shared":"record",payload);}
 catch(error){if(error.status||navigator.onLine||getAthlete()||kind!=="workout"||entry.editing||entry.shared)throw error;if(!offlineOwner)throw new Error("Сначала войди в аккаунт онлайн.");enqueue(currentScope(),{...payload,offlineOwner});notify("Тренировка ожидает синхронизации");draft=undefined;forgetDraft(id);go(destination??"history");render();if(!destination)mountMotivatorFinish(document.body,offlineOwner??login,{offline:true});return;}
 }
 if(!entry.editing&&!entry.shared&&!getAthlete()&&!account?.admin&&account?.login===login){if(kind==="workout")analytics.goal("workout_complete");else if(kind==="template")analytics.goal("template_create");}
 if(isAutosaved(entry)&&account?.login===login)forgetDraft(id);
 const sameEditor=draft===entry;
 if(sameEditor)draft=undefined;
 if(sameEditor&&!startAfterSave)go(destination??(entry.shared?"shared-templates":pageFor(kind)));
 await synchronize(false);
 if(sameEditor&&startAfterSave&&kind==="plan"){
  const saved=diary.plans.find(p=>p.id===id);
  const dates=saved?occurrenceDates(saved.date,saved.recurrence):[];
  const slot=dates.includes(startDay)?startDay:!saved?.recurrence?dates[0]:undefined;
  if(saved&&slot&&!diary.workouts.some(w=>w.planId===id&&w.planDate===slot)){openEditor("workout",saved,slot);return;}
  go("plan");notify("План сохранён. Выбери незавершённую дату в календаре.");return;
 }
 if(!draft)render(sameEditor);
 let finishHost=null;
 if(sameEditor&&!destination&&kind==="workout"&&!entry.editing){
  const finished=diary.workouts.find(workout=>workout.id===id);
  if(finished){details(finished);finishHost=dialog.querySelector(".dialog-body");}
 }
 const own=!getAthlete()&&account?.login===login;
 const after=own&&before&&beforeRevision===achievementConfig.revision&&diary?achievementState():null;
 if(after&&showNewAchievements(before,after))finishHost=dialog.querySelector(".dialog-body");
 // One reaction after the final dialog is mounted. No achievement celebration for edits or offline guesses.
 if(own&&sameEditor&&kind==="workout"&&!entry.editing&&diary?.workouts.some(w=>w.id===id)){
  const event=completionEvent(before,after,{weekBefore,weekAfter:reactionDay===today()&&weeklyPlanComplete(diary,reactionDay)});
  if(finishHost&&isWinterSeason(today())&&winterEnabled(onboardingClient()?.get())){
   const settings=loadMotivatorSettings(offlineOwner??login);
   if(settings.enabled){finishHost.insertAdjacentHTML("beforeend",winterFinishGreeting(icon));void mountWinterPortrait(finishHost.querySelector("[data-winter-portrait]"),settings);}
  }
  if(finishHost||event==="week")mountMotivatorFinish(finishHost??document.body,offlineOwner??login,{event});
 }
 notify(entry.shared?"Готовая тренировка сохранена":kind==="workout"&&own&&sameEditor&&!entry.editing&&personalName()?personalName()+", отличная работа! Тренировка сохранена.":kind==="workout"?(own&&sameEditor&&!entry.editing&&isWinterSeason(today())&&winterEnabled(onboardingClient()?.get())?"Тренировка сохранена. Держишь ритм даже зимой!":"Тренировка сохранена"):kind==="plan"?"План сохранён":"Тренировка сохранена в каталог");
}
function details(workout) {
 const stats=workoutStats(workout);
 openDialog(esc(workout.name),`<div class="stack"><div class="record-head">
  <small>${fmt(workout.date,{weekday:"long",day:"numeric",month:"long",year:"numeric"})}</small>${workout.effort?badge(effort[workout.effort]):""}</div>
  ${workout.coachNote?`<p class="coach-warning">Комментарий тренера: ${esc(workout.coachNote)}</p>`:""}
  ${statList([["Упражнения",workout.items.length],["Рабочие подходы",workout.items.reduce((sum,item)=>sum+item.sets.filter(set=>!set.drop).length,0)],["Повторения",stats.reps],["Макс. вес",num(stats.weight)+" кг"],["Объём",num(stats.volume)+" кг"],...(workout.durationMinutes?[["Длительность",num(workout.durationMinutes)+" мин"]]:[])])}
  <div class="actions">${button("expand-history","Развернуть все",{variant:"quiet"})}${button("collapse-history","Свернуть все",{variant:"quiet"})}</div>
  ${workout.items.map((item,i)=>`<details class="panel history-exercise"><summary>${i+1}. ${esc(getExercise(item.id)?.name)} · ${item.sets.length} подх. ${item.superset?badge("Суперсет "+item.superset):""} ${difficultyBadge(item.difficulty)}</summary>${noteBlock("Комментарий к упражнению",item.comment)}<table class="results">
   <thead><tr><th scope="col">Подход</th><th scope="col">Результат</th></tr></thead>
   <tbody>${item.sets.map((set,index)=>`<tr><td>${set.drop?"↳ Дроп":index+1}</td><td>${esc(formatSet(set))}</td></tr>`).join("")}</tbody></table></details>`).join("")}
  <section data-history-loadmap></section>
  ${noteBlock("Комментарий к тренировке",workout.comment)}
  <div class="actions">${button("edit","Изменить",{value:workout.id,day:"workout"})}${!getAthlete()?button("history-to-catalog","Сохранить в каталог",{value:workout.id,symbol:"layers"}):""}</div></div>`);
 mountLoadMap(dialog.querySelector("[data-history-loadmap]"),{workout,day:workout.date,getExercise});
}
let replacementPreview=null;
function returnToReplacement(){
 const saved=replacementPreview;if(!saved)return false;replacementPreview=null;
 const body=dialog.querySelector(".dialog-body");resetVideoPlayers(body);body.replaceChildren(...saved.nodes);dialog.scrollTop=saved.scroll;body.scrollTop=saved.bodyScroll;saved.focus?.focus({preventScroll:true});return true;
}
function openDialog(title,content) {
 dialog.querySelector(".dialog-body").innerHTML=`<div class="section-head dialog-head"><h2 id="dialog-title">${title}</h2>${button("close-dialog","Закрыть")}</div>${content}`;
 if(!dialog.open)dialog.showModal();
 const gymLink=dialog.querySelector("[data-gym-exercise]");if(gymLink)mountGymExercise(gymLink,gymLink.dataset.gymExercise);
}
const pickerFilters={search:"",group:"",scope:"",sort:"name",equipment:""};
function pickerCandidates(){
 const ids=new Set(draft.items.map(item=>item.id));
 return catalog.filter(item=>!item.archived&&!item.removed&&(!draft.shared||!item.personal)&&!ids.has(item.id));
}
function pickerMatches(filters=pickerFilters){
 const norm=value=>String(value??"").trim().toLocaleLowerCase("ru").replaceAll("ё","е");
 const recent=new Map();
 if(filters.sort==="recent")for(const workout of sortedWorkouts(diary))for(const item of workout.items)if(!recent.has(item.id))recent.set(item.id,recent.size);
 return filterPicker(pickerCandidates(),filters,recent);
}
function pickerRows(filters=pickerFilters) {
 const matches=pickerMatches(filters);
 return matches.map(item=>pickerRow(item,{details:'<details><summary>'+techniqueLabel(item)+'</summary>'+exerciseTechnique(item)+'</details>',action:button("add-exercise","Добавить",{value:item.id,variant:"quiet",aria:"Добавить: "+item.name})})).join("")||'<p class="muted">Упражнения не найдены. Попробуй изменить фильтры.</p>';
}
function refreshPicker(){
 dialog.querySelector("#picker-rows").innerHTML=pickerRows();
 dialog.querySelector("#picker-count").textContent="Найдено: "+pickerMatches().length;
}
function canCreatePickerExercise() {
 return !!draft&&!draft.shared&&!getAthlete();
}
function openPicker(search="",restore=false) {
 rememberForm();
 saveDraft();
 if(!restore)Object.assign(pickerFilters,{search,group:"",scope:"",sort:"name",equipment:""});
 const groups=[...new Set(pickerCandidates().map(item=>item.group))].sort((a,b)=>a.localeCompare(b,"ru"));
 if(!groups.includes(pickerFilters.group))pickerFilters.group="";
 if(draft.shared)pickerFilters.scope="";
 openDialog("Выбор упражнения",`<div class="stack">${pickerSearch("picker-search",pickerFilters.search)}
  <div class="picker-filters">${select("Группа мышц","picker-group",[["","Все группы"],...groups.map(g=>[g,g])],pickerFilters.group)}
  ${draft.shared?"":select("Каталог","picker-scope",[["","Все упражнения"],["common","Общий каталог"],["personal",getAthlete()?"Личные упражнения подопечного":"Мои упражнения"]],pickerFilters.scope)}
  ${select("Оборудование","picker-equipment",[["","Любое"],...["Штанга","Гантели","Гиря","Блок","Тренажёр","Собственный вес","Другое"].map(x=>[x,x])],pickerFilters.equipment)}
  ${select("Сортировка","picker-sort",[["name","По алфавиту"],["recent","Недавно использованные"]],pickerFilters.sort)}</div>
  <div class="actions">${button("reset-picker","Сбросить фильтры",{variant:"quiet"})}<small id="picker-count" role="status">Найдено: ${pickerMatches().length}</small></div>
  ${canCreatePickerExercise()?`<div class="actions">${button("exercise-from-picker","Добавить своё упражнение",{symbol:"plus",variant:"primary"})}</div><small class="muted">Нет нужного упражнения? Создай его и сразу добавь в тренировку.</small>`:""}
  <div class="list" id="picker-rows">${pickerRows()}</div></div>`);
 dialog.querySelector('[name="picker-search"]').focus();
}
function availableWorkoutItems(source){
 const ids=new Set(draft.items.map(item=>item.id));
 const available=new Set(catalog.filter(e=>!e.archived&&!e.removed&&(!draft.shared||!e.personal)).map(e=>e.id));
 return source.items.filter(item=>{if(ids.has(item.id)||!available.has(item.id))return false;ids.add(item.id);return true;});
}
function openWorkoutCatalogPicker(){
 if(!draft||draft.shared)return;
 rememberForm();saveDraft();
 const section=(title,rows,origin)=>`<section class="stack"><h3>${title}</h3>${rows.length?rows.map(source=>{
 const count=availableWorkoutItems(source).length;
 return `<details class="workout-catalog-pick"><summary><strong>${esc(source.name)}</strong><small>${source.items.length} упр.</small></summary><ul>${source.items.map(item=>`<li>${esc(getExercise(item.id)?.name||"Упражнение недоступно")} · ${item.sets.length} подх.</li>`).join("")}</ul>${count?button("workout-catalog-add","Добавить упражнения ("+count+")",{value:source.id,day:origin,variant:"primary",symbol:"plus"}):'<p class="muted">Все упражнения уже добавлены или недоступны.</p>'}${count<source.items.length?'<small>Повторяющиеся и недоступные упражнения пропускаются.</small>':""}</details>`;
 }).join(""):'<p class="muted">Пока нет тренировок.</p>'}</section>`;
 openDialog("Каталог тренировок",`<div class="stack"><p class="muted">Выбери набор упражнений для текущей тренировки.</p>${!getAthlete()?'<div id="picker-gym-fit"></div>':""}<div data-gym-fit-ordinary class="stack">${section("Мои тренировки",diary.templates,"personal")}${section("Готовые тренировки",sharedTemplates,"shared")}</div></div>`);
 const host=dialog.querySelector("#picker-gym-fit"),entry=draft,scope=currentScope();
 if(host&&scope)void mountWorkoutGymFit(host,{scope,catalog,sources:()=>gymFitSources("all"),existing:entry.items.map(i=>i.id),load:()=>request("gym"),valid:()=>dialog.open&&draft===entry&&scope===currentScope()&&!getAthlete(),mode:"append",apply:(record,origin)=>appendWorkoutCatalogItems(record.id,origin,record)});
}
function appendWorkoutCatalogItems(id,origin,adapted=null){
 if(!draft||draft.shared)return;
 const source=adapted??(origin==="shared"?sharedTemplates:diary.templates).find(t=>t.id===id);
 if(!source)return;
 rememberForm();
 const items=structuredClone(availableWorkoutItems(source));
 if(!items.length){notify("Нет новых доступных упражнений.");return;}
 if(draft.items.length+items.length>50)throw new Error("В одной тренировке может быть не более 50 упражнений.");
 const used=new Set(draft.items.map(item=>item.superset).filter(Boolean)), groups=new Map();
 let split=false;
 for(const item of items){
  for(const set of item.sets)delete set.completed;
  delete item.comment;delete item.difficulty;
  if(!item.superset)continue;
  const group=item.superset;
  if(!groups.has(group)){
   const full=source.items.filter(x=>x.superset===group).length===items.filter(x=>x.superset===group).length;
   const next=full?Array.from({length:25},(_,i)=>i+1).find(n=>!used.has(n)):undefined;
   if(next)used.add(next);else split=true;
   groups.set(group,next);
  }
  const next=groups.get(group);
  if(next)item.superset=next;else{delete item.superset;delete item.supersetRest;}
 }
 draft.items.push(...items);
 if(!draft.name.trim())draft.name=source.name;
 saveDraft();dialog.close();render();
 notify("Добавлено упражнений: "+items.length+(split?". Неполные суперсеты добавлены отдельно.":""));
}
function addExerciseToDraft(id) {
 if(!draft||!getExercise(id))return;
 if(draft.items.some(item=>item.id===id)){
  dialog.close();
  notify("Это упражнение уже добавлено.");
  return;
 }
 const sets=draft.kind==="workout"?lastSets(diary,id,draft.date,draft.id):[];
 const tracking=typeOf(getExercise(id));
 draft.items.push({id,tracking,sets:(sets.length?sets:[{}]).map(s=>Object.fromEntries(trackingFields[tracking].map(k=>[k,s[k]??null])))});
 exerciseExpanded.set(draft.items.at(-1),true);
 saveDraft();
 dialog.close();
 render();
 root.querySelector('[name="kg-'+(draft.items.length-1)+'-0"]')?.focus();
}
async function addQrExercise(token,id,choice,scope,host) {
 const valid=()=>host.isConnected&&account&&!account.temporary&&account.role!=="super_admin"&&!getAthlete()&&currentScope()===scope&&qrRoute()===token&&!draft;
 if(!valid())throw Error("Сменился аккаунт или тренировка.");
 const card=await fetchQrCard(token);
 if(!valid())throw Error("Сменился аккаунт или тренировка.");
 const exercise=getExercise(id);
 if(!exercise||exercise.personal||exercise.archived||exercise.removed||!card.exercises.some(e=>e.id===id))throw Error("Упражнение больше недоступно.");
 const tracking=typeOf(exercise),fields=trackingFields[tracking];
 if(choice==="new")openEditor("workout");
 else{const saved=qrDraftChoices(readDrafts()).find(e=>e.id===choice);if(!saved)throw Error("Черновик больше недоступен. Обнови страницу.");draft=saved;}
 const added=qrAppend(draft,exercise,tracking,fields);
 if(added){exerciseExpanded.set(draft.items.at(-1),true);saveDraft();}
 render(true);if(!added)notify("Это упражнение уже есть в тренировке.");else if(!draftStorageError)notify("Упражнение добавлено. Запиши фактический подход.");
}
function notify(text) {
 clearTimeout(toastTimer);
 notification.textContent=text;
 notification.hidden=false;
 toastTimer=setTimeout(()=>{notification.hidden=true;},4200);
}
let motionPassController=null;
function motionPassContext(){
 if(!account||account.temporary||getAthlete()||account.role==="club_admin"||account.role==="super_admin")return null;
 return {owner:offlineOwner||account.login,page:page(),allowed:!draft&&!overviewDraft&&!root.inert&&!isOnboardingActive()&&!isContextActive()};
}
function renderSuperAdminPortal(focus=false){
 const current=page();
 const portalLinks=[
  ["admin-home","Панель","home"],
  ["club-admin","Доступ клубов","gymAdmin"],
  ...Object.entries(adminNav).map(([id,[label,symbol]])=>[id,label,symbol]),
  ["help","Справка","bookOpen"],
  ["settings-account","Учётная запись","settings"]
 ];
 const allowed=new Set(portalLinks.map(([id])=>id));
 if(!allowed.has(current)){location.hash="#admin-home";return;}
 if(location.hash!=="#"+current)location.hash="#"+current;
 const titles=Object.fromEntries(portalLinks.map(([id,label])=>[id,label]));
 const homeCards=portalLinks.filter(([id])=>!["admin-home","settings-account"].includes(id))
  .map(([id,label,symbol])=>'<a class="button" href="#'+id+'">'+icon(symbol)+esc(label)+'</a>').join("");
 const home=()=>heading("Панель суперадминистратора")+panel('<div class="stack"><h2>Административная учётная запись</h2><p>Эта учётная запись предназначена только для управления MySportDiary и клубами. Спортивный дневник, тренировки, планы, история, «Моё тело» и личные функции спортсмена недоступны. Если суперадминистратору нужен личный спортивный дневник, для этого создаётся отдельная учётная запись ATHLETE.</p><div class="actions">'+homeCards+'</div></div>');
 const pageContent={
  "admin-home":home,
  "club-admin":()=>heading("Доступ и участники клубов")+'<div id="club-admin" class="stack"></div>',
  "gym-admin":()=>heading("Оборудование залов")+'<div id="gym-admin" class="stack"></div>',
  "club-staff-admin":()=>heading("Администраторы клубов")+'<div id="club-staff-admin" class="stack"></div>',
  "onboarding-report":()=>heading("Аналитика обучения")+'<div id="onboarding-report" class="stack"></div>',
  "anatomy-extra-admin":()=>heading("Шуточный режим")+'<div id="anatomy-extra-admin"></div>',
  "photo-admin":()=>heading("Управление фотодневником")+'<div id="photo-admin"></div>',
  "help-admin":()=>heading("Редактор справки")+'<div id="help-admin" class="stack"></div>',
  "coach-admin":()=>heading("Тренеры")+'<div id="coach-admin" class="stack">Загрузка…</div>',
  "achievement-settings":achievementSettingsPage,
  "users":accountsPage,
  "common":()=>catalogPage(true),
  "shared-templates":sharedTemplatesAdmin,
  "help":()=>heading("О приложении")+'<div id="help-page" class="stack"></div>',
  "settings-account":()=>heading("Учётная запись")+panel('<div class="stack"><p class="muted">Логин: '+esc(account.login)+'</p><p class="muted">Управление паролем</p><form id="personal-password-form" class="stack">'+passwordInput("Текущий пароль","current","current-password")+passwordInput("Новый пароль","password","new-password")+passwordInput("Повтори пароль","confirm","new-password")+saveButton("Изменить пароль")+'<p class="error" role="alert"></p></form></div>')
 };
 const content=(pageContent[current]??home)();
 const sidebar=portalLinks.map(([id,label,symbol])=>'<a href="#'+id+'" '+(current===id?'aria-current="page"':'')+'>'+icon(symbol)+'<span>'+esc(label)+'</span></a>').join("");
 root.innerHTML='<div class="shell app-navigation"><aside class="sidebar"><div class="sidebar-top"><a class="brand" href="#admin-home"><span class="brand-mark">'+icon("gymAdmin")+'</span><span>MySportDiary<br>Администрирование</span></a></div><nav class="desktop-nav" aria-label="Администрирование">'+sidebar+'</nav><div class="sidebar-note"><span>'+icon("lock")+' '+esc(account.login)+'</span><button type="button" class="button quiet" data-action="logout">Выйти</button></div></aside><main id="content" tabindex="-1"><header class="page-head"><h1>'+esc(titles[current]??"Администрирование")+'</h1></header>'+content+'</main><nav class="bottom-nav" data-nav-size="3" aria-label="Администрирование"><a href="#admin-home" '+(current==="admin-home"?'aria-current="page"':'')+'>'+icon("home")+'<span>Панель</span></a><a href="#club-admin" '+(current==="club-admin"?'aria-current="page"':'')+'>'+icon("gymAdmin")+'<span>Клубы</span></a><a href="#settings-account" '+(current==="settings-account"?'aria-current="page"':'')+'>'+icon("settings")+'<span>Аккаунт</span></a></nav></div>';
 if(current==="club-admin")mountClubAdmin(root.querySelector("#club-admin"));
 if(current==="gym-admin")mountGym(root.querySelector("#gym-admin"),{owner:account.login,admin:true,platformAdmin:true,showMemberships:false,catalog,onExercise:id=>{const e=getExercise(id);if(e)openDialog(esc(e.name),exerciseDescription(e));}});
 if(current==="club-staff-admin")mountClubStaffAdmin(root.querySelector("#club-staff-admin"));
 if(current==="photo-admin")mountPhotoAdmin(root.querySelector("#photo-admin"));
 if(current==="help")mountHelp(root.querySelector("#help-page"),{admin:true,coach:false});
 if(current==="help-admin")mountHelpAdmin(root.querySelector("#help-admin"));
 if(current==="coach-admin")mountCoachAdmin(root.querySelector("#coach-admin"));
 if(current==="onboarding-report"){
  const host=root.querySelector("#onboarding-report");
  import("./onboarding-report.js?v=4").then(m=>{if(host?.isConnected)m.mountOnboardingReport(host,request);}).catch(()=>{if(host?.isConnected)host.textContent="Не удалось загрузить отчёт.";});
 }
 if(current==="anatomy-extra-admin"){
  const host=root.querySelector("#anatomy-extra-admin");
  import("./anatomy-extra/extra.js?v=20261205-extra2").then(m=>{if(host?.isConnected)m.mountExtra({management:host});}).catch(()=>{if(host?.isConnected)host.textContent="Не удалось загрузить управление.";});
 }
 if(focus)root.querySelector("main")?.focus({preventScroll:true});
}
function renderClubAdminPortal(){
 const current=page(),allowed=["club-admin","gym-admin","club-settings"];
 if(!allowed.includes(current)){if(location.hash!=="#club-admin")location.hash="#club-admin";return;}
 const title=current==="club-admin"?"Кабинет клуба":current==="gym-admin"?"Тренажёры и QR":"Настройки учётной записи";
 const content=current==="club-admin"?'<div id="club-admin" class="stack"></div>':current==="gym-admin"?'<div id="club-admin-equipment" class="stack"></div>':'<section class="panel stack"><h2>Учётная запись</h2><p class="muted">Логин: '+esc(account.login)+'</p><form id="personal-password-form" class="stack">'+passwordInput("Текущий пароль","current","current-password")+passwordInput("Новый пароль","password","new-password")+passwordInput("Повтори пароль","confirm","new-password")+saveButton("Изменить пароль")+'<p class="error" role="alert"></p></form></section>';
 root.innerHTML='<div class="shell app-navigation"><aside class="sidebar"><div class="sidebar-top"><a class="brand" href="#club-admin"><span class="brand-mark">'+icon("building-2")+'</span><span>MySportDiary<br>Бумеранг</span></a></div><nav class="desktop-nav" aria-label="Управление клубом"><a href="#club-admin" '+(current==="club-admin"?'aria-current="page"':'')+'>'+icon("shield-check")+'<span>Доступ и участники</span></a><a href="#gym-admin" '+(current==="gym-admin"?'aria-current="page"':'')+'>'+icon("dumbbell")+'<span>Тренажёры и QR</span></a><a href="#club-settings" '+(current==="club-settings"?'aria-current="page"':'')+'>'+icon("settings")+'<span>Настройки учётной записи</span></a></nav><div class="sidebar-note"><span>'+icon("user")+' '+esc(account.login)+'</span><button type="button" class="button quiet" data-action="logout">Выйти</button></div></aside><main id="content" tabindex="-1"><header class="page-head"><h1>'+title+'</h1></header>'+content+'</main><nav class="bottom-nav" data-nav-size="3" aria-label="Управление клубом"><a href="#club-admin" '+(current==="club-admin"?'aria-current="page"':'')+'>'+icon("shield-check")+'<span>Клуб</span></a><a href="#gym-admin" '+(current==="gym-admin"?'aria-current="page"':'')+'>'+icon("dumbbell")+'<span>Оборудование</span></a><a href="#club-settings" '+(current==="club-settings"?'aria-current="page"':'')+'>'+icon("settings")+'<span>Аккаунт</span></a></nav></div>';
 if(current==="club-admin")mountClubAdmin(root.querySelector("#club-admin"));
 if(current==="gym-admin")mountGym(root.querySelector("#club-admin-equipment"),{owner:account.login,admin:true,platformAdmin:false,catalog:[]});
}
function render(focus=false) {
 const current=page();
 if(account?.role==="super_admin"&&!account.temporary&&!getAthlete()){clearSmartHints();pauseContextTour();pauseOnboarding();setOnboardingAccount(null);clearMotivator();root.classList.remove("winter-active");motionPassController?.sync();analyticsContext(null);renderSuperAdminPortal(focus);return;}
 if(account?.role==="club_admin"&&!account.temporary&&!getAthlete()){clearSmartHints();pauseContextTour();motionPassController?.sync();analyticsContext(null);renderClubAdminPortal();return;}
 motionPassController?.sync();
 clearSmartHints();
 pauseContextTour();
 reconcileOnboarding(!account||account.temporary||getAthlete()||draft||!onboardingSettings().intro?null:(offlineOwner??account.login));
 if(!account||account.temporary||getAthlete())setOnboardingAccount(null);
 if(!account||account.temporary){root.classList.remove("winter-active");clearMotivator();mountRest(null,restSettings,null);if(!account&&current==="club-join"){analyticsContext(null);root.innerHTML='<main id="content" class="auth-content stack"><header class="page-head"><h2>MySportDiary</h2></header><div id="club-join" class="stack"></div></main>';mountClubJoin(root.querySelector("#club-join"),{account:null,onLogin:()=>{authMode="login";renderAuth();}});return;}if(!account&&qrRoute()&&!qrAuth){analyticsContext(null);root.innerHTML='<main id="content" class="auth-content stack"><header class="page-head"><h2>MySportDiary</h2></header><div id="public-qr-card"></div></main>';void mountQrCard(root.querySelector("#public-qr-card"),{token:qrRoute(),onLogin:async mode=>{const token=qrRoute();rememberQr();qrAuth=true;authMode="login";if(mode==="register"){try{const result=await request("registration");const docs=result.documents;registrationDocuments=result.enabled===true&&typeof docs?.version==="string"&&/^[a-f0-9]{64}$/.test(docs?.revision??"")?docs:null;registrationAvailable=!!registrationDocuments;if(registrationAvailable)authMode="register";}catch{}}if(qrRoute()===token&&!account)renderAuth();}});return;}renderAuth();return;}
 applyWinter();
 if(current!=="overview"||draft||overviewDraft?.owner!==overviewOwner())overviewDraft=null;
 analyticsContext(!getAthlete()&&!account.admin&&!clubAdmin?currentScope():null);
 if(!draft&&!getAthlete()&&!account.admin&&!clubAdmin&&current!=="gym-qr")analytics.page(current);
 const pages={"gym-qr":()=>'<div id="public-qr-card" class="stack"></div>',more:()=>heading("Ещё")+moreMenu({nav,adminNav,clubNav,admin:!!account.admin,clubAdmin:!!account.admin||clubAdmin,coach:!!coachInfo.role,own:!getAthlete(),login:account.login,icon,esc,bottomLayout:overviewOwner()?bottomLayout:defaultBottomLayout,pendingImport:!getAthlete()&&pendingImport.length?button("show-import","Перенести записи",{variant:"quiet"}):""}),"onboarding-report":()=>heading("Аналитика обучения")+'<div id="onboarding-report" class="stack"></div>',character:()=>heading("Персонаж-помощник",navButton("settings","← Настройки"))+'<div id="motivator-settings" class="stack"></div>',generator:()=>heading("Генератор тренировок")+'<div id="workout-generator"></div>',gym:()=>heading("Мой зал")+'<div id="gym-page" class="stack"></div>',"gym-admin":()=>heading("Оборудование залов")+'<div id="gym-admin" class="stack"></div>',"club-admin":()=>heading("Кабинет клуба")+'<div id="club-admin" class="stack"></div>',"club-staff-admin":()=>heading("Администраторы клубов")+'<div id="club-staff-admin" class="stack"></div>',"club-join":()=>heading("Подключить клуб")+'<div id="club-join" class="stack"></div>',"anatomy-extra-admin":()=>heading("Шуточный режим")+'<div id="anatomy-extra-admin"></div>',anatomy:()=>heading("Анатомия")+'<div id="anatomy-page"></div>',"photo-admin":()=>heading("Фотодневник")+'<div id="photo-admin"></div>',help:()=>heading("О приложении")+'<div id="help-page" class="stack"></div>',"help-admin":()=>heading("Редактор справки")+'<div id="help-admin" class="stack"></div>',overview,coach:()=>heading("Мои подопечные")+'<div id="coach-summary" class="stack">Загрузка…</div>',"coach-admin":()=>heading("Тренеры")+'<div id="coach-admin">Загрузка…</div>',body:()=>heading("Моё тело")+(!getAthlete()?'<section class="panel stack"><div class="section-head"><div><h2>Мой персонаж</h2><small>Настрой внешний вид и имя напарника.</small></div>'+navButton("character","Настроить")+'</div></section>':"")+'<div id="body-page" class="stack">Загрузка…</div>',settings:settingsHome,...Object.fromEntries(settingsRoutes.map(id=>[id,()=>settingsPage(id)])),"achievement-settings":achievementSettingsPage,achievements:achievementsPage,plan:planCards,templates,history,progress:progressPanel,catalog:catalogPage,users:accountsPage,common:()=>catalogPage(true),
  "shared-templates":sharedTemplatesAdmin};
 const desktop=desktopNavigation({nav,adminNav,clubNav,current,coach:!!coachInfo.role,admin:!!account.admin,clubAdmin:!!account.admin||clubAdmin,own:!getAthlete(),icon});
 const profile= getAthlete()?"more":"settings-account";
 root.innerHTML= `<div class="shell app-navigation${draft?' editor-active':''}${desktopCollapsed?' desktop-collapsed':''}"><aside class="sidebar"><div class="sidebar-top">
   <a class="brand" href="#overview" aria-label="На главную"><span class="brand-mark">${icon("dumbbell")}</span><span>Дневник<br>тренировок</span></a>
   ${draft?'<button class="button mobile-editor-exit" type="button" data-action="cancel">Выйти</button>':`<a href="#${profile}" class="mobile-account" aria-label="Мой аккаунт">${icon("person")}</a>`}
   <button type="button" class="button desktop-nav-toggle" data-action="desktop-nav-toggle" aria-controls="sections" aria-expanded="${!desktopCollapsed}" aria-label="${desktopCollapsed?'Развернуть меню':'Свернуть меню'}" title="${desktopCollapsed?'Развернуть меню':'Свернуть меню'}">${icon("menu")}</button>
  </div>${winterAllowed()&&["overview","plan","history","progress","achievements","more","settings"].includes(current)?winterGarland():""}${desktop}
   <div class="sidebar-note"><span>${icon("lock")} ${esc(account.login)}</span>${!getAthlete()?navButton("settings-account","Аккаунт"):""}</div>${!getAthlete()&&pendingImport.length?button("show-import","Перенести записи",{variant:"quiet"}):""}</aside>
  <main id="content" tabindex="-1"><small id="connection-status" class="connection-status" role="status"></small>${coachBar(coachInfo,actorAccount??account)}${!draft?progressNavigation(current,icon):""}${draft?editorPage():pages[current]()} ${draft?'<details class="panel help-inline"><summary>Как записать тренировку?</summary><p>Добавь упражнения и подходы, заполни вес и повторения. Сохрани запись перед выходом. Таймер можно настроить в Настройках.</p></details>':!["help","help-admin","more"].includes(current)?'<a class="help-context" href="#help" data-help-topic="'+(settingsRoutes.includes(current)?"settings":current)+'">? Как пользоваться этим разделом</a>':""}</main>${draft?"":bottomNavigation(current,icon,overviewOwner()?bottomLayout:defaultBottomLayout)}</div>`;
 const learningAllowed=!draft&&!getAthlete()&&!overviewDraft&&onboardingSettings().intro;
 const learningOptions={accountId:offlineOwner??account.login,characterOwner:offlineOwner??account.login,catalog,typeOf,canStart:()=>!!account&&!account.temporary&&!draft&&!getAthlete()&&!dialog.open&&!isContextActive(),appRoot:root,startReal:()=>{if(account&&!account.temporary&&!draft&&!getAthlete()&&!dialog.open&&!isOnboardingActive()&&!isContextActive())openEditor('workout');}};
 const content=root.querySelector("#content");
 const fitHost=content.querySelector("#catalog-gym-fit"),fitScope=currentScope();
 if(fitHost&&fitScope&&!draft)mountWorkoutLibrary(fitHost,{scope:fitScope,catalog,sources:()=>gymFitSources(workoutCatalogTab),load:()=>request("gym"),valid:()=>!draft&&page()==="templates"&&fitScope===currentScope()&&!getAthlete(),actions:templateActions,apply:record=>openEditor("workout",record)});
 if(current==="gym-qr"&&!draft&&!getAthlete()){
  const host=content.querySelector("#public-qr-card"),token=qrRoute(),scope=currentScope(),drafts=qrDraftChoices(readDrafts());
  void mountQrCard(host,{token,signedIn:true,draftChoices:drafts.map(e=>({id:e.id,label:(e.name.trim()||"Черновик тренировки")+" · "+e.date+" · "+e.items.length+" упр."})),
   previous:id=>qrPrevious(lastSets(diary,id,today()),set=>formatSet(set)),
   available:id=>{const e=getExercise(id);return !!e&&!e.archived&&!e.removed&&!e.personal;},
   onExercise:id=>{const e=getExercise(id);if(e)openDialog(esc(e.name),exerciseDescription(e));},
   onAdd:(id,choice)=>addQrExercise(token,id,choice,scope,host)});
 }
 if(current==="settings-navigation"&&!draft&&overviewOwner()){
  const owner=overviewOwner(),valid=()=>overviewOwner()===owner&&page()==="settings-navigation"&&!draft;
  mountBottomBuilder(content.querySelector("#bottom-navigation-builder"),{items:bottomLayout,icon,status:layoutClients.bottom.message(owner),onDone:()=>{if(valid())go("settings");},onChange:items=>{
   if(!valid())throw Error("Сменился аккаунт или раздел.");
   bottomLayout=layoutClients.bottom.stage(owner,bottomBase,items);
   const bar=root.querySelector(".bottom-nav");if(bar)bar.outerHTML=bottomNavigation(page(),icon,bottomLayout);
  }});
 }
 if(current==="overview"&&!draft&&overviewOwner()){
  const owner=overviewOwner(),valid=()=>overviewOwner()===owner&&page()==="overview"&&!draft;
  mountOverviewEditor(content.querySelector("[data-overview-builder]"),{
   items:overviewDraft?.items??overviewLayout,editing:!!overviewDraft,
   onEdit:()=>{if(valid()){overviewDraft={owner,items:[...overviewLayout]};render();}},
   status:layoutClients.overview.message(owner),
   onChange:items=>{if(!valid()||!overviewDraft)throw Error("Сменился аккаунт или раздел.");overviewLayout=layoutClients.overview.stage(owner,overviewBase,items);overviewDraft.items=overviewLayout;},
   selectedId:overviewDraft?.selectedId??null,
   catalogState:overviewDraft?.catalogState??{},
   onCatalogState:value=>{if(valid()&&overviewDraft)overviewDraft.catalogState=value;},
   exerciseOptions:catalog.filter(e=>!e.removed).map(e=>[e.id,e.name]).sort((a,b)=>a[1].localeCompare(b[1],"ru")),
   onAdd:id=>{if(valid()&&overviewDraft){overviewDraft.selectedId=id;render();}},
   onDone:()=>{if(valid()){overviewDraft=null;render();}}
  });
 }
 if(!draft&&!getAthlete()&&!account.admin&&["overview","settings-account","settings-privacy"].includes(current)){const area=document.createElement("div");content.append(area);analyticsConsentPanel(area,{scope:currentScope(),force:current!=="overview",onChange:()=>render()});}
 if(winterAllowed()&&winterEnabled(onboardingClient()?.get())&&current==="overview")void mountWinterPortrait(content.querySelector("[data-winter-portrait]"),loadMotivatorSettings(offlineOwner??account.login));
 let openLearning;
 if(!draft&&!getAthlete()){
  if(current==="settings"){const c=onboardingClient();mountWinterPreference(root.querySelector(".winter-settings"),{client:c,valid:()=>!!account&&!account.temporary&&!getAthlete()&&onboardingClient()===c,apply:enabled=>applyWinter(enabled)});}
  if(current==="settings-learning"){
   const learningClient=onboardingClient();
   const settingsHost=mountLearningPreferences(root.querySelector("#settings-learning"),root.querySelector("#settings-hints"),{client:learningClient,valid:()=>!!account&&!getAthlete()&&page()==="settings-learning"&&onboardingClient()===learningClient,changed:()=>{render();notify("Настройки сохранены");}});
   if(learningAllowed)mountOnboardingEntry(settingsHost,{...learningOptions,surface:"settings"});
  }
  if(current==="settings-privacy"){const owner=offlineOwner??account.login;void mountPrivacy(root.querySelector("#settings-privacy"),{request,valid:()=>!!account&&!getAthlete()&&(offlineOwner??account.login)===owner,refresh:async()=>{await synchronize(false);render();},pending:()=>syncingQueue||!!draft||!!(currentScope()&&pending(currentScope()).length),onDeletion:()=>{syncVersion++;analyticsOffline();analyticsContext(null);clearSnapshot();try{sessionStorage.removeItem("lift-body-session:"+owner);}catch{}setAthlete("");location.replace(location.pathname);}});}
  if(current==="settings-privacy"&&!account.admin){const area=document.createElement("section");area.className="panel stack";content.append(area);const scope=currentScope();request("gym/qr/activation").then(r=>{if(!area.isConnected||scope!==currentScope()||!r.pending){area.remove();return;}area.innerHTML="<h3>QR-аналитика</h3><p>Разрешён временный учёт первой тренировки (до 24 часов после регистрации).</p><button class=\"button\" type=\"button\">Отказаться от учёта</button>";area.querySelector("button").onclick=async()=>{if(scope!==currentScope()||!area.isConnected)return;try{await request("gym/qr/activation",{action:"withdraw"});if(area.isConnected)area.remove();notify("Временная связь удалена.");}catch(e){notify(e.message);}};}).catch(()=>area.remove());}
  if(current==="settings-backup"){
   const owner=offlineOwner??account.login;
   mountPersonalBackup(root.querySelector("#settings-backup"),{owner,request,valid:()=>!!account&&!getAthlete()&&(offlineOwner??account.login)===owner,pending:()=>currentScope()?pending(currentScope()).length:0,refresh:()=>synchronize(false)});
  }
  if(current==="settings-timer"){
   const owner=offlineOwner??account.login;
   mountTimerSettings(root.querySelector("#rest-settings-form"),{save:async settings=>{if(!account||getAthlete()||(offlineOwner??account.login)!==owner)throw Error("Сменился аккаунт.");const result=await request("rest/settings",settings);if(!account||getAthlete()||(offlineOwner??account.login)!==owner)throw Error("Сменился аккаунт.");restSettings=result.restSettings;return restSettings;}});
  }
  if(current==="settings-account"&&!account.admin)for(const provider of ["yandex","vk"])void mountExternalLogin(root.querySelector("[data-"+provider+"-link]"),{provider,mode:"link",refresh:()=>render()});
 if(current==="settings-body")mountBody(root.querySelector("#settings-body"),false,false,{owner:offlineOwner??account.login,profileOnly:true});
  if(current==="settings-sync")root.querySelector("#settings-sync-now")?.addEventListener("click",async e=>{const b=e.currentTarget;b.disabled=true;try{await syncQueue();if(b.isConnected)render();}finally{b.disabled=false;}});
 }
 if(learningAllowed&&current==="overview")openLearning=mountOnboardingEntry(content,learningOptions);
 if(learningAllowed&&onboardingSettings().contextual)mountContextEntry(content,{page:current,owner:offlineOwner??account.login,characterOwner:offlineOwner??account.login,own:true,coach:!!coachInfo.role,editing:false,appRoot:root,canStart:()=>!!account&&!account.temporary&&!draft&&!getAthlete()&&!dialog.open&&!isOnboardingActive()});
 if(learningAllowed&&current==="overview"){mountWelcome(content,{canStart:()=>!!account&&!account.temporary&&!draft&&!getAthlete()&&!dialog.open&&!isOnboardingActive()&&!isContextActive(),start:openLearning,refresh:()=>render()});const welcome=content.querySelector(".ld-welcome h2");if(welcome&&personalName())welcome.textContent=personalName()+", добро пожаловать в MySportDairy!";}
 if(account.admin&&!getAthlete()&&current==="onboarding-report"&&!draft){const host=root.querySelector("#onboarding-report");import("./onboarding-report.js?v=4").then(m=>{if(host?.isConnected)m.mountOnboardingReport(host,request);}).catch(()=>{if(host?.isConnected)host.textContent="Не удалось загрузить отчёт.";});}
 if(!getAthlete()&&!overviewDraft)mountInfoHints(content);
 root.querySelector("[data-help-topic]")?.addEventListener("click",e=>setHelpTopic(e.currentTarget.dataset.helpTopic));
 mountWorkoutGenerator();
 mountHelp(root.querySelector("#help-page"),{admin:!!(actorAccount??account).admin,coach:!!coachInfo.role});
 mountHelpAdmin(root.querySelector("#help-admin"));
 for(const [id,admin] of [["#gym-page",false],["#gym-admin",true]])mountGym(root.querySelector(id),{owner:offlineOwner||account?.login,fitScope:currentScope(),admin,platformAdmin:!!account.admin,showMemberships:!account.temporary,catalog,onExercise:id=>{const e=getExercise(id);if(e)openDialog(esc(e.name),exerciseDescription(e));}});
  mountClubAdmin(root.querySelector("#club-admin"));
  mountClubStaffAdmin(root.querySelector("#club-staff-admin"));
  mountClubJoin(root.querySelector("#club-join"),{account,onLogin:()=>renderAuth(),onActivate:async()=>{const result=await completePendingClubActivation();if(result?.status==="error")throw result.error;return result;}});
 if(!motionPassController)motionPassController=createMotionPass({context:motionPassContext});
 motionPassController.sync();
 motionPassController.mount(root.querySelector("#motion-pass-settings"));
 mountStatus(root.querySelector("#connection-status"),currentScope());
 mountBody(root.querySelector("#body-page"),false,!!getAthlete(),{
  owner:offlineOwner??account.login,workouts:diary.workouts,getGroup:id=>exercises.get(id)?.group, catalog, openExercise:id=>{const e=getExercise(id);if(e)openDialog(esc(e.name),exerciseDescription(e));}
 });
 mountPhotoAdmin(root.querySelector("#photo-admin"));
 if(!getAthlete()&&!draft&&["settings-extra","anatomy","anatomy-extra-admin"].includes(current)){const extraHost=current==="anatomy-extra-admin"?root.querySelector("#anatomy-extra-admin"):root.querySelector("#content"),extraAdmin=!!account?.admin;import("./anatomy-extra/extra.js?v=20261205-extra2").then(m=>{if(extraHost?.isConnected)m.mountExtra({settings:current==="settings-extra"?extraHost:null,atlas:current==="anatomy"?extraHost:null,management:current==="anatomy-extra-admin"&&extraAdmin?extraHost:null});}).catch(()=>{});}
 const atlasHost=root.querySelector("#anatomy-page");if(atlasHost)import("./avatar/panel.js?v=20261205-body2").then(({mountAvatar})=>{if(atlasHost.isConnected)mountAvatar(atlasHost,{anatomyOnly:true,profile:{sex:"male"},rows:[],fields:{},readonly:true,offline:!navigator.onLine,workouts:[],getGroup:()=>null,today:today(),catalog,openExercise:id=>{const e=getExercise(id);if(e)openDialog(esc(e.name),exerciseDescription(e));}});});
 const bodyOverview=root.querySelector("#body-overview"),measurementHosts=[...root.querySelectorAll("[data-overview-measurement]")];
 const bodyOwner=overviewOwner();
 const visibleMeasurements=(overviewDraft?.items??overviewLayout).filter(row=>row.type==="measurement");
 // Shared request for the original body summary and all selected measurement cards.
 const sharedBody=bodyOwner&&measurementHosts.length?request("body"):null;
 mountBody(bodyOverview,true,!!getAthlete(),{owner:offlineOwner??account.login,overviewData:sharedBody});
 if(sharedBody){
  void sharedBody.then(data=>{
   if(overviewOwner()!==bodyOwner||getAthlete()||!measurementHosts.some(host=>host.isConnected))return;
   try{sessionStorage.setItem("lift-body-session:"+bodyOwner,JSON.stringify({at:Date.now(),data:{profile:data.profile,measurements:data.measurements}}));}catch{}
   for(const host of measurementHosts){if(!host.isConnected)continue;const row=visibleMeasurements.find(x=>x.id===host.dataset.overviewMeasurement);if(row)host.innerHTML=measurementWidget(data,row,today());}
  }).catch(error=>{
   let saved=null;try{if(!navigator.onLine&&!error.status){const x=JSON.parse(sessionStorage.getItem("lift-body-session:"+bodyOwner));if(x&&Date.now()-x.at<12*3600000)saved=x.data;}}catch{}
   if(overviewOwner()!==bodyOwner||getAthlete())return;
   for(const host of measurementHosts){if(!host.isConnected)continue;const row=visibleMeasurements.find(x=>x.id===host.dataset.overviewMeasurement);if(saved&&row)host.innerHTML=measurementWidget(saved,row,today());else host.textContent="Замеры пока недоступны.";}
  });
 }
 mountPlanner(root.querySelector("#planner"),{diary,today:today(),getExercise,templates:[...diary.templates,...sharedTemplates],onTemplate:(id,date)=>{const t=[...diary.templates,...sharedTemplates].find(x=>x.id===id);if(t)openEditor("plan",t,date);},onMove:(id,date)=>{const t=diary.plans.find(x=>x.id===id);if(!t||t.recurrence)return;openEditor("plan",t,"",true);draft.date=date;render(true);}});
 mountCoachSummary(root.querySelector("#coach-summary"),switchAthlete);
 mountCoachAdmin(root.querySelector("#coach-admin"));
 mountCoachConsent(root.querySelector("#coach-consent"),{audit:true});
 mountPush(root.querySelector("#push-settings"));
 const characterHost=root.querySelector("#motivator-settings"),characterOwner=!getAthlete()?(offlineOwner??account.login):null;
 mountMotivatorSettings(characterHost,characterOwner,async value=>{if(!characterHost?.isConnected||getAthlete()||characterOwner!==(offlineOwner??account?.login))throw new Error("Сменился контекст дневника.");const data=await request("character/settings",value);if(getAthlete()||characterOwner!==(offlineOwner??account?.login))throw new Error("Сменился контекст дневника.");return data.characterSettings;});
 const chooser=root.querySelector("#coach-athlete");if(chooser){chooser.value=getAthlete();chooser.addEventListener("change",()=>switchAthlete(chooser.value));}
 mountExerciseDrag(root.querySelector("#exercise-list"),(from,to)=>reorderExercises(from,to));
 if(draft?.kind==="plan")mountPlanLoad(root.querySelector("#plan-load"),draft,getExercise);
 mountWorkoutNames(root.querySelector(".workout-name-picker"),diary);
 mountRest(root.querySelector("#rest-panel"),restSettings,draft?.kind==="workout"&&!draft.editing?account.login+":"+draft.id:null);
 mountMotivator(!getAthlete()&&draft?.kind==="workout"&&!draft.editing?{owner:offlineOwner??account.login,workout:draft.id,items:draft.items,history:diary.workouts,today:today(),fieldsFor:item=>trackingFields[trackingOf(item)]}:{});
 schedulePageHints();
 if(focus){
  root.querySelector("main").focus({preventScroll:true});
  root.scrollTop=0;window.scrollTo(0,0);
 }
}
function schedulePageHints(){
 const content=root.querySelector('#content');
 if(!content||!account||draft||getAthlete()||!['catalog','templates','plan','history','overview'].includes(page()))return;
 queueSmartHint(content,{context:()=>{
 const messages=page()==='overview'?deriveInsights({workouts:diary.workouts,entries:planEntries(diary,today()),achievement:achievementState(),today:today(),getExercise}):{};
 return {messages,
  page:page(),own:!!account&&!getAthlete()&&!account.temporary,
  busy:!!draft||root.inert||document.hidden,
  typing:!!document.activeElement?.matches('input,textarea,select,[contenteditable=true]'),
  timerRunning:!!draft,tourActive:isOnboardingActive()||isContextActive()||!!content.querySelector('.ld-context-entry,.ld-practice-entry,.ld-welcome'),
  dialogOpen:dialog.open,
  triggers:{
   ...Object.fromEntries(Object.keys(messages).map(id=>[id,true])),
   'catalog-empty':page()==='catalog'&&catalogFilters.search.trim().length>=2&&!visibleCatalog(false).length&&!catalog.some(e=>e.personal&&!e.removed),
   'template-plan':page()==='templates'&&diary.templates.length>0,
   'plan-map':page()==='plan'&&diary.plans.length>0,
   'template-reuse':page()==='history'&&hasRepeatedWorkout(diary.workouts,diary.templates)
  }
 };},actions:{'catalog-empty':()=>exerciseForm('personal',undefined,catalogFilters.search)}});
}
async function mountWorkoutGenerator(){
 const host=root.querySelector("#workout-generator");
 if(!host)return;
 try{generatorModule??=await import("./workout-generator.js?v=20261212-wizard2-catalog4");}
 catch{host.textContent="Не удалось загрузить генератор тренировок.";return;}
 if(!host.isConnected)return;
 const athlete=getAthlete(), actor=offlineOwner??actorAccount?.login??account.login;
 const owner=currentScope();
 const stable=()=>owner===currentScope()&&athlete===getAthlete()&&host.isConnected;
 generatorModule.mountGenerator(host,{
  catalog,workouts:diary.workouts,today:today(),coach:!!athlete,scope:JSON.stringify([actor,athlete]),
  onGyms:athlete?null:async()=>{if(!stable())throw new Error("Сменился контекст дневника.");const data=await request("gym");if(!stable())throw new Error("Сменился контекст дневника.");return data;},
  onPreferences:athlete?null:async value=>{if(!stable())throw new Error("Сменился контекст дневника.");return request("generator/settings",value);},
  onEdit:(kind,record,date)=>{
   if(!stable())return;
   openEditor(kind,record,kind==="plan"?date:undefined);
  },
  onDetails:id=>{const e=stable()&&getExercise(id);if(e)openDialog(esc(e.name),exerciseDescription(e));},
  onProgress:id=>{
   if(!stable())return;
   progressExercise=id;progressSearch="";go("progress");
  },
  onWeek:async rows=>{
   let count=0;
   try{
    for(const record of rows){
     if(!stable())throw new Error("Сменился контекст дневника.");
     await request("record",{kind:"plan",record});
     count++;
    }
   }catch(error){throw new Error("Подтверждено "+count+" из "+rows.length+" записей. Повтор с тем же результатом не создаст дубликаты. "+error.message);}
   if(stable()){await synchronize(false);if(stable()){go("plan");notify("Программа добавлена в календарь.");}}
  }
 });
}
function go(next) {
 if(location.hash==="#"+next)render(true);
 else location.hash=next;
}
let leaving=false;
async function navigateFromEditor(next){
 if(leaving)return;if(!draft){go(next);return;}
 const entry=draft,form=root.querySelector("#editor");if(!form)return;
 leaving=true;const prompt=document.createElement("dialog");prompt.setAttribute("aria-label","Несохранённые изменения");
 prompt.innerHTML=`<div class="dialog-body stack"><h2>Несохранённые изменения</h2><p>Что сделать перед переходом?</p><button type="button" class="button primary" data-choice="save">Сохранить и выйти</button><button type="button" class="button danger" data-choice="discard">Выйти без сохранения</button>${isAutosaved(entry)?'<button type="button" class="button" data-choice="draft">Оставить черновик и выйти</button>':""}<button type="button" class="button quiet" data-choice="stay">Продолжить редактирование</button></div>`;
 document.body.append(prompt);
 try{const choice=await new Promise(resolve=>{prompt.addEventListener("click",e=>{const c=e.target.closest("[data-choice]");if(c)resolve(c.dataset.choice);});prompt.addEventListener("cancel",e=>{e.preventDefault();resolve("stay");});prompt.showModal();});
 prompt.close();prompt.remove();if(draft!==entry||choice==="stay")return;
 if(choice==="save"){if(!form.reportValidity())return;form.inert=true;try{await finishEditor(form,false,next);}finally{form.inert=false;}return;}
 if(choice==="draft"){rememberForm();saveDraft();if(draftStorageError)return;}
 if(choice==="discard"&&isAutosaved(entry)){try{localStorage.removeItem(draftPrefix()+entry.id);}catch{notify("Не удалось удалить черновик.");return;}}
 draft=undefined;go(next);
 }catch(error){notify(error.message);}finally{prompt.remove();leaving=false;}
}
function confirmLeave() {
 if(isAutosaved(draft)){
  rememberForm();
  saveDraft();
  return !draftStorageError||confirm("Браузер не смог сохранить черновик. Выйти из формы?");
 }
 return !draft||confirm("Выйти из формы без сохранения?");
}
async function removeCurrent() {
 const {kind,id,isSeries}=draft;
 if(!confirm(isSeries?"Удалить всю серию из плана?":"Удалить эту запись?"))return;
 await request("record",{kind,record:{id},revision:draft.revision,remove:true});
 await synchronize(false);
 draft=undefined;
 go(pageFor(kind));
 notify("Запись удалена");
}
function setExerciseExpanded(index,open){
 const item=draft?.items[index],card=root.querySelector(`[data-exercise-card][data-index="${index}"]`);
 if(!item||!card)return;
 exerciseExpanded.set(item,open);card.querySelector(".exercise-content").hidden=!open;
 const toggle=card.querySelector(".exercise-toggle");toggle.setAttribute("aria-expanded",String(open));toggle.querySelector(".exercise-chevron").textContent=open?"⌃":"⌄";
}
function reorderExercises(from,to,action=""){
 rememberForm();
 if(!draft||!moveItem(draft.items,from,to))return;
 const old=[...root.querySelectorAll("#exercise-list > [data-exercise-card]")].map(c=>c.getBoundingClientRect().top);
 const order=old.map((_,i)=>i);moveItem(order,from,to);
 saveDraft();render();
 if(!window.matchMedia("(prefers-reduced-motion: reduce)").matches)
  [...root.querySelectorAll("#exercise-list > [data-exercise-card]")].forEach((c,i)=>{const dy=old[order[i]]-c.getBoundingClientRect().top;if(dy)c.animate?.([{transform:"translateY("+dy+"px)"},{transform:"translateY(0)"}],{duration:180,easing:"ease-out"});});
 if(action)(root.querySelector(`[data-action="${action}"][data-value="${to}"]`)||root.querySelector(`[data-action="${action==="move-up"?"move-down":"move-up"}"][data-value="${to}"]`))?.focus({preventScroll:true});
}
function rowAction(action,value) {
 const [itemIndex,setIndex]=value.split("-").map(Number);
 if(action==="move-up"||action==="move-down"){
  const next=itemIndex+(action==="move-up"?-1:1);
  if(!Number.isInteger(itemIndex)||itemIndex<0||itemIndex>=draft.items.length||next<0||next>=draft.items.length)return;
  reorderExercises(itemIndex,next,action);
  return;
 }
 rememberForm();
 if(action==="drop-exercise")draft.items.splice(itemIndex,1);
 if(["add-set","add-drop"].includes(action))exerciseExpanded.set(draft.items[itemIndex],true);
 if(action==="add-set"){
  const sets=draft.items[itemIndex].sets;
  const previous=sets.at(-1);
  sets.push(Object.fromEntries(trackingFields[trackingOf(draft.items[itemIndex])].map(k=>[k,previous[k]??null])));
 }
 if(action==="add-drop"){const sets=draft.items[itemIndex].sets;sets.push({kg:null,reps:null,drop:true});}
 if(action==="drop-set"){const sets=draft.items[itemIndex].sets;sets.splice(setIndex,1);if(sets[0])delete sets[0].drop;}
 saveDraft();
 render();
 const inputName=action==="add-set"?"kg-"+itemIndex+"-"+(draft.items[itemIndex].sets.length-1):"";
 if(inputName)root.querySelector('[name="'+inputName+'"]')?.focus();
}
async function onClick(event) {
 if(event.target.closest("[data-map-focus^=zone-]")&&!getAthlete()&&!draft)markSmartFeature("muscle-map");
 if(event.target.closest(".skip")){
  event.preventDefault();
  root.querySelector("main")?.focus();
  return;
 }
 const control=event.target.closest("[data-action]");
 if(!control){
  const link=event.target.closest('nav a,.button[href^="#"],.brand[href^="#"],.mobile-account[href^="#"],.overview-shortcut[href^="#"]');
  if(link&&draft&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){event.preventDefault();await navigateFromEditor(link.hash.slice(1));}
  return;
 }
 const {action,value,day}=control.dataset;
 try {
  if(action==="qr-back"&&!account&&qrRoute()){qrAuth=false;try{sessionStorage.removeItem(qrReturnKey);}catch{}render();return;}
   if(action==="club-back"){if(location.hash!=="#club-join")location.hash="#club-join";else render();return;}
  if(action==="register-mode"&&!account&&registrationAvailable){
   if(root.querySelector('#access-form [type="submit"]')?.disabled)return;
   authMode="register";renderAuth();root.querySelector('[name="firstName"]')?.focus();return;
  }
  if(action==="login-mode"&&!account){
   if(root.querySelector('#access-form [type="submit"]')?.disabled)return;
   authMode="login";renderAuth();root.querySelector('[name="login"]')?.focus();return;
  }
  if(action==="toggle-exercise"&&draft){const i=Number(value);setExerciseExpanded(i,!(exerciseExpanded.get(draft.items[i])??false));return;}
  if(["expand-exercises","collapse-exercises"].includes(action)&&draft){draft.items.forEach((_,i)=>setExerciseExpanded(i,action==="expand-exercises"));return;}
  if(["expand-history","collapse-history"].includes(action)){dialog.querySelectorAll(".history-exercise").forEach(d=>d.open=action==="expand-history");return;}
  if(action==="play-exercise-video"){playExerciseVideo(control,value);return;}
  if(action==="desktop-nav-toggle"){desktopCollapsed=!desktopCollapsed;control.closest(".shell").classList.toggle("desktop-collapsed",desktopCollapsed);control.setAttribute("aria-expanded",String(!desktopCollapsed));control.setAttribute("aria-label",desktopCollapsed?"Развернуть меню":"Свернуть меню");control.title=control.getAttribute("aria-label");try{localStorage.setItem("lift.nav.desktop.collapsed",desktopCollapsed?"1":"0");}catch{}return;}
  if(action==="mobile-start"&&!draft){openEditor("workout");return;}
  if(action==="week"){
   weekOffset=value==="today"?0:weekOffset+Number(value);
   const area=root.querySelector("#personal-calendar");
   area.innerHTML=calendar(today(),plannedDates(diary),sortedWorkouts(diary));
   area.querySelector('[data-action="week"][data-value="'+value+'"]')?.focus({preventScroll:true});
  }
  if(action==="achievement-defaults"){const form=root.querySelector("#achievement-settings-form");if(form)for(const [key,values] of Object.entries(defaultThresholds))values.forEach((v,i)=>form.elements.namedItem(key+"-"+i).value=String(v));}
  if(action==="award-detail"){const medal=achievementState().medals.find(m=>m.key===value);if(medal)openDialog(esc(medal.name),awardDetail(medal));}
  if(action==="new")openEditor(value,undefined,day);
  if(action==="shared-new"&&account.admin)openEditor("template",undefined,"",false,true);
  if(["shared-start","shared-plan","shared-copy","shared-edit"].includes(action)){
   const source=sharedTemplates.find(template=>template.id===value);
   if(source){
    if(action==="shared-edit"&&account.admin)openEditor("template",source,"",true,true);
    if(action==="shared-start")openEditor("workout",source);
    if(action==="shared-plan")openEditor("plan",source);
    if(action==="shared-copy")openEditor("template",source);
   }
  }
  if(action==="resume-draft"){
   draft=readDrafts().find(entry=>entry.id===value);
   if(draft)render(true);
   else notify("Этот черновик больше недоступен.");
  }
  if(action==="discard-draft"&&confirm("Удалить этот черновик?")){
   forgetDraft(value);
   render(true);
  }
  if(action==="open-plan"){
   if(!confirmLeave())return;
   const source=diary.plans.find(p=>p.id===value);
   if(source){openEditor("plan",source,"",true);draft.openDay=day;render();}
  }
  if(action==="start"){
   const source=activity(value,day);
   if(source)openEditor("workout",source,day);
  }
  if(action==="apply"){
   const source=activity(value,"");
   if(source){markSmartFeature("template-plan");openEditor("plan",source);}
  }
  if(action==="edit"){
   const source=diary[collection(day)].find(record=>record.id===value);
   if(source){if(dialog.open)dialog.close();openEditor(day,source,"",true);}
  }
  if(action==="cancel"&&draft){await navigateFromEditor(draft.shared?"shared-templates":draft.kind==="plan"?"plan":draft.kind==="template"?"templates":draft.editing?"history":"overview");return;}
  if(action==="delete")await removeCurrent();
  if(action==="logout"){
   if(isAutosaved(draft)&&!confirmLeave())return;
   if(syncingQueue){notify("Дождись синхронизации.");return;}if(account?.role!=="club_admin")await flushLayouts();await request("logout",{});clearSnapshot();generatorModule?.clearGenerator();
   try{sessionStorage.removeItem(`lift-body-session:${offlineOwner??actorAccount?.login??account.login}`);}catch{}setAthlete("");coachInfo={role:false,athletes:[],coaches:[]};actorAccount=undefined;
   syncVersion++;selectedExercises.clear();account=undefined;diary=undefined;catalog=[];sharedTemplates=[];exercises.clear();draft=undefined;adminAccounts=[];pendingImport=[];importOffered=false;clubAdmin=false;
   if(dialog.open)dialog.close();
   render();
  }
  if(action==="toggle-password"){
   const password=control.parentElement.querySelector("input");
   password.type=password.type==="password"?"text":"password";
   control.textContent=password.type==="password"?"Показать":"Скрыть";
   control.setAttribute("aria-pressed",String(password.type==="text"));
  }
  if(action==="account-form")accountForm(value,day);
  if(action==="access-account"){
   if(!confirm(day==="disable"?"Отключить доступ для "+value+"?":"Восстановить доступ для "+value+"?"))return;
   await request("accounts",{action:"access",login:value,active:day!=="disable"});
   await synchronize(true);
   notify(day==="disable"?"Доступ отключён":"Доступ восстановлен");
  }
  if(action==="exercise-form")exerciseForm(value,exercises.get(day));
  if(action==="exercise-from-picker"&&canCreatePickerExercise()){
   exerciseForm("personal",undefined,dialog.querySelector('[name="picker-search"]').value);
  }
  if(action==="back-to-picker"&&draft)openPicker(value,true);
  if(action==="reset-picker"&&draft)openPicker();
  if(action==="clear-exercises"){
   selectedExercises.clear();
   refreshCatalogSelection(true);
   root.querySelector('[name="catalog-select-all"]')?.focus();
  }
  if(action==="confirm-exercise-removal")confirmExerciseRemoval();
  if(action==="remove-exercises")await removeSelectedExercises(control,value);
  if(action==="use-existing"){
   const exercise=getExercise(value);
   if(exercise&&day==="picker")addExerciseToDraft(value);
   else if(exercise)openDialog(esc(exercise.name),exerciseDescription(exercise));
  }
  if(action==="edit-name"){
   dialog.querySelector('[name="name"]').focus();
  }
  if(action==="show-import")showImport();
  if(action==="import-now"){
   control.disabled=true;
   try{
    const count=await importLegacy(pendingImport);
    pendingImport=[];
    await synchronize(true);
    dialog.close();
    notify("Перенесено записей: "+count);
   }finally{control.disabled=false;}
  }
  if(action==="detail"){
   const workout=diary.workouts.find(record=>record.id===value);
   if(workout)details(workout);
  }
  if(action==="smart-replace"){if(draft.items[Number(value)].sets.some(s=>staticTimers.has(s)))throw new Error("Останови секундомер перед заменой.");openReplacement(Number(value));return;}
  if(action==="smart-preview"){
   const e=pickerCandidates().find(x=>x.id===value);if(!e||!dialog.querySelector("#smart-results"))return;
   const body=dialog.querySelector(".dialog-body");replacementPreview={nodes:[...body.childNodes],scroll:dialog.scrollTop,bodyScroll:body.scrollTop,focus:control};
   openDialog(esc(e.name),`<div class="stack"><p>${esc(e.group)} · ${esc(equipment(e))}</p><p>${esc(muscleLabels(e)||"")}</p>${exerciseTechnique(e)}</div>`);dialog.scrollTop=0;body.scrollTop=0;return;
  }
  if(action==="smart-select"){
   const item=draft.items[replacementIndex],next=getExercise(value);
   if(!item||!next||!pickerCandidates().some(x=>x.id===value))return;
   if(draft.editing&&draft.kind==="workout")throw new Error("Исторические подходы не заменяются.");
   const fields=trackingFields[trackingOf(item)];
   const recorded=draft.kind==="workout"?item.sets.filter(s=>hasRecordedMetrics(s,fields)):[];
   const pending=item.sets.filter(s=>!recorded.includes(s));
   const canSplit=recorded.length>0&&pending.length>0&&!item.superset&&!item.sets.some(x=>x.drop);
   const done=canSplit?recorded:[],remaining=canSplit?pending:item.sets;
   if(item.sets.some(x=>x.drop)&&typeOf(next)!=="strength")throw new Error("Несовместимый тип дроп-сета.");
   const warning=canSplit?"Заменить упражнение? Подходы с заполненными показателями сохранятся. Для остальных рабочий вес нужно указать заново.":recorded.length?"Заменить упражнение целиком? Его заполненные показатели будут сброшены. Если подходы уже выполнены, лучше добавить другое упражнение отдельно.":"Заменить упражнение? Рабочие показатели нужно указать заново.";
   if(!confirm(warning))return;
   const repl=replaceItem({...item,sets:remaining},value,trackingOf(item),typeOf(next));delete repl.comment;delete repl.difficulty;for(const set of repl.sets)delete set.completed;
   if(done.length){item.sets=done;draft.items.splice(replacementIndex+1,0,repl);}else draft.items.splice(replacementIndex,1,repl);
   exerciseExpanded.set(repl,true);saveDraft();dialog.close();render();return;
  }
  if(action==="static-clock"){
   const [i,j]=value.split("-").map(Number),set=draft.items[i]?.sets[j];if(!set)return;
   if(staticTimers.has(set)){const seconds=Math.max(1,Math.round((Date.now()-staticTimers.get(set))/1000));staticTimers.delete(set);const el=root.querySelector('[name="seconds-'+value+'"]');if(el)el.value=formatDuration(Math.min(seconds,86400));rememberForm();saveDraft();control.textContent="Старт";}else{staticTimers.set(set,Date.now());control.textContent="Остановить";}return;
  }
  if(action==="tech-tab"){const parent=control.closest(".exercise-technique");if(parent){parent.querySelectorAll("[data-tech-panel]").forEach(x=>x.hidden=x.dataset.techPanel!==value);parent.querySelectorAll("[data-action=tech-tab]").forEach(x=>x.setAttribute("aria-pressed",String(x===control)));}return;}
  if(action==="exercise-info"){
   const exercise=getExercise(value);if(!exercise)return;
   openDialog(esc(exercise.name),exerciseDescription(exercise));
  }
  if(action==="exercise-gallery"){const exercise=getExercise(value);if(exercise)await openExerciseGallery(exercise);return;}
  if(action==="workout-catalog-tab"&&["all","mine","ready"].includes(value)){workoutCatalogTab=value;render();return;}
 if(action==="history-to-catalog"&&!getAthlete()){
  const source=diary.workouts.find(x=>x.id===value);if(!source)return;
  const items=structuredClone(source.items);
  for(const item of items){delete item.comment;delete item.difficulty;for(const set of item.sets)delete set.completed;}
  dialog.close();openEditor("template",{name:source.name,items,warmupMinutes:source.warmupMinutes});markSmartFeature("save-template");return;
 }
 if(action==="workout-catalog-picker"){openWorkoutCatalogPicker();return;}
 if(action==="workout-catalog-add"){appendWorkoutCatalogItems(value,day);return;}
 if(draft?.kind==="plan"&&action.startsWith("plan-")){
  const form=root.querySelector("#editor");
  if(action==="plan-open-date"){planCalendarMonth=form.elements.date.value.slice(0,7);form.querySelector("#plan-date-title").textContent=form.querySelector("#plan-date-label").textContent;form.querySelector("#plan-calendar").innerHTML=planCalendarMarkup(planCalendarMonth,form.elements.date.value);form.querySelector("#plan-date-sheet").showModal();return;}
  if(action==="plan-calendar-month"){const date=new Date(planCalendarMonth+"-01T00:00:00Z");date.setUTCMonth(date.getUTCMonth()+Number(value));planCalendarMonth=date.toISOString().slice(0,7);form.querySelector("#plan-calendar").innerHTML=planCalendarMarkup(planCalendarMonth,form.elements.date.value);form.querySelector('[data-action="plan-calendar-month"][data-value="'+value+'"]')?.focus();return;}
  if(action==="plan-pick-date"){form.elements.date.value=value;refreshSchedule(form,false);rememberForm(form);saveDraft();form.querySelector("#plan-date-sheet").close();return;}
  if(action==="plan-open-repeat"){form.querySelector("#plan-repeat-sheet").showModal();return;}
  if(action==="plan-close-sheet"&&["date","repeat"].includes(value)){rememberForm(form);saveDraft();form.querySelector("#plan-"+value+"-sheet").close();return;}
 }
 if(action==="picker")openPicker();
  if(action==="close-dialog"&&!returnToReplacement())dialog.close();
  if(action==="add-exercise")addExerciseToDraft(value);
  if(action==="rest-after-set"){
   if(draft?.kind!=="workout"||draft.editing)return;
   rememberForm();const item=draft.items[Number(value)];if(!item)return;
   const members=item.superset?draft.items.filter(x=>x.superset===item.superset):[];
   if(!item.superset||members.at(-1)===item)autoRest(item.superset?item.supersetRest:item.restSeconds);
   else notify("Следующее упражнение суперсета — без отдыха");
  }
  if(["add-set","add-drop","drop-set","drop-exercise","move-up","move-down"].includes(action))rowAction(action,value);
 }catch(error){notify(error.message);}
}
function onField(event) {
 const {target}=event;
 const superIndex=target.name?.match(/^super-(?:rest-)?(\d+)$/)?.[1];
 if(superIndex!==undefined&&draft){const card=target.closest("[data-exercise-card]");const group=card?.querySelector('[name="super-'+superIndex+'"]')?.value;const rest=card?.querySelector('[name="super-rest-'+superIndex+'"]')?.value;const label=card?.querySelector("[data-super-summary]");if(label)label.textContent=group?"Группа "+group+" · "+rest+" с":"Обычное упражнение";}
 const modeIndex=target.name?.match(/^smart-tracking-(\d+)$/)?.[1];
 if(modeIndex!==undefined&&event.type==="change"&&draft){rememberForm();const item=draft.items[Number(modeIndex)];if(!item||!trackingTypes[target.value])return;if(item.sets.some(s=>s.drop)||!confirm("Изменить тип учёта? Несовместимые поля будут очищены.")){target.value=trackingOf(item);return;}item.sets=item.sets.map(s=>Object.fromEntries(trackingFields[target.value].map(k=>[k,s[k]??null])));item.tracking=target.value;saveDraft();render();return;}
 const smartField=target.name?.match(/^smart-(search|level|group|equipment|scope|type|muscle)$/)?.[1];if(smartField&&replacementFilters[smartField]!==target.value&&dialog.querySelector("#smart-results")){replacementFilters[smartField]=target.value;dialog.querySelector("#smart-results").innerHTML=replacementRows();}
 const pickerField=target.name?.match(/^picker-(search|group|scope|sort|equipment)$/)?.[1];
 if(pickerField&&pickerFilters[pickerField]!==target.value&&dialog.querySelector("#picker-rows")&&(event.type==="input"||event.type==="change")){pickerFilters[pickerField]=target.value;refreshPicker();}
 const catalogField=target.name?.match(/^catalog-(search|group|scope|equipment|subgroup|muscle)$/)?.[1];
 if(catalogField){
  if(catalogField==="scope")selectedExercises.clear();
  catalogFilters[catalogField]=target.value;
  if(catalogField==="group"||catalogField==="subgroup"){updateClassificationFilter(root,catalogFilters,catalogField);}
  clearSmartHints();
  refreshCatalogSelection(true);
  schedulePageHints();
 }
 if(event.type==="change"&&target.name==="catalog-select"){
  if(target.checked)selectedExercises.add(target.value);
  else selectedExercises.delete(target.value);
  refreshCatalogSelection();
 }
 if(event.type==="change"&&target.name==="catalog-select-all"){
  for(const item of visibleCatalog(page()==="common")){
   if(target.checked)selectedExercises.add(item.id);
   else selectedExercises.delete(item.id);
  }
  refreshCatalogSelection(true);
 }
 if(event.type==="input"&&target.name==="progress-search"){
  progressSearch=target.value;
  const options=progressOptions(progressSearch);
  if(!options.some(([id])=>id===progressExercise))progressExercise=options[0]?.[0]??"";
  const list=root.querySelector('[name="progress-exercise"]');
  list.replaceChildren(...(options.length?options:[["","Ничего не найдено"]]).map(([id,label])=>new Option(label,id,false,id===progressExercise)));
  list.disabled=!options.length;
  root.querySelector("#progress-results").innerHTML=chart();
 }
 if(/^comment-\d+$/.test(target.name)&&target.form?.id==="editor"){const details=target.closest("[data-exercise-comment]");const value=target.value.trim();if(details){details.querySelector("[data-comment-title]").textContent=value?"Комментарий добавлен":"Добавить комментарий";details.querySelector("[data-comment-preview]").textContent=target.value;}}
 if(event.type==="change"&&/^difficulty-\d+$/.test(target.name)&&target.form?.id==="editor"){
  const header=target.closest("[data-exercise-card]")?.querySelector(".exercise-toggle small");
  if(header){ header.querySelector(".difficulty")?.remove();header.insertAdjacentHTML("beforeend",difficultyBadge(Number(target.value))); }
 }
 if(event.type==="change"&&(target.name==="progress-exercise"||target.name==="progress-metric")){
  if(target.name==="progress-exercise")progressExercise=target.value;
  else progressMetric=target.value;
  root.querySelector("#progress-results").innerHTML=chart();
 }
 if(draft?.kind==="plan"&&target.form?.id==="editor"&&
   (event.type==="change"&&["repeatMode","frequency","weekday","until","date"].includes(target.name)||
    event.type==="input"&&target.name==="interval")){refreshSchedule(target.form,target.name==="repeatMode");rememberForm(target.form);}
 if(event.type==="change"&&draft?.kind==="workout"&&target.form?.id==="editor"&&/^kg-\d+-0$/.test(target.name)&&target.value!==""&&target.validity.valid){
  const prefix=target.name.slice(0,-1);
  for(const field of target.form.querySelectorAll('input[name^="'+prefix+'"]')){
   if(field!==target&&field.value===""&&!field.validity.badInput)field.value=target.value;
  }
 }
 if(isAutosaved(draft)&&target.form?.id==="editor"){
  rememberForm(target.form);
  if(event.type==="change"&&!getAthlete()&&draft.kind==="workout"&&!draft.editing&&/^(kg|reps|seconds|meters)-\d+-\d+$/.test(target.name)&&target.validity.valid){const [,field,i,j]=target.name.match(/^(kg|reps|seconds|meters)-(\d+)-(\d+)$/);const item=draft.items[Number(i)];if(item)motivatorSet(item,item.sets[Number(j)],trackingFields[trackingOf(item)],draft.id);}
  saveDraft();
 }
}
document.addEventListener("click",onClick);
document.addEventListener("invalid",event=>{const sheet=event.target.closest?.(".schedule-sheet");if(sheet&&!sheet.open)sheet.showModal();},true);
document.addEventListener("keydown",event=>{if(event.key==="Enter"&&event.target.closest?.(".schedule-sheet")&&event.target.matches("input,select"))event.preventDefault();},true);
document.addEventListener("toggle",event=>{const el=event.target;if(el.matches?.("[data-superset-details]")&&el.isConnected&&draft){const item=draft.items[Number(el.dataset.supersetDetails)];if(item)supersetExpanded.set(item,el.open);}},true);
document.addEventListener("toggle",event=>{const el=event.target;if(el.matches?.("[data-exercise-comment]")&&el.isConnected&&draft){const item=draft.items[Number(el.dataset.exerciseComment)];if(item)commentExpanded.set(item,el.open);}},true);
function resetVideoPlayers(container){
 container.querySelectorAll(".exercise-video-frame").forEach(frame=>{
  const id=youtubeId(frame.src);
  if(!id){frame.remove();return;}
  const button=document.createElement("button");
  button.type="button";button.className="button quiet video-launch";
  button.dataset.action="play-exercise-video";button.dataset.value=id;
  button.textContent="Смотреть технику выполнения";
  frame.replaceWith(button);
 });
}
document.addEventListener("toggle",event=>{if(event.target instanceof HTMLDetailsElement&&!event.target.open)resetVideoPlayers(event.target);},true);
dialog.addEventListener("cancel",event=>{if(replacementPreview){event.preventDefault();returnToReplacement();}});
dialog.addEventListener("close",()=>{if(dialog.open)return;replacementPreview=null;resetVideoPlayers(dialog);if(dialog.querySelector("[data-history-loadmap]"))dialog.querySelector(".dialog-body").replaceChildren();});
document.addEventListener("input",onField);
document.addEventListener("change",onField);
document.addEventListener("keydown",event=>{if(["Enter"," "].includes(event.key)&&event.target.closest?.("[data-map-focus^=zone-]")&&!getAthlete()&&!draft)markSmartFeature("muscle-map");},true);
document.addEventListener("focusout",event=>{if(event.target.name?.startsWith("catalog-"))schedulePageHints();});
function passwordInput(label,name,autocomplete) {
 return `<label class="password-field">${label}<span class="password-control"><input name="${name}" type="password" autocomplete="${autocomplete}" maxlength="128" ${autocomplete==="new-password"?'minlength="8"':""} required>
  <button type="button" class="button quiet" data-action="toggle-password" aria-pressed="false">Показать</button></span></label>`;
}
const saveButton=(label,value="")=>`<button type="submit" class="button primary" value="${value}">${label}</button>`;
let authMode="login", registrationAvailable=false, registrationDocuments=null;
const signupConsentFields=()=>[
 ["terms","Принимаю условия использования","/legal/terms.html"],
 ["privacy","Ознакомился с политикой конфиденциальности","/legal/privacy.html"],
 ["consent","Даю отдельное согласие на обработку персональных данных","/legal/consent.html"]
].map(([key,label,path])=>'<label class="settings-switch"><span><a href="'+path+'" target="_blank" rel="noopener noreferrer">'+label+'</a></span><input type="checkbox" name="'+key+'" required></label>').join("");
function renderAuth() {
 analyticsContext(null);
 const temporary=account?.temporary;
 if(temporary)authMode="login";
 const registration=!account&&authMode==="register"&&registrationAvailable;
 const pendingClub=readPendingClub();
 root.innerHTML=`<main id="content" class="auth" tabindex="-1">
  <div class="auth-visual"><span class="auth-brand"><i aria-hidden="true"></i>Дневник тренировок</span></div>
  <section class="auth-content"><form id="access-form" class="panel stack" data-auth-mode="${registration?"register":"login"}">
  <h1>${temporary?"Смена временного пароля":registration?"Создать бесплатный аккаунт":"Вход в дневник"}</h1>
   ${pendingClub?'<p class="muted">Код подтверждён для клуба <strong>'+esc(pendingClub.gymName)+'</strong>. После входа членство будет активировано.</p>':""}
  ${registration?'<p class="muted">Личный дневник спортсмена. Зал и тренер не обязательны.</p>'+input("Как вас называть? (необязательно)","firstName","","text",'autocomplete="off" maxlength="40" placeholder="Например, Атлет77"')+'<small>Можно придумать никнейм или оставить поле пустым. Настоящее имя не требуется.</small>':""}
  ${temporary?'<p class="muted">Установи новый пароль от 8 символов.</p>'+passwordInput("Новый пароль","password","new-password")+
   passwordInput("Повтори пароль","confirm","new-password"):input("Логин","login","","text",registration?'autocomplete="username" minlength="3" maxlength="48" required':'autocomplete="username" maxlength="48" required')+
   passwordInput("Пароль","password",registration?"new-password":"current-password")+
   (registration?passwordInput("Повтори пароль","confirm","new-password")+'<small>Логин: от 3 до 48 букв, цифр, точек, дефисов или подчёркиваний. Пароль: от 8 символов. Сохрани пароль в надёжном месте.</small>':"")}
  ${registration?signupConsentFields():""}
  ${saveButton(temporary?"Сохранить пароль":registration?"Создать аккаунт":"Войти")}
  ${temporary?button("logout","Выйти",{variant:"quiet"}):registration?button("login-mode","Уже есть аккаунт? Войти",{variant:"quiet"}):'<div data-registration-entry hidden></div>'}
  <p class="error" role="alert"></p>${qrRoute()&&!temporary?button("qr-back","← К тренажёру",{variant:"quiet"}):""}${pendingClub?button("club-back","← Назад к подключению клуба",{variant:"quiet"}):""}</form>${!account&&!registration?'<section class="panel stack" data-yandex-login hidden></section><section class="panel stack" data-vk-login hidden></section>':""}</section></main>`;
 if(qrRoute())rememberQr();
 if(!account&&!registration)for(const provider of ["yandex","vk"])void mountExternalLogin(root.querySelector("[data-"+provider+"-login]"),{provider,mode:"login",signupFields:()=>qrSignupFields(qrRoute()),refresh:async()=>{try{await synchronize(true);}catch(e){if(e.status!==401)throw e;renderAuth();return;}if(account){clearQrAnalytics();qrAuth=false;try{sessionStorage.removeItem(qrReturnKey);}catch{}await completePendingClubActivation();}maybeImport();syncQueue();if(!account)renderAuth();}});
 const entry=root.querySelector("[data-registration-entry]");
 if(entry){
  registrationAvailable=false;
  request("registration").then(result=>{
   if(!entry.isConnected||account)return;
   const docs=result.documents;
   registrationDocuments=result.enabled===true&&typeof docs?.version==="string"&&/^[a-f0-9]{64}$/.test(docs?.revision??"")?docs:null;
   registrationAvailable=!!registrationDocuments;
   if(registrationAvailable){entry.innerHTML=button("register-mode","Создать бесплатный аккаунт",{variant:"quiet"});entry.hidden=false;}
  }).catch(()=>{});
 }
}
async function completePendingClubActivation(){
 if(!account||account.temporary||getAthlete()||account.role==="super_admin")return null;
 const pending=readPendingClub();
 if(!pending){try{sessionStorage.removeItem(clubJoinReturnQrKey);}catch{}return null;}
 try{
  const result=await activatePendingClub();
  if(result?.status==="activated"){
   notify("Клуб "+(result.gym?.name||pending.gymName)+" подключён");
   let returnToken=null;
   try{const saved=JSON.parse(sessionStorage.getItem(clubJoinReturnQrKey)||"null");if(saved&&typeof saved.token==="string"&&Number.isFinite(saved.createdAt)&&Date.now()-saved.createdAt>=0&&Date.now()-saved.createdAt<30*60*1000&&parseQrHash("#gym-qr/"+saved.token)===saved.token)returnToken=saved.token;sessionStorage.removeItem(clubJoinReturnQrKey);}catch{}
   const next=returnToken?"#gym-qr/"+returnToken:"#gym";
   if(location.hash!==next)location.hash=next;else render();
   return result;
  }
  if(result?.status==="expired"){
   notify(result.error?.message||"Срок подтверждения истёк. Введите код снова.");
   if(location.hash!=="#club-join")location.hash="#club-join";else render();
   return result;
  }
  return null;
 }catch(error){notify("Не удалось завершить подключение клуба: "+error.message);return {status:"error",error};}
}
async function submitAccess(form) {
 const values=Object.fromEntries(new FormData(form));
 const wasTemporary=!!account?.temporary;
 const registering=!account&&form.dataset.authMode==="register";
 if(account?.temporary){
  if(values.password!==values.confirm)throw new Error("Пароли не совпадают.");
  await request("password",{password:values.password});
 }else if(registering){
  if(values.password!==values.confirm)throw new Error("Пароли не совпадают.");
  if(!registrationDocuments||!["terms","privacy","consent"].every(k=>values[k]==="on"))throw new Error("Прочитай и подтверди каждый документ.");
  await request("registration",{...values,terms:true,privacy:true,consent:true,version:registrationDocuments.version,revision:registrationDocuments.revision,...qrSignupFields(qrRoute())});
  clearQrAnalytics();
  authMode="login";registrationAvailable=false;registrationDocuments=null;
  clearSnapshot();
 }else {await request("login",values);}
 clearQrAnalytics();qrAuth=false;try{sessionStorage.removeItem(qrReturnKey);}catch{}
 await synchronize(true);
 await completePendingClubActivation();
 if(!wasTemporary&&account&&!account.temporary&&!account.admin&&!getAthlete())analytics.goal("login_complete");
 maybeImport();syncQueue();
}
let syncVersion=0, syncingQueue=false, offlineOwner=null;
const currentScope=()=>account&&actorAccount?scopeKey(offlineOwner??actorAccount.login,getAthlete()):null;
async function syncQueue(){if(syncingQueue||!navigator.onLine||!account||getAthlete()||account.role==="club_admin"||account.role==="super_admin")return;const scope=currentScope();if(!scope||!pending(scope).length)return;syncingQueue=true;try{const state=await request("state");if(state.offlineOwner!==offlineOwner||state.account.temporary)throw new Error("Войди в исходный аккаунт");await flush(scope,body=>request("record",body));await synchronize(!draft);notify("Офлайн-тренировки синхронизированы");}catch(e){notify("Не удалось синхронизировать: "+e.message);}finally{syncingQueue=false;mountStatus(root.querySelector("#connection-status"),currentScope());}}

async function switchAthlete(id,next="overview"){
 if(syncingQueue){notify("Дождись синхронизации.");return;}if(!confirmLeave()){render();return;}
 const old=getAthlete();root.inert=true;draft=undefined;dialog.open&&dialog.close();setAthlete(id);
 try{await synchronize(false);go(next);render(true);}
 catch(e){setAthlete(old);try{await synchronize(true);}catch{setAthlete("");await synchronize(true);}notify(e.message);}
 finally{root.inert=false;}
}
async function synchronize(redraw) {
 const version=++syncVersion;
 const previousOwner=overviewOwner();if(previousOwner)await Promise.all(Object.values(layoutClients).map(client=>client.settled(previousOwner)));
 if(version!==syncVersion)return;
 let state,fromNetwork=false;
 try{state=await request("state");fromNetwork=true;if(!getAthlete()&&!state.account.temporary&&!state.account.admin&&state.account.role!=="club_admin")saveSnapshot({...state,coachInfo:{role:false,athletes:[],coaches:[]}});
 }
 catch(error){if(error.status||navigator.onLine||getAthlete()||account?.role==="super_admin")throw error;state=readSnapshot();if(!state)throw error;}
 if(version!==syncVersion)return;
 offlineOwner=state.offlineOwner??null;account=state.account;actorAccount=state.actor??state.account;coachInfo=state.coachInfo??{role:false,athletes:[],coaches:[]};
 if(account.role==="super_admin")setAthlete("");
 if(getAthlete())account={...account,admin:false};
 if(account.role==="club_admin"&&!account.temporary){
  setAthlete("");offlineOwner=null;clubAdmin=true;diary=undefined;catalog=[];sharedTemplates=[];exercises.clear();draft=undefined;overviewDraft=null;adminAccounts=[];pendingImport=[];coachInfo={role:false,athletes:[],coaches:[]};restSettings={...restDefaults};
  if(redraw)render();return;
 }
 if(account.role==="super_admin"&&!account.temporary){
  setAthlete("");offlineOwner=null;clubAdmin=false;diary={workouts:[],plans:[],templates:[]};
  catalog=Array.isArray(state.exercises)?state.exercises:[];sharedTemplates=Array.isArray(state.sharedTemplates)?state.sharedTemplates:[];
  achievementConfig=state.achievementSettings??{thresholds:defaultThresholds,revision:0};achievementHistory=[];
  exercises.clear();for(const item of catalog)exercises.set(item.id,item);
  draft=undefined;overviewDraft=null;adminAccounts=[];pendingImport=[];coachInfo={role:false,athletes:[],coaches:[]};restSettings={...restDefaults};
  setOnboardingAccount(null);
  if(page()==="users"){const result=await request("accounts");if(version!==syncVersion)return;adminAccounts=Array.isArray(result.accounts)?result.accounts:[];}
  if(redraw)render();return;
 }
  clubAdmin=false;
  if(fromNetwork&&!getAthlete()&&!account.temporary&&!account.admin){
   try{const permissions=await request("gym/permissions");clubAdmin=permissions.canManage===true;}
   catch{clubAdmin=false;}
  }
 restSettings={...restDefaults,...state.restSettings};
 bottomBase=cleanBottomLayout(state.bottomNavigation)??[...defaultBottomLayout];bottomLayout=[...bottomBase];
 overviewBase=cleanLayout(state.overviewConfig??state.overviewLayout)??[...defaultLayout];overviewLayout=[...overviewBase];
 const owner=overviewOwner();
 if(owner){
  const pendingBottom=readBottomPending(owner,localStorage),pendingOverview=readOverviewPending(owner,localStorage);
  if(pendingBottom)bottomLayout=pendingBottom.items;
  if(pendingOverview)overviewLayout=pendingOverview.items;
  if(overviewDraft?.owner===owner)overviewDraft.items=overviewLayout;
  if(fromNetwork){layoutSyncDepth++;try{await flushLayouts(owner);}finally{layoutSyncDepth--;}if(version!==syncVersion||overviewOwner()!==owner)return;}
 }
 if(!getAthlete()&&fromNetwork)hydrateMotivatorSettings(offlineOwner??account.login,state.characterSettings);
 if(state.diary){
  diary=state.diary;achievementHistory=state.achievementPlanHistory??[];achievementConfig=state.achievementSettings??{thresholds:defaultThresholds,revision:0};catalog=state.exercises;sharedTemplates=state.sharedTemplates??[];exercises.clear();
  for(const item of catalog)exercises.set(item.id,item);
  for(const id of selectedExercises)if(!exercises.has(id)||exercises.get(id).removed)selectedExercises.delete(id);
  if(account.admin&&page()==="users"){
   const result=await request("accounts");
   if(version!==syncVersion)return;
   adminAccounts=result.accounts;
  }
 }
 if(!getAthlete()&&!account.temporary){const owner=offlineOwner??account.login;const client=setOnboardingAccount({owner,request,valid:()=>!!account&&!account.temporary&&!getAthlete()&&(offlineOwner??account.login)===owner});await client.refresh();if(version!==syncVersion)return;}else setOnboardingAccount(null);
 if(redraw)render();
}
function maybeImport() {
 if(!account||account.temporary||account.role==="super_admin"||importOffered||getAthlete())return;
 pendingImport=legacyRecords();
 importOffered=true;
 if(pendingImport.length){render();showImport();}
}
function showImport() {
 if(!pendingImport.length)return;
 const counts={workout:0,plan:0,template:0};
 for(const entry of pendingImport)counts[entry.kind]++;
 openDialog("Перенести записи из браузера?",`<div class="stack"><p>Записи будут доступны в аккаунте <strong>${esc(account.login)}</strong> с любого устройства.</p>
  ${statList([["Тренировки",counts.workout],["Планы",counts.plan],["В каталоге",counts.template]])}
  <div class="actions">${button("import-now","Перенести записи",{variant:"primary"})}${button("close-dialog","Позже")}</div></div>`);
}
function settingsHome(){
 if(getAthlete())return heading("Настройки")+panel("Личные настройки доступны только в собственном дневнике.");
 let last=null;try{last=JSON.parse(localStorage.getItem("lift.personal-backup."+encodeURIComponent(offlineOwner??account.login)))?.last;}catch{}
 return heading("Настройки")+settingsMenu({login:account.login,rest:restSettings,coachCount:coachInfo.coaches?.length??0,learning:onboardingSettings().intro,winterRow:winterPreferenceRow(icon,winterEnabled(onboardingClient()?.get()),!!onboardingClient()?.connected()&&navigator.onLine),lastBackup:last,pendingCount:currentScope()?pending(currentScope()).length:0,online:navigator.onLine,icon,esc,logout:button("logout","Выйти из аккаунта",{variant:"danger"})});
}
function pwaDiagnosis(queued,drafts){
 const info=currentPwaLaunch();
 const advice=info.ios&&!info.installed?'<p>Если дневник открыт с домашнего экрана, но появились панели Safari, возможно, приложение запущено за пределами исходного домена.</p><p>Открой <strong>mysportdiary.ru</strong> в Safari, выбери «Поделиться» → «На экран Домой» и включи «Открывать как веб-приложение», если эта настройка доступна.</p>':info.installed?'<p>Этот экран сообщает о режиме текущего окна. Он не гарантирует, что внешние ссылки не откроются в Safari.</p>':'<p>Для полноэкранного запуска используй установку сайта на домашний экран, если браузер поддерживает эту возможность.</p>';
 return panel('<div class="stack" id="pwa-diagnostics"><h2>Режим приложения</h2>'+statList([["Режим запуска",info.mode],["Текущий домен",esc(location.hostname)],["Офлайн-оболочка",info.controlled?"Активна":"Не управляет этим окном"],["Локальные черновики",drafts],["Ожидают отправки",queued]])+(!info.canonical?'<p class="muted">Основной адрес: mysportdiary.ru.</p>':'')+advice+'<small>Перед удалением старой иконки проверь синхронизацию и черновики именно в старом приложении. Данные разных доменов могут храниться отдельно; эта проверка видит только текущий домен и аккаунт. Не удаляй старое приложение, пока не убедишься, что все нужные записи сохранены.</small></div>');
}
function settingsPage(id){
 const titles={"settings-motion":"Управление движением","settings-navigation":"Нижняя панель","settings-account":"Мой аккаунт","settings-timer":"Таймер и секундомер","settings-notifications":"Уведомления","settings-body":"Замеры тела","settings-learning":"Обучение и подсказки","settings-coaches":"Мои тренеры","settings-privacy":"Конфиденциальность и мои данные","settings-backup":"Резервное копирование","settings-sync":"Синхронизация","settings-extra":"Дополнительные возможности"};
 const head=heading(titles[id],navButton("settings","← Настройки"));
 if(getAthlete())return head+panel("Доступно только в собственном дневнике.");
 if(id==="settings-motion")return head+'<div id="motion-pass-settings" class="stack settings-detail"></div>';
 if(id==="settings-navigation")return head+'<div id="bottom-navigation-builder" class="stack"></div>';
 if(id==="settings-account")return head+panel('<div class="stack"><h2>'+esc(account.login)+'</h2><form id="personal-name-form" class="stack">'+input("Как вас называть? (необязательно)","firstName",personalName(),"text",'autocomplete="off" maxlength="40"')+'<small>Никнейм используется в приветствиях. Можно изменить или удалить его. Логин остаётся прежним.</small>'+saveButton("Сохранить никнейм")+'<p class="error" role="alert"></p></form><p class="muted">Управление паролем</p><form id="personal-password-form" class="stack">'+passwordInput("Текущий пароль","current","current-password")+passwordInput("Новый пароль","password","new-password")+passwordInput("Повтори пароль","confirm","new-password")+saveButton("Изменить пароль")+'<p class="error" role="alert"></p></form>'+button("logout","Выйти из аккаунта",{variant:"danger"})+'</div>')+(!account.admin?'<section class="panel stack" data-yandex-link hidden></section><section class="panel stack" data-vk-link hidden></section>':"");
 if(id==="settings-notifications")return head+'<section id="push-settings" class="panel stack settings-detail">Загрузка…</section>';
 if(id==="settings-coaches")return head+'<section id="coach-consent" class="panel stack settings-detail"></section>';
 if(id==="settings-privacy")return head+'<section class="panel stack"><h2>Мои данные</h2><p>Настоящее имя, телефон и электронная почта не обязательны для дневника. Управляй только теми данными, которые нужны тебе.</p>'+navButton("settings-account","Изменить или удалить никнейм")+navButton("settings-body","Очистить необязательные параметры тела")+navButton("settings-backup","Скачать копию тренировок и замеров")+navButton("settings-coaches","Управление тренерами")+'<small>Резервная копия не является полной выгрузкой всех персональных данных.</small></section><div id="settings-privacy" class="stack"></div>';
 if(id==="settings-backup")return head+'<div id="settings-backup" class="stack"></div>';
 if(id==="settings-learning")return head+'<div id="settings-learning" class="stack"></div><div id="settings-hints" class="stack"></div>';
 if(id==="settings-body")return head+'<div id="settings-body" class="stack settings-detail">Загрузка…</div>';
 if(id==="settings-extra")return head+panel('<p class="muted">Дополнительные режимы доступны при наличии разрешения.</p>');
 if(id==="settings-sync"){const queue=currentScope()?pending(currentScope()):[];return head+panel('<div class="stack"><h2>'+(navigator.onLine?"Подключено":"Нет сети")+'</h2><p>Ожидают отправки: '+queue.length+'</p>'+queue.map(([_,x])=>'<p>'+esc(x.record.name)+' · '+esc(x.record.date)+'</p>').join("")+'<button type="button" class="button primary" id="settings-sync-now" '+(!navigator.onLine||!queue.length?"disabled":"")+'>Синхронизировать</button><small>Записи хранятся на устройстве до успешной отправки.</small></div>')+pwaDiagnosis(queue.length,readDrafts().length);}
 const check=(key,label)=>'<label class="settings-switch"><span>'+label+'</span><input type="checkbox" name="'+key+'" '+(restSettings[key]?"checked":"")+'></label>';
 return head+'<form id="rest-settings-form" class="stack settings-detail"><section class="panel stack">'+check("enabled","Использовать во время тренировки")+'</section><div data-timer-options class="stack"><section class="panel stack"><h2>Режим и продолжительность</h2><div class="settings-segments">'+[["timer","Таймер"],["stopwatch","Секундомер"]].map(([v,t])=>'<label><input type="radio" name="mode" value="'+v+'" '+(restSettings.mode===v?"checked":"")+'><span>'+t+'</span></label>').join("")+'</div><div data-timer-duration class="stack">'+input("Время отдыха, секунд","seconds",restSettings.seconds,"number",'min="1" max="3600" required step="1"')+'<div class="settings-presets">'+[30,60,90,120].map(v=>'<button type="button" class="button" data-timer-preset="'+v+'">'+v+' сек</button>').join("")+'</div></div></section><section class="panel stack"><h2>Поведение</h2>'+check("sound","Звуковой сигнал")+check("vibration","Вибрация")+check("auto","Кнопка «Начать отдых»")+check("compact","Компактная панель")+'<small>Звук и вибрация в фоне зависят от устройства и браузера.</small></section></div><p role="alert" class="error"></p><p role="status" data-timer-status class="muted">Изменения сохраняются автоматически.</p></form>';
}
async function submitRestSettings(form){
 const f=new FormData(form), settings={mode:f.get("mode"),seconds:Number(f.get("seconds"))};
 for(const k of ["enabled","auto","sound","vibration","compact"])settings[k]=f.has(k);
 const result=await request("rest/settings",settings);restSettings=result.restSettings;render();notify("Настройки таймера сохранены");
}
function achievementSettingsPage(){
 const t=achievementConfig.thresholds;
 const field=(key,i,label)=>input(label,key+"-"+i,t[key][i],"number",key==="levels"&&i===0?'readonly required min="0" max="0"':'required min="1" max="1000000" step="1"');
 return heading("Настройки достижений")+panel(`<form id="achievement-settings-form" class="stack" data-revision="${achievementConfig.revision}"><p>Пороги действуют для всех пользователей. После сохранения награды пересчитываются по истории тренировок.</p><h2>Уровни спортсмена (тренировки)</h2><div class="achievement-fields">${levels.map((l,i)=>field("levels",i,l.name)).join("")}</div>${categories.map(c=>`<h2>${c.name} (${c.unit})</h2><div class="achievement-fields">${metals.map((m,i)=>field(c.id,i,m)).join("")}</div>`).join("")}<div class="actions">${saveButton("Сохранить настройки")}${button("achievement-defaults","Восстановить значения по умолчанию")}</div><p class="error" role="alert"></p></form>`);
}
async function submitAchievementSettings(form){
 const thresholds=Object.fromEntries(Object.entries(defaultThresholds).map(([k,v])=>[k,v.map((_,i)=>Number(form.elements.namedItem(k+"-"+i).value))]));
 if(Object.entries(thresholds).some(([k,v])=>v.some((n,i)=>!Number.isInteger(n)||n>1000000||(k==="levels"&&i===0?n!==0:n<1)||(i>0&&n<=v[i-1]))))throw new Error("Пороги должны последовательно возрастать.");
 await request("achievements/settings",{thresholds,revision:Number(form.dataset.revision)});
 await synchronize(true);notify("Настройки достижений сохранены");
}
function accountsPage() {
 return heading("Пользователи",button("account-form","Создать аккаунт",{value:"create",variant:"primary",symbol:"plus"}))+
  panel(`<div class="list account-list">${adminAccounts.map(user=>`<div><div><strong>${esc(user.login)}</strong><small>${user.role==="super_admin"?"Суперадминистратор":user.role==="club_admin"?"Администратор клуба":"Спортсмен"}</small></div>
  <div class="actions">${badge(!user.active?"Доступ отключён":user.temporary?"Временный пароль":"Активен")}
   ${user.admin?"":button("account-form","Сбросить пароль",{value:"reset",day:user.login})+
    button("access-account",user.active?"Отключить доступ":"Восстановить доступ",{value:user.login,day:user.active?"disable":"enable",variant:user.active?"danger":""})}</div></div>`).join("")}</div>`);
}
function accountForm(action,login) {
 const reset=action==="reset";
 openDialog(reset?"Сброс пароля":"Создать аккаунт",`<form id="account-form" class="stack" data-mode="${action}">
  ${input("Логин","login",login,"text",reset?"readonly":'required minlength="3" maxlength="48" autocomplete="off"')}
  ${passwordInput("Временный пароль","password","new-password")}
  <small>Логин: русские или латинские буквы, цифры, точка, дефис и подчёркивание. Регистр при входе не учитывается.</small><small>От 8 символов. При первом входе пользователь задаст свой пароль.</small>
  <div class="actions">${saveButton(reset?"Сбросить пароль":"Создать аккаунт")}</div><p class="error" role="alert"></p></form>`);
}
async function submitAccount(form) {
 await request("accounts",{...Object.fromEntries(new FormData(form)),action:form.dataset.mode});
 await synchronize(true);dialog.close();notify("Аккаунт обновлён");
}
function youtubeId(value) {
 const text=String(value||"").trim();
 const valid=id=>/^[A-Za-z0-9_-]{11}$/.test(id||"")?id:null;
 if(valid(text))return text;
 try{
  const url=new URL(text);
  if(url.protocol!=="https:"&&url.protocol!=="http:")return null;
  if(url.hostname==="youtu.be")return valid(url.pathname.split("/")[1]);
  if(!["youtube.com","www.youtube.com","m.youtube.com","www.youtube-nocookie.com"].includes(url.hostname))return null;
  return url.pathname==="/watch"?valid(url.searchParams.get("v")):/^\/(shorts|embed|live)\//.test(url.pathname)?valid(url.pathname.split("/")[2]):null;
 }catch{return null;}
}
function techniqueLabel(exercise){
 if(!exercise)return "";
 const video=youtubeId((exercise.description||"").split(/\r?\n/).find(x=>youtubeId(x))||(!exercise.personal&&exerciseVideo(exercise.name)));
 return "Техника"+(gallery(exercise).length?" · Фото":"")+(video?" · Видео":"")+(exercise.description?" · Текст":"");
}
function techniqueButton(exercise){return exercise?button("exercise-info",techniqueLabel(exercise),{value:exercise.id,variant:"quiet"}):"";}
function exerciseTechnique(exercise) {
 const steps=(exercise.description||"").split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
 const linked=steps.find(line=>/^https?:\/\//i.test(line)&&youtubeId(line));
 const prose=steps.filter(line=>line!==linked);
 const description=prose.length>1
  ? `<ol class="exercise-technique-list muted">${prose.map(step=>`<li>${esc(step)}</li>`).join("")}</ol>`
  : `<p class="muted">${esc(prose[0]||"Описание пока не добавлено.")}</p>`;
 const video=youtubeId(linked||(!exercise.personal&&exerciseVideo(exercise.name)));
 const watch=video?`<div class="exercise-video"><button type="button" class="button quiet video-launch" data-action="play-exercise-video" data-value="${video}">${icon("play")}Смотреть технику выполнения</button><a class="video-fallback muted" href="https://www.youtube.com/watch?v=${video}" target="_blank" rel="noopener noreferrer">Открыть на YouTube, если видео не воспроизводится</a></div>`:!exercise.personal?`<div class="exercise-video"><a class="video-fallback" href="${esc(exerciseVideoSearch(exercise.name))}" target="_blank" rel="noopener noreferrer">Найти видео техники на YouTube</a></div>`:"";
 const images=gallery(exercise);
 return `<div class="exercise-technique"><div class="actions">${button("tech-tab","Инструкция",{value:"text",variant:"quiet"})}${button("tech-tab","Фото ("+images.length+")",{value:"photo",variant:"quiet"})}${button("tech-tab","Видео",{value:"video",variant:"quiet"})}</div><div data-tech-panel="text">${description}</div><div data-tech-panel="photo" hidden>${images.length?`<div class="exercise-gallery">${images.map(img=>`<figure><img loading="lazy" decoding="async" src="${esc(img.src)}" alt="${esc(img.alt)}"><figcaption>${esc(img.alt)}<small class="media-credit">${esc(img.author)} · <a href="${esc(img.source)}" target="_blank" rel="noopener noreferrer">Источник</a> · <a href="${esc(img.licenseUrl)}" target="_blank" rel="noopener noreferrer">${esc(img.license)}</a></small></figcaption></figure>`).join("")}</div>`:"<p>Фото пока нет.</p>"}</div><div data-tech-panel="video" hidden>${watch||"<p>Видео пока нет.</p>"}</div></div>`;
}
function playExerciseVideo(control,value) {
 const id=youtubeId(value);
 if(!id)return;
 const frame=document.createElement("iframe");
 frame.className="exercise-video-frame";
 frame.title="Видео техники выполнения упражнения";
 frame.referrerPolicy="strict-origin-when-cross-origin";
 frame.allow="autoplay; encrypted-media; picture-in-picture; fullscreen";
 frame.allowFullscreen=true;
 frame.src="https://www.youtube-nocookie.com/embed/"+id+"?autoplay=1&playsinline=1&rel=0";
 control.replaceWith(frame);
}
function exerciseDescription(exercise) {
 const related=alternatives(exercise,catalog);
 return `<div class="stack">${badge(exercise.archived?"В архиве":exercise.personal?"Личное":"Общий каталог")}
  <p>${esc(exercise.group)} · ${esc(equipment(exercise))}</p>${muscleLabels(exercise)?`<p>${esc(muscleLabels(exercise))}</p>`:""}${exerciseTechnique(exercise)}${!exercise.personal&&!exercise.archived&&!exercise.removed?`<div data-gym-exercise="${esc(exercise.id)}"></div>`:""}${button("exercise-gallery","Галерея и изображения",{value:exercise.id,variant:"quiet"})}${related.length?`<section class="panel stack"><h3>Похожие движения</h3><small>Нагрузка и техника могут отличаться; подбери рабочий вес заново.</small>${related.map(x=>button("exercise-info",esc(x.name),{value:x.id,variant:"quiet"})).join("")}</section>`:""}</div>`;
}
async function openExerciseGallery(exercise){
 const canEdit=!getAthlete()&&(exercise.personal||account?.admin)&&!exercise.removed;
 const scope=exercise.personal?"personal":"common";
 const currentAthlete=getAthlete(), currentAccount=account?.login;
 const data=await request("exercise/media",{action:"read",id:exercise.id,scope});
 if(currentAthlete!==getAthlete()||currentAccount!==account?.login||!dialog.open)return;
 let images=data.images??[];
 const renderGallery=()=>{
  openDialog("Галерея: "+esc(exercise.name),`<section class="stack" id="media-editor">
   <p class="muted">${canEdit?"Добавь до трёх изображений. Сжатие WebP выполняется автоматически.":"Дополнительные иллюстрации."}</p>
   <div class="exercise-gallery">${images.map((img,i)=>`<figure><img src="${esc(img.src)}" alt="${esc(img.caption||"Иллюстрация")}">${canEdit?`<label>Подпись<input data-caption="${i}" maxlength="120" value="${esc(img.caption)}"></label><button class="button quiet" type="button" data-remove="${i}">Убрать</button>`:`<figcaption>${esc(img.caption)}</figcaption>`}</figure>`).join("")}</div>
   ${!images.length?"<p>Дополнительных изображений пока нет.</p>":""}
   ${canEdit?`<label>Добавить изображение<input type="file" data-upload accept="image/jpeg,image/png,image/webp" ${images.length>=3?"disabled":""}></label><button class="button primary" type="button" data-save-media>Сохранить галерею</button>`:""}
   <p role="status" data-media-status></p>${button("exercise-info","К технике",{value:exercise.id,variant:"quiet"})}</section>`);
  const host=dialog.querySelector("#media-editor");
  host.oninput=e=>{if(e.target.dataset.caption!==undefined)images[Number(e.target.dataset.caption)].caption=e.target.value;};
  host.onclick=async e=>{
   const el=e.target.closest("button");if(!el)return;
   if(el.dataset.remove!==undefined){images.splice(Number(el.dataset.remove),1);renderGallery();}
   if(el.hasAttribute("data-save-media")){el.disabled=true;try{await request("exercise/media",{action:"save",id:exercise.id,scope,images});if(host.isConnected)host.querySelector("[data-media-status]").textContent="Галерея сохранена.";}catch(err){if(host.isConnected)host.querySelector("[data-media-status]").textContent=err.message;}finally{el.disabled=false;}}
  };
  const input=host.querySelector("[data-upload]");
  if(input)input.onchange=async()=>{const file=input.files[0];if(!file||images.length>=3)return;input.disabled=true;try{const src=await compressHelpImage(file);if(!host.isConnected)return;if(!images.some(x=>x.src===src))images.push({src,caption:""});renderGallery();}catch(err){if(host.isConnected){host.querySelector("[data-media-status]").textContent=err.message;input.disabled=false;}}};
 };
 renderGallery();
}
function exerciseForm(scope,exercise,pickerSearch) {
 const common=scope==="common";
 const fromPicker=typeof pickerSearch==="string";
 openDialog(exercise?"Изменить упражнение":"Добавить упражнение",`<form id="exercise-form" class="stack" data-scope="${scope}" data-id="${exercise?.id||crypto.randomUUID()}" data-revision="${exercise?.revision||""}" data-from-picker="${fromPicker}">
  ${input("Название","name",exercise?.name??(pickerSearch?.trim().slice(0,100)||""),"text",'spellcheck="true" autocapitalize="sentences" required maxlength="100"')}
  <div id="exercise-suggestion" class="suggestion" hidden></div>
  ${select("Группа мышц","group",[["","Выбери группу"],...[...new Set(catalog.filter(x=>!x.personal&&!x.removed).map(x=>x.group).concat(exercise?.group??[]))].filter(Boolean).sort((a,b)=>a.localeCompare(b,"ru")).map(group=>[group,group])],exercise?.group)}
  ${classificationFields()}
  ${select("Тип учёта","tracking",Object.entries(trackingTypes),typeOf(exercise))}
  <label>Описание <textarea name="description" rows="3" maxlength="600" spellcheck="true">${esc(exercise?.description)}</textarea></label>
  <small>Для видео добавьте ссылку YouTube отдельной строкой в описание.</small>
  ${exercise?`<label class="archive-option"><input type="checkbox" name="archived" ${exercise.archived?"checked":""}>В архиве</label>`:""}
  <small>${common?"Упражнение из общего каталога увидят все пользователи.":"Упражнение будет видно только тебе."}</small>
  <div class="actions">${saveButton(fromPicker?"Сохранить и добавить":"Сохранить")}
  ${fromPicker?button("back-to-picker","К списку упражнений",{value:pickerSearch}):button("close-dialog","Отмена")}</div><p class="error" role="alert"></p></form>`);
 mountClassification(dialog.querySelector("#exercise-form"),exercise);
}
async function submitExercise(form,allowSimilar) {
 const fields=new FormData(form);
 if(!fields.get("group"))throw new Error("Выбери группу мышц.");
 const editor=form.dataset.fromPicker==="true"?draft:null;
 try{
  await request("exercise",{...Object.fromEntries(fields),muscleDetail:readClassification(form),scope:form.dataset.scope,id:form.dataset.id,
   revision:form.dataset.revision?Number(form.dataset.revision):undefined,archived:fields.has("archived"),allowSimilar});
 }catch(error){
  if(!error.result?.exercise)throw error;
  const {exercise,duplicate}=error.result;
  if(editor===draft&&editor)exercises.set(exercise.id,exercise);
  const suggestion=form.querySelector("#exercise-suggestion");
  suggestion.hidden=false;
  suggestion.innerHTML=`<strong>${esc(error.message)}</strong><p>${esc(exercise.name)} · ${exercise.archived?"В архиве":exercise.personal?"Личное":"Общий каталог"}</p><div class="actions">
   ${button("use-existing",editor?"Добавить существующее":"Открыть упражнение",{value:exercise.id,day:editor?"picker":""})}${button("edit-name","Изменить название")}
   ${duplicate?"":saveButton("Сохранить как отдельное","confirm")}</div>`;
  return;
 }
 if(form.dataset.scope==="personal")markSmartFeature("custom-exercise");
 await synchronize(!editor);
 if(editor&&editor===draft&&form.isConnected){
  if(!getExercise(form.dataset.id))throw new Error("Упражнение сохранено. Открой каталог заново, чтобы добавить его.");
  addExerciseToDraft(form.dataset.id);
  notify("Упражнение сохранено и добавлено");
 }else if(!editor){
  dialog.close();
  notify("Упражнение сохранено");
 }
}
async function boot() {
 restoreQr();
 try{await synchronize(false);}
 catch(error){
  if(error.status===401)clearSnapshot();
  if(error.status!==401){
   if(!qrRoute()){root.textContent="Дневник временно недоступен. Обнови страницу чуть позже.";return;}
  }
 }
 render();
 maybeImport();syncQueue();
}
document.addEventListener("invalid",event=>{const card=event.target.closest?.("[data-exercise-card]");if(card&&draft){setExerciseExpanded(Number(card.dataset.index),true);const details=event.target.closest("details");if(details)details.open=true;}},true);
document.addEventListener("submit",async event=>{
 const form=event.target;
 if(!["editor","access-form","account-form","exercise-form","achievement-settings-form","rest-settings-form","personal-password-form","personal-name-form"].includes(form.id))return;
 event.preventDefault();
 const control=event.submitter||form.querySelector('[type="submit"]');
 control.disabled=true;
 const alert=form.querySelector("[role=alert]");
 alert.textContent="";
 if(form.id==="editor")form.inert=true;
 try{
  if(form.id==="editor")await finishEditor(form,control.value==="save-start");
  if(form.id==="access-form")await submitAccess(form);
  if(form.id==="account-form")await submitAccount(form);
  if(form.id==="rest-settings-form")await submitRestSettings(form);
  if(form.id==="personal-name-form"){
   if(getAthlete()||!navigator.onLine)throw Error("Для изменения имени войди в свой аккаунт онлайн.");
   const scope=currentScope(),values=Object.fromEntries(new FormData(form));
   const result=await request("profile/name",{firstName:values.firstName});
   if(scope!==currentScope()||!form.isConnected)return;
   account={...account,firstName:result.firstName};actorAccount={...actorAccount,firstName:result.firstName};
   const snapshot=readSnapshot();if(snapshot?.offlineOwner===offlineOwner&&snapshot?.account?.login===account.login)saveSnapshot({...snapshot,account:{...snapshot.account,firstName:result.firstName},actor:{...snapshot.actor,firstName:result.firstName}});
   render();notify("Никнейм сохранён");
  }
  if(form.id==="personal-password-form"){if(getAthlete())throw Error("Доступно только в своём аккаунте.");const values=Object.fromEntries(new FormData(form));if(values.password!==values.confirm)throw Error("Пароли не совпадают.");await request("password",{current:values.current,password:values.password});form.reset();notify("Пароль изменён");}
  if(form.id==="achievement-settings-form")await submitAchievementSettings(form);
  if(form.id==="exercise-form")await submitExercise(form,control.value==="confirm");
 }catch(error){
  if(error.status===401&&form.id!=="access-form"){
   clearSnapshot();account=undefined;
   if(dialog.open)dialog.close();
   render();
   notify("Войди снова, чтобы продолжить.");
  }else{
   alert.textContent=error.message;
   alert.scrollIntoView({block:"nearest"});
  }
 }finally{
  control.disabled=false;
  if(form.id==="editor")form.inert=false;
 }
});
window.addEventListener("hashchange",async()=>{
 clearQrAnalytics();qrAuth=false;try{sessionStorage.removeItem(qrReturnKey);}catch{}
 pauseContextTour();
 pauseOnboarding();
 if(isAutosaved(draft)){
  rememberForm();
  saveDraft();
 }
 selectedExercises.clear();
 Object.assign(catalogFilters,{search:"",group:"",scope:"",equipment:"",subgroup:"",muscle:""}); progressSearch="";
 if(dialog.open)dialog.close();
 draft=undefined;
 render(true);
 void flushLayouts();
 if(page()==="users"&&account?.admin){
  try{await synchronize(true);}catch(error){notify(error.message);}
 }
});
window.addEventListener("pagehide",()=>{
 if(isAutosaved(draft)){
  rememberForm();
  saveDraft();
 }
});
window.addEventListener("focus",async()=>{
 void flushLayouts();
 if(!account||account.temporary||draft||overviewDraft||dialog.open||["achievement-settings","character",...settingsRoutes].includes(page()))return;
 try{await synchronize(page()!=="body");const chooser=root.querySelector("#coach-athlete");if(chooser)for(const option of chooser.options){const athlete=coachInfo.athletes.find(a=>a.id===option.value);if(athlete)option.textContent=athlete.login+(Number(athlete.consent)?" · замеры доступны":" · замеры закрыты");}}
 catch(error){
  if(error.status===401){clearSnapshot();setAthlete("");account=undefined;render();}
  else if(error.status===403&&getAthlete()){setAthlete("");account=undefined;render();await synchronize(true);notify("Доступ к подопечному отозван.");}
 }
});
window.addEventListener("online",()=>{void onboardingClient()?.refresh();mountStatus(root.querySelector("#connection-status"),currentScope());syncQueue();void flushLayouts();});
window.addEventListener("offline",()=>{analyticsOffline();mountStatus(root.querySelector("#connection-status"),currentScope());});
boot();
