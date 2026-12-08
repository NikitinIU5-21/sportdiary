import {mountPlanner} from './planner.js?v=20261208-loadmap1';
const exercise={id:'bench',name:'Жим штанги лёжа',group:'Грудь'},custom={id:'custom',name:'Личное',group:'Ноги',personal:true};
const item={id:'bench',sets:[{kg:50,reps:10},{kg:40,reps:5,drop:true},{kg:60,reps:8}]};
const diary={plans:[{id:'p',date:'2026-12-07',name:'Серия',recurrence:{frequency:'daily',interval:2,until:'2026-12-11'},items:[item]}],workouts:[{id:'w',date:'2026-12-08',planId:'p',planDate:'2026-12-07',name:'Факт',items:[item,{id:'custom',sets:[{reps:8}]}]}]};
mountPlanner(document.querySelector('#planner'),{diary,today:'2026-12-08',getExercise:id=>id==='bench'?exercise:custom,onTemplate:()=>{},onMove:()=>{}});
