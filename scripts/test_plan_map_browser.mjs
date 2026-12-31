import {wristMotionPreview} from './wrist-motion-preview.mjs';
import assert from 'node:assert/strict';
import {chromium,webkit,devices} from 'playwright';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
const profile=process.env.MAP_PROFILE||'desktop';
const browser=await (profile==='ios'?webkit:chromium).launch({headless:true});
const context=await browser.newContext(profile==='ios'?{...devices['iPhone 13']}:profile==='android'?{...devices['Pixel 7']}:{viewport:{width:1280,height:900}});
try{
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await context.addInitScript(()=>{window.violations=[];document.addEventListener('securitypolicyviolation',e=>{window.violations.push(e.effectiveDirective+':'+e.blockedURI);console.warn('CSP_VIOLATION_DETAIL',JSON.stringify({directive:e.effectiveDirective,blocked:e.blockedURI,source:e.sourceFile,line:e.lineNumber,sample:e.sample}));});});
 const url='http://127.0.0.1:8766';
 await page.goto(url+'/plan-map-test.html');
 const host=page.locator('[data-detailed-loadmap]');
 const clickMuscle=async name=>{const target=host.getByRole('button',{name}).locator('path').first();if(profile==='desktop')await target.click();else await target.tap();};
 await host.getByRole('heading',{name:'Карта нагрузки'}).waitFor();
 assert.equal(await host.locator('.loadmap-stat strong').first().textContent(),'6 подх.');
 assert.equal(await host.locator('.loadmap-stat strong').last().textContent(),'3 подх.');
 await host.getByRole('button',{name:/Верх груди ·/}).focus();
 await page.keyboard.press('Enter');
 assert.match(await host.locator('.loadmap-info').innerText(),/Жим штанги лёжа/);
 assert.equal(await host.locator('.loadmap-info').getByRole('heading',{name:'Верх груди'}).count(),1);
 await host.getByRole('button',{name:'Сзади',exact:true}).click();
 await clickMuscle(/Трицепс ·/);
 assert.match(await host.locator('.loadmap-info').innerText(),/100%/);
 await host.getByRole('button',{name:'Факт',exact:true}).click();
 await host.getByRole('button',{name:'День',exact:true}).click();
 assert.equal(await host.locator('.loadmap-stat strong').first().textContent(),'0 подх.');
 assert.equal(await host.locator('.loadmap-stat strong').last().textContent(),'3 подх.');
 await host.getByRole('button',{name:'Группы',exact:true}).click();
 assert.equal(await host.locator('.loadmap-zone').count()>10,true);
 assert.equal(await host.locator('.loadmap-rank').count(),10);
 await host.locator('.loadmap-rank').filter({hasText:'Грудь'}).click();
 assert.match(await host.locator('.loadmap-info').innerText(),/Жим штанги лёжа/);
 assert.equal(await host.locator('.loadmap-info').getByRole('heading',{name:'Грудь',exact:true}).count(),1);
 assert(await host.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Ten-area map overflow');
 await host.getByRole('button',{name:'Мышцы',exact:true}).click();
 await host.getByLabel('Выбрать отдельную мышцу').selectOption('transversus_abdominis');
 assert.match(await host.locator('.loadmap-info').innerText(),/не выделена на поверхностном силуэте/);
 await host.getByRole('button',{name:'Цикл',exact:true}).click();
 await host.getByLabel('От',{exact:true}).fill('2026-12-07');
 await host.getByLabel('До',{exact:true}).fill('2026-12-09');
 await host.getByRole('button',{name:'Применить'}).click();
 assert.equal(await host.locator('.loadmap-stat strong').first().textContent(),'4 подх.');
 assert.equal(await host.locator('.loadmap-stat strong').last().textContent(),'3 подх.');
 await host.getByLabel('До',{exact:true}).fill('2026-12-01');
 await host.getByRole('button',{name:'Применить'}).click();
 assert.match(await host.innerText(),/Некорректный диапазон/);
 await host.getByRole('button',{name:'Неделя',exact:true}).click();
 await page.locator('[data-planner=date][data-value="2026-12-09"]').click();
 assert.equal(await host.getByRole('button',{name:'Факт',exact:true}).getAttribute('aria-pressed'),'true');
 assert.equal(await host.locator('.loadmap-stat strong').first().textContent(),'6 подх.');
 // Shared 3D editor adapter and live anatomy load screen; no production data.
 await page.evaluate(async()=>{
  const {mountPlanLoad}=await import('/plan-load.js?v=20261220-anatomy2');
  const {mountAvatar}=await import('/avatar/panel.js?v=20261220-anatomy2f');
  const e={id:'bench',name:'Жим штанги лёжа',group:'Грудь'},walk={id:'ext-06148991f0c4d263c4a3',name:'Ходьба на беговой дорожке',group:'Кардио'};
  const items=[{id:e.id,sets:[{kg:50,reps:10}]},{id:walk.id,sets:[{seconds:600}]}],getExercise=id=>[e,walk].find(x=>x.id===id);
  const a=document.createElement('div');a.id='anatomy8-fixture';document.body.append(a);
  const editor=document.createElement('div'),avatar=document.createElement('div');editor.id='anatomy8-editor';avatar.id='anatomy8-atlas';a.append(editor,avatar);
  mountPlanLoad(editor,{items},getExercise);
  mountAvatar(avatar,{anatomyOnly:true,profile:{sex:'male'},rows:[],fields:{},readonly:true,workouts:[{date:'2026-12-20',items}],getExercise,today:'2026-12-20',catalog:[e,walk]});
 });
 const atlas8=page.locator('#anatomy8-atlas');
 await atlas8.getByRole('button',{name:'Нагрузка',exact:true}).click();
 assert.match(await atlas8.locator('.avatar-legend').innerText(),/Силовые подходы за 30 дней: 1/);
 assert.match(await atlas8.locator('.avatar-legend').innerText(),/Кардио: 1 интервалов/);
 assert.match(await atlas8.locator('.avatar-legend').innerText(),/10 анатомических областей/);
 assert.match(await page.locator('#anatomy8-editor summary').first().innerText(),/1 подх/);
 await page.evaluate(()=>document.getElementById('anatomy8-fixture').remove());
 console.log('UNIFIED_3D_ATLAS_SUMMARY_BROWSER_OK',profile);
 // Reproduce overview calendar cards at iPhone and Android widths.
 const viewport=page.viewportSize();
 await page.evaluate(()=>{
  const fixture=document.createElement('section');
  fixture.id='calendar-action-regression';
  fixture.className='panel';
  fixture.innerHTML='<div class="week"><section class="day"><div class="day-entry"><strong>Запланированная тренировка ног</strong><span class="pill planned">В плане</span><button class="button" type="button">Открыть</button><button class="button primary" type="button">Начать</button></div><div class="day-entry"><strong>Завершённая тренировка</strong><span class="pill">Завершена</span><button class="button" type="button">Результат</button></div></section></div>';
  document.body.append(fixture);
 });
 for(const width of [320,360,375,390,430]){
  await page.setViewportSize({width,height:844});
  const result=await page.locator('#calendar-action-regression').evaluate(fixture=>{
   return [...fixture.querySelectorAll('.day-entry')].every(card=>{
    const bounds=card.getBoundingClientRect();
    const rects=[...card.children].map(el=>el.getBoundingClientRect());
    const inside=rects.every(r=>r.left>=bounds.left-1&&r.right<=bounds.right+1&&r.top>=bounds.top-1&&r.bottom<=bounds.bottom+1);
    const separated=rects.every((a,i)=>rects.slice(i+1).every(b=>a.right<=b.left+1||b.right<=a.left+1||a.bottom<=b.top+1||b.bottom<=a.top+1));
    const touch=[...card.querySelectorAll('button')].every(b=>b.getBoundingClientRect().height>=44);
    return inside&&separated&&touch;
   });
  });
  assert.equal(result,true,'overview calendar action overlap at '+width+'px');
 }
 await page.evaluate(()=>document.getElementById('calendar-action-regression').remove());
 if(viewport)await page.setViewportSize(viewport);
 console.log('OVERVIEW_CALENDAR_ACTIONS_OK',profile);
 await page.evaluate(async()=>{
  const {weeklySummary,weeklyMarkup}=await import('/training-overview.js?v=1');
  const box=document.createElement('div');box.id='training-overview-fixture';
  box.innerHTML=weeklyMarkup(weeklySummary({plans:[{id:'p',date:'2026-12-14'}],workouts:[{date:'2026-12-14',planId:'p',planDate:'2026-12-14',durationMinutes:45,items:[{sets:[{kg:50,reps:10}]}]}]},'2026-12-14'));document.body.append(box);
 });
 const weekly=page.locator('#training-overview-fixture');
 assert.match(await weekly.innerText(),/500 кг/);assert.match(await weekly.innerText(),/1 \/ 1/);
 for(const width of [320,360,375,390,430]){
  await page.setViewportSize({width,height:844});
  assert(await weekly.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&[...e.querySelectorAll('article')].every(x=>x.scrollWidth<=x.clientWidth+1)),'weekly dashboard overflow at '+width);
 }
 await page.evaluate(()=>document.getElementById('training-overview-fixture').remove());
 if(viewport)await page.setViewportSize(viewport);
 assert.deepEqual(await page.evaluate(()=>window.violations),[],'CSP during overview layout check');
 console.log('TRAINING_OVERVIEW_BROWSER_OK',profile);
 
 // Test actual gym module against an isolated catalog response before offline checks.
 const gymData={gyms:[{id:'one',name:'Бумеранг',location:'',archived:false,revision:1}],machines:[{id:'test-machine',gymId:'one',name:'Рычажный жим',brand:'Hammer',model:'Press',groups:['Грудь'],notes:'',setup:'',zone:'Силовая',resistance:'Свободные диски',quantity:1,verified:true,exerciseIds:['bench'],photoCount:0,archived:false,revision:1},{id:'draft-machine',gymId:'one',name:'Тяга',brand:'',model:'',groups:['Спина'],notes:'',setup:'',zone:'',resistance:'Свободные диски',quantity:1,verified:false,exerciseIds:[],photoCount:0,archived:false,revision:1}]};
 await page.route('**/api/gym',route=>route.fulfill({json:gymData}));
 await page.evaluate(async()=>{
  const node=document.createElement('section');node.id='gym-test';node.className='stack';document.body.append(node);
  const {mountGym}=await import('/gym.js?v=19-setup');
  await mountGym(node,{fitScope:'map-fixture-athlete',showMemberships:false,catalog:[{id:'bench',name:'Жим штанги лёжа',group:'Грудь'}],onExercise:id=>node.dataset.selected=id});
 });
 const gym=page.locator('#gym-test');
 assert.equal(await gym.locator('.gym-card').count(),2);
 await gym.locator('[data-gym-filter="group"]').selectOption('Грудь');
 assert.equal(await gym.locator('.gym-card').count(),1);
 await gym.getByRole('button',{name:'Открыть',exact:true}).click();
 await gym.locator('summary').filter({hasText:'Жим штанги лёжа'}).click();
 const setup=gym.locator('[data-setup-notes]');
 assert.match(await gym.innerText(),/Перед выполнением проверь/);
 await setup.locator('[data-setup-value]').fill('Сиденье 3');
 await setup.locator('[data-setup-save]').click();
 assert.match(await setup.locator('[data-setup-status]').innerText(),/Сохранено/);
 await gym.getByRole('button',{name:'Открыть упражнение',exact:true}).click();
 assert.equal(await gym.getAttribute('data-selected'),'bench');
 await page.evaluate(async()=>{
  const {mountGymExercise}=await import('/gym.js?v=19-setup');
  const node=document.createElement('section');node.id='gym-exercise-test';document.body.append(node);
  await mountGymExercise(node,'bench',{exercise:{id:'bench',name:'Жим штанги лёжа',group:'Грудь'},scope:'map-fixture-athlete'});
 });
 const exerciseSetup=page.locator('#gym-exercise-test');
 await exerciseSetup.locator('summary').filter({hasText:'Настройка тренажёра'}).click();
 assert.equal(await exerciseSetup.locator('[data-setup-value]').inputValue(),'Сиденье 3');
 await exerciseSetup.locator('[data-setup-delete]').click();
 assert.equal(await exerciseSetup.locator('[data-setup-value]').inputValue(),'');
 assert.match(await exerciseSetup.locator('[data-setup-status]').innerText(),/Удалено/);
 await page.evaluate(()=>document.getElementById('gym-exercise-test').remove());
 await gym.getByRole('button',{name:'К списку',exact:true}).click();
 await gym.locator('[data-gym-filter="group"]').selectOption('');
 await gym.locator('[data-gym-filter="area"]').selectOption('chest');
 assert.equal(await gym.locator('.gym-card').count(),1);
 assert.match(await gym.locator('.gym-card').innerText(),/Рычажный жим/);
 await gym.locator('[data-gym-filter="area"]').selectOption('');
 await gym.locator('[data-gym-filter="search"]').fill('тяга');
 assert.equal(await gym.locator('.gym-card').count(),1);
 assert.match(await gym.locator('.gym-card').innerText(),/Модель требует уточнения/);
 assert.equal(await gym.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,'Gym horizontal overflow');
 await page.evaluate(()=>document.getElementById('gym-test').remove());
 await page.unroute('**/api/gym');
 console.log('GYM_CATALOG_BROWSER_OK',profile);
 await page.evaluate(async()=>{
  const {mountMotivator,emitMotivator,saveMotivatorSettings}=await import('/motivator.js?v=5.1.48-breath');
  document.querySelector('#planner').hidden=true;window.scrollTo(0,0);
  const app=document.createElement('div');app.id='app';app.innerHTML='<form id="editor"><input type="number" aria-label="Test weight"><button type="button">Test save</button></form>';document.body.append(app);
  saveMotivatorSettings('fixture',{enabled:true,hero:5,outfit:0,size:100,frequency:'often',behavior:'lively',speech:true,hideOnInput:true});
  mountMotivator({owner:'fixture',workout:'test',items:[],history:[]});window.motTest=emitMotivator;
 });
 const mot=page.locator('.character-overlay');
 await mot.locator('.character-figure').waitFor();
 await mot.locator('.char-composite[data-art-source=atlas] .char-atlas').waitFor({state:'visible',timeout:15000});
 const gait=await mot.evaluate(el=>({distance:Number(el.dataset.walkDistance),duration:Number(el.dataset.walkDuration),rate:Number(el.dataset.walkRate),spriteHeight:parseFloat(el.querySelector('.character-visual').style.height),atlasRate:Number(el.querySelector('.char-atlas').dataset.rate),clock:el.querySelector('.char-atlas').dataset.clock}));
 assert(gait.distance>0&&gait.distance<=gait.spriteHeight*.85,'Gait slides across viewport');assert.equal(gait.duration*gait.rate,800);assert.equal(gait.atlasRate,gait.rate);assert.equal(gait.clock,'travel','Walk must use container clock');
 const gaitProgress=JSON.parse(await mot.getAttribute('data-walk-progress'));assert.equal(gaitProgress.length,5);assert.equal(gaitProgress[0],0);assert.equal(gaitProgress[4],1);assert(gaitProgress.some((v,i)=>Math.abs(v-i/4)>.01),'Gait still uses uniform uncalibrated motion');
 assert.equal(await mot.getAttribute('aria-label'),'Подходыч');
 assert.equal(await mot.locator('button').count(),0);
 assert.equal(await mot.evaluate(el=>getComputedStyle(el).pointerEvents),'none');
 assert.equal(await page.locator('#app').evaluate(el=>el.classList.contains('motivator-active')),false);
 await page.emulateMedia({reducedMotion:'reduce'});
 await mot.locator('[data-art-source=reduced]').waitFor({state:'attached'});
 await page.waitForFunction(()=>document.querySelector('.character-overlay')?.dataset.phase==='reaction');
 assert.equal(await mot.locator('.character-traveller').evaluate(el=>el.getAnimations().length),0);
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.evaluate(()=>window.motTest('record'));
 await mot.locator('[data-motion="victory"]').waitFor({state:'attached',timeout:15000});
 await mot.locator('.char-composite[data-art-source=atlas] .char-atlas').waitFor({state:'visible',timeout:15000});
 assert.equal(await mot.getAttribute('data-scene'),'pop');assert.equal(await mot.getAttribute('data-accent'),'celebrate');
 await page.getByLabel('Test weight').focus();
 assert.equal(await mot.count(),0);
 await page.getByLabel('Test weight').blur();
 const eventCheck=await page.evaluate(async()=>{
  const {mountMotivator,motivatorSet,loadMotivatorSettings,saveMotivatorSettings,clearMotivator}=await import('/motivator.js?v=5.1.48-breath');
  saveMotivatorSettings('other-fixture',{enabled:false,name:'Другой'});
  if(!loadMotivatorSettings('fixture').enabled||loadMotivatorSettings('other-fixture').enabled)return false;
  clearMotivator();
  const set={kg:null,reps:5,completed:false},item={id:'bench',sets:[set]};
  mountMotivator({owner:'fixture',workout:'record-test',items:[item],history:[{id:'previous',items:[{id:'bench',sets:[{kg:50,reps:5}]}]}]});
  set.kg=51;motivatorSet(item,set,['kg','reps'],'record-test');
  const panel=document.querySelector('.character-overlay'),status=panel?.querySelector('[role=status]'),phrase=status?.textContent;
  const {phrases}=await import('/motivator-engine.js?v=2.20');if(!phrases.record.includes(phrase))return false;
  status.textContent='duplicate check';motivatorSet(item,set,['kg','reps'],'record-test');
  if(status.textContent!=='duplicate check')return false;
  mountMotivator({owner:'other-fixture',workout:'test',items:[],history:[]});
  return !document.querySelector('.character-overlay');
 });
 assert.equal(eventCheck,true,'Metric-based reaction, repeat suppression or account settings failed');
 await page.evaluate(async()=>{
  const {mountMotivatorSettings,saveMotivatorSettings}=await import('/motivator.js?v=5.1.48-breath');
  const host=document.createElement('section');host.id='character-test';document.querySelector('#app').append(host);
  mountMotivatorSettings(host,'fixture',async settings=>{window.savedCharacter=settings;return settings;});
  if(host.querySelectorAll('[data-hero]').length!==3)throw Error('Settings did not create three character controls synchronously');
 });
 const settingsPage=page.locator('#character-test');
 await settingsPage.locator('[data-hero]').first().waitFor({state:'attached'});
 assert.equal(await settingsPage.evaluate(el=>el.isConnected&&el.querySelector('[data-character-form]')!==null),true);
 await settingsPage.locator('[data-hero]').first().scrollIntoViewIfNeeded();
 assert.equal(await settingsPage.locator('[data-hero]').first().isVisible(),true,'Hero selection is visible');
 assert.equal(await settingsPage.locator('[data-hero]').count(),3);
 assert.equal(await settingsPage.locator('[data-hero="2"]').getAttribute('aria-pressed'),'true','Retired hero falls back to athlete');
 assert.equal(await settingsPage.locator('[data-outfit]').count(),0);
 assert.equal(await settingsPage.locator('[data-preview]').count(),8);
 await settingsPage.locator('[data-character-preview] .character-figure').waitFor();
 await settingsPage.locator('[data-preview=victory]').click();
 await settingsPage.locator('[data-character-preview] [data-motion=victory]').waitFor({state:'attached'});
 await settingsPage.locator('[data-character-preview] .char-composite[data-art-source=atlas] .char-atlas').waitFor({state:'visible'});
 await settingsPage.locator('[name=name]').fill('Жимыч');
 await settingsPage.locator('[data-hero="1"]').click();
 await settingsPage.locator('[data-character-preview] .character-figure').waitFor();
 await settingsPage.locator('[type=submit]').click();
 await settingsPage.getByText('Настройки сохранены в аккаунте.').waitFor();
 const saved=await page.evaluate(()=>window.savedCharacter);
 assert.equal(saved.name,'Жимыч');assert.equal(saved.hero,1);assert.equal(saved.outfit,0);
 assert.equal(await settingsPage.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,'Character settings overflow');
 await page.evaluate(async()=>{const {loadMotivatorSettings}=await import('/motivator.js?v=5.1.48-breath');if(loadMotivatorSettings('fixture').name!=='Жимыч'||loadMotivatorSettings('other-fixture').name!=='Другой')throw Error('Settings scope');document.getElementById('character-test').remove();delete window.savedCharacter;});
 console.log('CHARACTER_V4_SPRITE_SETTINGS_NAME_AND_OVERLAY_OK',profile);
 // Inspect the actual textured mesh, not just the presence of the SVG fallback.
 const qaDir='character-qa-'+profile;await mkdir(qaDir,{recursive:true});
 await page.evaluate(async()=>{
  const {mountSprite}=await import('/character/renderer.js?v=42');
  const {motions}=await import('/character/motions.js?v=1');
  const host=document.createElement('div');host.id='character-visual-qa';host.className='character-preview-model';
  document.querySelector('#app').append(host);
  window.characterQA={mountSprite,motions,host,sprite:null};
 });
 const qa=page.locator('#character-visual-qa');
 const report=[];
 const heroesToCheck=profile==='desktop'?[0,1,2]:[2];
 for(const hero of heroesToCheck){
  await page.evaluate(async hero=>{const q=window.characterQA;q.sprite?.destroy();q.sprite=q.mountSprite(q.host,{hero,outfit:6});await q.sprite.ready;},hero);
  const rendererDeadline=Date.now()+20000;
  while(!['mesh','fallback','reduced'].includes(await qa.locator('.char-mesh').getAttribute('data-renderer'))){
   if(Date.now()>rendererDeadline)throw Error('Character renderer did not initialize');
   await new Promise(resolve=>setTimeout(resolve,100));
  }
  const mode=await qa.locator('.char-mesh').getAttribute('data-renderer');
  report.push({hero,mode});
  assert.equal(mode,'mesh','Visual acceptance requires actual mesh renderer');
  const neutral=await page.evaluate(()=>window.characterQA.sprite.seek('idle',0));
  assert(neutral&&neutral.visible>1000,'Actual sprite framebuffer is empty');
  const saveFrame=async(name,frame)=>{assert(frame.png.startsWith('data:image/png;base64,'));await writeFile(qaDir+'/hero-'+hero+'-'+name+'.png',Buffer.from(frame.png.split(',')[1],'base64'));};
  await saveFrame('neutral',neutral);
  // Use the real neutral framebuffer, not generated portraits or fixtures.
  const expression=await page.evaluate(async({hero,png})=>{
   const {expressionRegions,expressionMask,surpriseCandidate,surpriseLevel}=await import('/character/expression-pilot.js');
   const img=new Image();await new Promise((ok,fail)=>{img.onload=ok;img.onerror=fail;img.src=png;});
   const r=expressionRegions[hero],c=document.createElement('canvas');c.width=r.width;c.height=r.height;
   if(img.width!==r.width||img.height!==r.height)throw Error('Expression reference dimensions');
   const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);
   const original=ctx.getImageData(0,0,r.width,r.height).data;
   const sheet=document.createElement('canvas');sheet.width=160*3;sheet.height=130;
   const sc=sheet.getContext('2d'),metrics=[];
   for(let j=0;j<3;j++){
    const level=surpriseLevel([0,90,180][j]),candidate=surpriseCandidate(original,r.width,r.height,hero,level);
    let changed=0;const featureChanged=[0,0,0];
    for(let i=0;i<candidate.length;i+=4){
     if(candidate[i+3]!==original[i+3])throw Error('Expression changed facial silhouette');
     const x=(i/4)%r.width,y=Math.floor(i/4/r.width),diff=candidate[i]!==original[i]||candidate[i+1]!==original[i+1]||candidate[i+2]!==original[i+2];
     if(diff){changed++;let inside=false;r.features.forEach((f,k)=>{if(expressionMask(f,x,y)>0){inside=true;featureChanged[k]++;}});if(!inside)throw Error('Expression outside protected features');}
    }
    if(j===0?changed!==0:changed<40)throw Error('Expression phase not distinct '+hero+'/'+level+'/'+changed);
    ctx.putImageData(new ImageData(candidate,r.width,r.height),0,0);
    sc.fillStyle='#eeeeee';sc.fillRect(j*160,0,160,130);sc.drawImage(c,140,70,160,130,j*160,0,160,130);
    if(j>0&&featureChanged.some(n=>n<10))throw Error('Expression feature motion missing '+hero+'/'+level+'/'+featureChanged.join(','));
    metrics.push({level,changed,featureChanged});
   }
   return {png:sheet.toDataURL('image/png'),metrics};
  },{hero,png:neutral.png});
  await saveFrame('expression-pilot',expression);
  await writeFile(qaDir+'/hero-'+hero+'-expression-pilot.json',JSON.stringify(expression.metrics,null,2));
  const names=hero===2&&profile==='desktop'?await page.evaluate(()=>Object.keys(window.characterQA.motions).filter(n=>n!=='idle')):['wave','squat','water','dance'];
  for(const name of names){
   const frame=await page.evaluate(name=>{const q=window.characterQA,m=q.motions[name];return q.sprite.seek(name,m.period*.4);},name);
   assert(frame&&frame.visible>neutral.visible*.2,'Sprite disappeared: '+hero+'/'+name);
   assert.notEqual(frame.hash,neutral.hash,'No actual texture deformation: '+hero+'/'+name);
   const {png,...metrics}=frame;
   assert(frame.scale>=0&&frame.scale<=1,'Invalid articulation scale');
   report.push({hero,name,...metrics});
   await saveFrame(name,frame);
  }
 }
 await writeFile(qaDir+'/report.json',JSON.stringify(report,null,2));
 console.log('CHARACTER_MESH_VISUAL_QA',profile,JSON.stringify(report.filter(x=>x.mode)));
 // 5.0 isolated experiment: one fixed original look for each of the three active heroes.
 const rig5=await page.evaluate(async()=>{
  const {loadCharacter}=await import('/character/renderer.js?v=42');
  const {fixedOutfits}=await import('/character/preferences.js?v=3');
  const {createSharedRig,decodeLayer,composeRig}=await import('/character/rig-v5.js?v=3');
  const {createRigPreview}=await import('/character/rig-v5-preview.js?v=3');
  const {motions}=await import('/character/motions.js?v=1');
  const out=[];
  for(let hero=0;hero<3;hero++){
   const asset=await loadCharacter(hero),rig=createSharedRig(asset.rig),outfit=fixedOutfits[hero];
   const layer=await decodeLayer(rig,asset.sprites[outfit],'h'+hero+'-o'+outfit),binding=composeRig(rig,[layer]);
   const canvas=document.createElement('canvas'),preview=createRigPreview(canvas,binding);
   try{
    const frames={};
    for(const action of ['idle','wave','thumb','watch','victory']){
     const t0=performance.now(),f=preview.seek(action,motions[action].period*.4);f.qaCaptureMs=performance.now()-t0;
     if(!f.stats.ok||f.visible<1000||f.scale+1e-6<f.legacyScale||f.weightedScale+1e-6<f.legacyWeighted)throw Error('V5 visible geometry '+hero+'/'+action);
     frames[action]=f;
    }
    out.push({hero,outfit,width:rig.width,height:rig.height,visibleFaces:binding.visibleFaces,sourcePixels:layer.pixels,frames});
   }finally{preview.destroy();}
  }
  return out;
 });
 assert.equal(rig5.length,3);
 const rig5Report=[];
 for(const item of rig5){const {frames,...meta}=item;const metrics={};for(const [action,f] of Object.entries(frames)){const {png,...m}=f;metrics[action]=m;await writeFile(qaDir+'/v5-hero-'+item.hero+'-'+action+'.png',Buffer.from(png.split(',')[1],'base64'));}rig5Report.push({...meta,frames:metrics});}
 await writeFile(qaDir+'/v5-shared-rig-report.json',JSON.stringify({approved:false,note:'Three fixed original looks; independent group articulation; compare legacyScale and scale; visual acceptance pending',heroes:rig5Report},null,2));
 console.log('CHARACTER_V5_THREE_FIXED_HEROES_OK',profile);

 // Exercise a complete-frame sheet with synthetic colors only, never production art.
 const atlasCheck=await page.evaluate(async()=>{
  const {createPoseAtlasPlayer}=await import('/character/pose-atlas.js?v=32');
  const sheet=document.createElement('canvas');sheet.width=192;sheet.height=64;const sc=sheet.getContext('2d');
  for(const [i,color] of ['#ff0000','#00ff00','#0000ff'].entries()){sc.fillStyle=color;sc.fillRect(i*64,0,64,64);}
  const dest=document.createElement('canvas');dest.hidden=true;document.body.append(dest);
  const registry={'2:1':{wave:{approved:true,src:'/character/poses/h2-o1-wave.webp',width:64,height:64,cols:3,rows:1,frames:3,fps:4}}};
  const player=createPoseAtlasPlayer(dest,{registry,load:async()=>sheet});
  try{const ok=await player.play(2,1,'wave');const index=player.seek(250);const pixel=Array.from(dest.getContext('2d').getImageData(32,32,1,1).data);const mismatch=await player.play(2,0,'wave');return {ok,index,pixel,mismatch,hidden:dest.hidden};}
  finally{player.destroy();dest.remove();}
 });
 assert.deepEqual(atlasCheck,{ok:true,index:1,pixel:[0,255,0,255],mismatch:false,hidden:true});
 console.log('CHARACTER_FULL_FRAME_ATLAS_PLAYER_OK',profile);
 // The generated athlete pack remains isolated from production until visual acceptance.
 const trackNames=['wave','flex','water','clap','trophy','squat','pushup','warmup','jump','stretch','thumb','victory','surprise','ponder'];
 const fullFrameTracks=Object.fromEntries(trackNames.map(name=>[name,{width:['pushup','warmup'].includes(name)?400:['thumb','victory','surprise','ponder'].includes(name)?320:256,height:400,...(['wave','flex'].includes(name)?{cols:3,rows:2,frames:6,fps:5}:{cols:2,rows:2,frames:4,fps:name==='jump'?5:['stretch','ponder'].includes(name)?3:4})}]));
 for(const name of trackNames){
  const pilot=await readFile(new URL('./character-athlete-'+name+'-v2.webp',import.meta.url));
  await page.route('**/character/poses/h2-o1-'+name+'.webp',route=>route.fulfill({contentType:'image/webp',body:pilot}));
 }
 const pilotFrames=await page.evaluate(async(fullFrameTracks)=>{
  const {createPoseAtlasPlayer}=await import('/character/pose-atlas.js?v=32');
  const dest=document.createElement('canvas');dest.hidden=true;document.body.append(dest);
  const registry={'2:1':Object.fromEntries(Object.entries(fullFrameTracks).map(([name,meta])=>[name,{approved:true,src:'/character/poses/h2-o1-'+name+'.webp',width:256,height:400,...meta}]))};
  const player=createPoseAtlasPlayer(dest,{registry});
  try{
   const frames={};
   for(const [name,meta] of Object.entries(fullFrameTracks)){
    if(!await player.play(2,1,name))throw Error('Pilot atlas failed to load '+name);
    frames[name]=[];
    for(let i=0;i<meta.frames;i++){
     if(player.seek(Math.ceil(i*1000/meta.fps))!==i)throw Error('Pilot frame sequence '+name);
     const {width,height}=meta; if(dest.width!==width||dest.height!==height)throw Error('Incorrect canvas dimensions '+name);
     const data=dest.getContext('2d').getImageData(0,0,width,height).data;
     let count=0,x0=width,x1=-1,y0=height,y1=-1;
     for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(data[(y*width+x)*4+3]>16){count++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
     if(count<10000||x0<3||x1>width-4||y0<3||y1>height-3)throw Error('Transparent whole-body bounds '+name+'/'+i);
     frames[name].push(dest.toDataURL('image/png'));
    }
   }
   if(await player.play(2,0,'flex')||!dest.hidden)throw Error('Wrong outfit must not use pilot');
   return frames;
  }finally{player.destroy();dest.remove();}
 },fullFrameTracks);
 for(const name of trackNames){
  await page.unroute('**/character/poses/h2-o1-'+name+'.webp');
  assert.equal(new Set(pilotFrames[name]).size,fullFrameTracks[name].frames,'Distinct full frames: '+name);
  for(let i=0;i<fullFrameTracks[name].frames;i++)await writeFile(qaDir+'/athlete-'+name+'-'+i+'.png',Buffer.from(pilotFrames[name][i].split(',')[1],'base64'));
 }
 console.log('CHARACTER_ACTUAL_PILOT_ATLAS_OK',profile,'14 tracks / 60 frames');
 // Actual branch art, not intercepted by a synthetic or old test fixture.
 const candidateHeroes=[{hero:2,pack:'fixed',output:'core'},{hero:0,pack:'classic',output:'classic'},{hero:1,pack:'comic',output:'comic'}];
 const coreNames=['walk','wave','thumb','victory'];
 const wristMovies=[];
 const armMovies=[];
 const fullArmMovies=[],bridgeMovies=[];
 for(const {hero,pack,output} of candidateHeroes){
  {
   const frames=await page.evaluate(async({hero,names})=>{
    const {createPoseAtlasPlayer,lookupPoseTrack}=await import('/character/pose-atlas.js?v=32');
    const {mountSprite}=await import('/character/renderer.js?v=42');
    const dest=document.createElement('canvas');document.body.append(dest);
    const {poseAtlases,walkGroundContacts,neutralRegistration}=await import('/character/pose-atlas-manifest.js?v=9');
    const registry={[hero+':0']:poseAtlases[hero+':0']};
    const player=createPoseAtlasPlayer(dest,{registry});
    try{
     const output={},masks={},walkMetrics=[];
     const small=document.createElement('canvas');small.width=112;small.height=140;const smallCtx=small.getContext('2d',{willReadFrequently:true});
     function silhouette(){smallCtx.clearRect(0,0,112,140);smallCtx.drawImage(dest,0,0,112,140);const data=smallCtx.getImageData(0,0,112,140).data;return Array.from({length:112*140},(_,i)=>data[4*i+3]>64);}
     function difference(a,b){let union=0,diff=0;for(let i=0;i<a.length;i++){union+=a[i]||b[i]?1:0;diff+=a[i]!==b[i]?1:0;}return diff/Math.max(1,union);}
     for(const name of names){
      if(!lookupPoseTrack(hero,0,name))throw Error('Pilot art missing in default manifest');
      if(!await player.play(hero,0,name))throw Error('Candidate load '+hero+'/'+name);
      player.setDirection('left');if(dest.dataset.mirror!==String(name==='walk'))throw Error('Direction/mirroring '+name);player.setDirection('right');if(dest.dataset.mirror!=='false')throw Error('Right-facing sprite '+name);
      const times=name==='wave'?[0,100,400,1800,200,300,500,600]:name==='walk'?[0,400,600,1200,200]:name==='thumb'?[0,250,500,1750]:[0,200,400,1600];
      output[name]=[];masks[name]=[];
      for(let i=0;i<times.length;i++){
       if(player.seek(times[i])!==i)throw Error('Core frame order '+name);
       const data=dest.getContext('2d').getImageData(0,0,320,400).data;let count=0,x0=320,x1=-1,y0=400,y1=-1;
       for(let y=0;y<400;y++)for(let x=0;x<320;x++)if(data[(y*320+x)*4+3]>16){count++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
       if(count<10000||x0<3||x1>316||y0<3||y1>397)throw Error('Core silhouette '+hero+'/'+name+'/'+i);
       output[name].push(dest.toDataURL('image/png'));masks[name].push(silhouette());
       if(name==='walk'){const head=[];let footMin=320,footMax=-1;for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(data[(y*320+x)*4+3]>64){if(y<y0+48)head.push(x);if(y>=y1-45){footMin=Math.min(footMin,x);footMax=Math.max(footMax,x);}}head.sort((a,b)=>a-b);// Re-measure sole positions from the actual registered pixel data.
        let floor=-1;for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(data[(y*320+x)*4+3]>64)floor=y;
        const groups=[];let group=[];
        for(let x=0;x<320;x++){
         let occupied=false;for(let y=floor-12;y<=floor;y++)if(data[(y*320+x)*4+3]>64){occupied=true;break;}
         if(!occupied)continue;
         if(group.length&&x-group[group.length-1]>5){if(group.length>3)groups.push(group);group=[];}
         group.push(x);
        }
        if(group.length>3)groups.push(group);
        const mid=g=>(g[0]+g[g.length-1])/2;
        const contacts=[0,1,3].includes(i)?[mid(groups[0]),mid(groups[groups.length-1])]:[mid(groups.reduce((a,b)=>a.length>b.length?a:b))];
        if(contacts.some((value,j)=>Math.abs(value-walkGroundContacts[hero][i][j])>3)||contacts.length!==walkGroundContacts[hero][i].length)throw Error('Ground contact calibration stale '+hero+'/'+i+' '+JSON.stringify(contacts));
        walkMetrics.push({head:head[Math.floor(head.length/2)],footSpan:footMax-footMin,contacts});}
      }
      if(player.seek(name==='walk'?1600:4000)!==(name==='walk'?0:3))throw Error('Wrong loop/hold '+name);
     }
     if(Math.max(...walkMetrics.map(x=>x.head))-Math.min(...walkMetrics.map(x=>x.head))>5)throw Error('Walk head registration drift '+JSON.stringify(walkMetrics));
     for(const i of [0,1,3])if(walkMetrics[i].footSpan<Math.max(walkMetrics[2].footSpan,walkMetrics[4].footSpan)*1.35)throw Error('Passing pose not distinguishable from contact '+JSON.stringify(walkMetrics));
     // Inspect the new intermediate frames on actual offset-corrected art.
     // Keep the candidate isolated from the calibrated travel player.
     const {gaitPilotPose,gaitBodyCandidate,gaitBodyRegions}=await import('/character/gait-pilot.js');
     const gaitSources=[];
     for(const t of [0,400,600,1200,200]){
      if(!await player.play(hero,0,'walk'))throw Error('Gait reference unavailable');
      player.seek(t);gaitSources.push(dest.getContext('2d').getImageData(0,0,320,400).data);
     }
     const gc=document.createElement('canvas');gc.width=320;gc.height=400;
     const gctx=gc.getContext('2d',{willReadFrequently:true}),gaitSheet=document.createElement('canvas');
     gaitSheet.width=320*8;gaitSheet.height=400*2;
     const gsc=gaitSheet.getContext('2d'),gaitDistinct=new Set(),gaitMetrics=[],gaitFrames=[];
     for(let i=0;i<17;i++){
      const p=gaitPilotPose(i*100),source=gaitSources[p.frame];
      const pixels=gaitBodyCandidate(source,320,400,hero,p.dx,p.dy);
      let changed=0,sourceAlpha=0,alphaCount=0;
      for(let k=0;k<pixels.length;k+=4){
       let diff=false;for(let c=0;c<4;c++)if(pixels[k+c]!==source[k+c])diff=true;
       if(diff&&Math.floor(k/4/320)>=gaitBodyRegions[hero].anchor)throw Error('Gait pilot moved locked foot pixels');
       if(diff)changed++;alphaCount+=pixels[k+3]>64?1:0;sourceAlpha+=source[k+3]>64?1:0;
      }
      if(i%2===0?changed!==0:changed<20)throw Error('Gait pilot phase mismatch');
      if(Math.abs(alphaCount-sourceAlpha)>sourceAlpha*.03)throw Error('Gait pilot silhouette drift');
      gctx.putImageData(new ImageData(pixels,320,400),0,0);
      const png=gc.toDataURL('image/png');gaitDistinct.add(png);gaitFrames.push(png);
      if(i<16){const x=(i%8)*320,y=Math.floor(i/8)*400;gsc.fillStyle='#eeeeee';gsc.fillRect(x,y,320,400);gsc.drawImage(gc,x,y);}
      gaitMetrics.push({ms:i*100,...p,changed,alphaCount,sourceAlpha});
     }
     if(gaitDistinct.size!==10||gaitFrames[0]!==gaitFrames[8]||gaitFrames[0]!==gaitFrames[16])throw Error('Gait pilot contact cycle mismatch');
     output.gait={png:gaitSheet.toDataURL('image/png'),metrics:gaitMetrics,frames:gaitFrames};
     const {gaitSwingPose,gaitSwingCandidate,swingRegions,swingWeight}=await import('/character/gait-swing-pilot.js');
     const swingSheet=document.createElement('canvas');swingSheet.width=320*4;swingSheet.height=400*2;
     const sctx=swingSheet.getContext('2d'),swingFrames=[],swingMetrics=[];let swingCol=0;
     for(let i=0;i<17;i++){
      const p=gaitSwingPose(i*100),source=gaitSources[p.frame];
      const body=gaitBodyCandidate(source,320,400,hero,p.dx,p.dy),pixels=gaitSwingCandidate(source,320,400,hero,p);
      const r=swingRegions[hero][p.frame];let changed=0,alphaCount=0,sourceAlpha=0;
      for(let y=0;y<400;y++)for(let x=0;x<320;x++){
       const k=(y*320+x)*4;let diff=false;
       for(let c=0;c<4;c++)if(pixels[k+c]!==body[k+c])diff=true;
       if(diff&&(!p.swing||!swingWeight(r,x,y)))throw Error('Swing altered protected leg/body pixels');
       if(diff)changed++;alphaCount+=pixels[k+3]>64?1:0;sourceAlpha+=body[k+3]>64?1:0;
       if(y>=375)for(let c=0;c<4;c++)if(pixels[k+c]!==source[k+c])throw Error('Swing changed ground-contact band');
      }
      if(p.swing?changed<20:changed!==0)throw Error('Swing intermediate missing');
      if(Math.abs(alphaCount-sourceAlpha)>sourceAlpha*.02)throw Error('Swing silhouette drift '+hero+'/'+p.frame+'/'+p.swing+' '+JSON.stringify({alphaCount,sourceAlpha,percent:100*(alphaCount-sourceAlpha)/sourceAlpha}));
      if(p.swing){
       gctx.putImageData(new ImageData(body,320,400),0,0);
       sctx.fillStyle='#eeeeee';sctx.fillRect(swingCol*320,0,320,800);sctx.drawImage(gc,swingCol*320,0);
       gctx.putImageData(new ImageData(pixels,320,400),0,0);sctx.drawImage(gc,swingCol*320,400);swingCol++;
      }else gctx.putImageData(new ImageData(pixels,320,400),0,0);
      swingFrames.push(gc.toDataURL('image/png'));swingMetrics.push({ms:i*100,...p,changed,alphaCount,sourceAlpha});
     }
     if(swingCol!==4||swingFrames[0]!==gaitFrames[0]||swingFrames[16]!==gaitFrames[16])throw Error('Swing cycle endpoints');
     output.swing={png:swingSheet.toDataURL('image/png'),metrics:swingMetrics,frames:swingFrames};

     // Build an isolated complete atlas, verify every cell against reviewed
     // swing frames; preserve contact times and never apply offsets twice.
     const {buildGaitAtlas,gaitAtlasPlan}=await import('/character/gait-atlas-pilot.js');
     const gaitTrack=lookupPoseTrack(hero,0,'walk',registry),gaitImg=new Image();
     await new Promise((ok,fail)=>{gaitImg.onload=ok;gaitImg.onerror=fail;gaitImg.src=gaitTrack.src;});
     const builtGait=buildGaitAtlas(gaitImg,gaitTrack,hero),planGait=gaitAtlasPlan();
     if(!builtGait||builtGait.track.frames!==10||builtGait.track.fps!==10||builtGait.track.sequence.length!==16||builtGait.track.offsetsX.some(x=>x!==0))throw Error('Gait atlas metadata');
     const gaitCompare=document.createElement('canvas');gaitCompare.width=320;gaitCompare.height=400;
     const gaitCompareCtx=gaitCompare.getContext('2d',{willReadFrequently:true});
     const {compareVisibleFrame:compareGait,equivalentVisibleFrame:equivalentGait}=await import('/character/frame-compare.js');
     const distinctGait=new Set();
     for(let i=0;i<16;i++){
      const n=planGait.sequence[i];
      gaitCompareCtx.clearRect(0,0,320,400);
      gaitCompareCtx.drawImage(builtGait.sheet,n%4*320,Math.floor(n/4)*400,320,400,0,0,320,400);
      distinctGait.add(gaitCompare.toDataURL());
      const p=planGait.poses[n],expectedGait=gaitSwingCandidate(gaitSources[p.frame],320,400,hero,p);
      gctx.putImageData(new ImageData(expectedGait,320,400),0,0);
      const m=compareGait(gaitCompareCtx.getImageData(0,0,320,400).data,gctx.getImageData(0,0,320,400).data);
      if(!equivalentGait(m))throw Error('Gait atlas differs '+hero+'/'+i+' '+JSON.stringify(m));
     }
     if(distinctGait.size!==10)throw Error('Gait atlas distinct poses');
     // Verify the real opt-in player against the exact reference frames,
     // including the arrival/departure boundary and external travel clock.
     const liveGaitCanvas=document.createElement('canvas');document.body.append(liveGaitCanvas);
     const liveGait=createPoseAtlasPlayer(liveGaitCanvas,{gaitPilot:true});
     try{
      if(!await liveGait.prepare(hero,0,'walk')||!await liveGait.play(hero,0,'walk',{segmentMs:800,rate:.8,externalClock:true})||liveGaitCanvas.dataset.gaitVariant!=='swing'||liveGaitCanvas.dataset.clock!=='travel')throw Error('Gait opt-in unavailable');
      const checkGait=(ms)=>{
       const n=planGait.sequence[Math.floor(ms/100)%16],p=planGait.poses[n];
       gctx.putImageData(new ImageData(gaitSwingCandidate(gaitSources[p.frame],320,400,hero,p),320,400),0,0);
       const m=compareGait(liveGaitCanvas.getContext('2d').getImageData(0,0,320,400).data,gctx.getImageData(0,0,320,400).data);
       if(!equivalentGait(m))throw Error('Live gait differs '+hero+'/'+ms+' '+JSON.stringify(m));
      };
      checkGait(0);const stationary=liveGaitCanvas.toDataURL();await new Promise(r=>setTimeout(r,150));
      if(stationary!==liveGaitCanvas.toDataURL())throw Error('External gait clock advanced on its own');
      for(const ms of [100,200,300,400,500,600,700,800]){liveGait.syncTravel(ms/.8);checkGait(ms);}
      liveGait.syncTravel(2000);checkGait(800);
      if(!await liveGait.play(hero,0,'walk',{startMs:800,segmentMs:800,externalClock:true}))throw Error('Gait departure failed');
      for(const ms of [800,900,1000,1100,1200,1300,1400,1500,1600]){liveGait.syncTravel(ms-800);checkGait(ms);}
      liveGait.setDirection('left');if(liveGaitCanvas.dataset.mirror!=='true')throw Error('Gait mirror lost');
      if(!await liveGait.play(hero,0,'thumb')||liveGaitCanvas.dataset.gaitVariant!=='original')throw Error('Gait leaked into gesture');
     }finally{liveGait.destroy();liveGaitCanvas.remove();}



     if(!await player.play(hero,0,'walk',{startMs:800,rate:.8}))throw Error('Walk variant start');
     if(player.seek(1200)!==3||player.seek(1400)!==2)throw Error('Departure variant phase order');
     // External clock: no independent advancing animation, even if an entire
     // frame interval elapses while the Web Animations clock is stationary.
     if(!await player.play(hero,0,'walk',{segmentMs:800,rate:.8,externalClock:true}))throw Error('External clock failed');
     if(dest.dataset.clock!=='travel'||dest.dataset.frame!=='0')throw Error('Incorrect clock start');
     const externalStart=dest.toDataURL();await new Promise(resolve=>setTimeout(resolve,300));
     if(dest.toDataURL()!==externalStart)throw Error('External track advanced independently');
     for(const [elapsed,expected] of [[251,4],[501,1],[751,2],[999,2],[1000,0],[1600,0]]){
      if(player.syncTravel(elapsed)!==expected||Number(dest.dataset.frame)!==expected)throw Error('Shared clock frame mismatch '+hero+'/'+elapsed);
     }
     if(!await player.play(hero,0,'walk',{startMs:800,segmentMs:800,rate:.8,externalClock:true}))throw Error('Departure clock failed');
     for(const [elapsed,expected] of [[0,0],[251,4],[501,3],[999,2],[1000,0],[2000,0]]){
      if(player.syncTravel(elapsed)!==expected)throw Error('Departure landing frame mismatch '+hero+'/'+elapsed);
     }
     if(dest.toDataURL()!==output.walk[0])throw Error('Departure endpoint not held');
     if(!await player.play(hero,0,'wave')||player.syncTravel(100)!==null||dest.dataset.clock!=='internal')throw Error('External clock leaked into gesture');
     // The final measured displacement ends on the contact pose. Hold that
     // exact image at the endpoint without starting another step.
     if(!await player.play(hero,0,'walk',{segmentMs:800,rate:1.3}))throw Error('Bounded walk failed');
     await new Promise(resolve=>setTimeout(resolve,900));
     if(dest.dataset.frame!=='0'||dest.dataset.segmentEnd!=='800')throw Error('Walking did not land on calibrated contact');
     const terminal=dest.toDataURL();if(terminal!==output.walk[0])throw Error('Terminal landing image differs from contact');await new Promise(resolve=>setTimeout(resolve,120));
     if(dest.toDataURL()!==terminal)throw Error('Terminal walking pose not held');
     if(!await player.play(hero,0,'wave',{keepVisible:true})||dest.hidden)throw Error('Walking-to-front turn failed');
     if(dest.dataset.segmentEnd!==undefined)throw Error('Traversal bound leaked to gesture');
     await new Promise(resolve=>setTimeout(resolve,250));
     if(dest.dataset.handoff!==undefined)throw Error('Turn opacity did not settle');

     // Inspect actual canvas output, not only manifest frame numbers.
     for(const [name,checks] of [['thumb',[[1000,2],[1500,1],[1750,3]]],['victory',[[400,2],[700,1],[900,2],[1400,1],[1600,3]]]]){
      if(!await player.play(hero,0,name))throw Error('Missing expressive gesture '+name);
      for(const [time,index] of checks){
       if(player.seek(time)!==index||dest.toDataURL('image/png')!==output[name][index])throw Error('Expressive gesture phase '+hero+'/'+name+'/'+time);
      }
     }
     if(difference(masks.wave[4],masks.wave[7])<.025)throw Error('Wrist swing not visible at mobile display size');
     for(const name of names)if(difference(masks[name][0],masks[name][2])<.15)throw Error('Gesture too small at mobile display size '+name);
     for(const [a,b] of [['wave','thumb'],['wave','victory'],['thumb','victory']])if(difference(masks[a][2],masks[b][2])<.15)throw Error('Gesture silhouettes too similar '+a+'/'+b);
     if(await player.play((hero+1)%3,0,'wave')||!dest.hidden)throw Error('Candidate leaked to another hero');
     if(await player.play(hero,1,'wave')||!dest.hidden)throw Error('Candidate leaked to another outfit');
     const {cleanIsolatedMatte}=await import('/character/pose-atlas.js?v=32');
     // Pilot only: seven new locally interpolated raised-wrist positions,
     // with unchanged pixels everywhere outside the per-hero wrist region.
     const {wristCandidate,wristAngles,wristRegions}=await import('/character/wrist-pilot.js');
     if(!await player.play(hero,0,'wave')||player.seek(400)!==2)throw Error('Missing wrist reference');
     const wristCtx=dest.getContext('2d'),original=wristCtx.getImageData(0,0,320,400),region=wristRegions[hero];
     const hand=document.createElement('canvas');hand.width=320;hand.height=400;
     const hc=hand.getContext('2d'),comparison=document.createElement('canvas');comparison.width=320*7;comparison.height=400*2;
     const cc=comparison.getContext('2d'),distinct=new Set(),metrics=[];
     for(let j=0;j<wristAngles.length;j++){
      const data=wristCandidate(original.data,320,400,hero,wristAngles[j]);
      let changed=0,alphaCount=0,sourceAlpha=0;
      for(let y=0;y<400;y++)for(let x=0;x<320;x++){
       const i=(y*320+x)*4,inside=x>=region.left&&x<region.right&&y>=region.top&&y<region.bottom;
       let diff=false;for(let k=0;k<4;k++)if(data[i+k]!==original.data[i+k])diff=true;
       if(diff&&!inside)throw Error('Wrist pilot changed body or face');
       if(diff)changed++;if(inside){alphaCount+=data[i+3]>64?1:0;sourceAlpha+=original.data[i+3]>64?1:0;}
      }
      if(wristAngles[j]===0?changed!==0:changed<20)throw Error('Wrist intermediate did not move');
      if(Math.abs(alphaCount-sourceAlpha)>sourceAlpha*.15)throw Error('Wrist silhouette area drift');
      hc.putImageData(new ImageData(data,320,400),0,0);distinct.add(hand.toDataURL());
      for(const [row,bg] of [[0,'#ffffff'],[1,'#171717']]){
       cc.fillStyle=bg;cc.fillRect(j*320,row*400,320,400);cc.drawImage(hand,j*320,row*400);
      }
      metrics.push({angle:wristAngles[j],changed,alphaCount,sourceAlpha});
     }
     if(distinct.size!==7)throw Error('Wrist pilot duplicate positions');
     output.wrist={png:comparison.toDataURL('image/png'),metrics};
     const {wristPreviewPose}=await import('/character/wrist-pilot.js');
     const before=[],after=[],candidateCache=new Map();
     for(let t=0;t<=1800;t+=50){
      player.seek(t);before.push(dest.toDataURL('image/png'));
      const pose=wristPreviewPose(t);
      if(pose.frame!==2){after.push(output.wave[pose.frame]);continue;}
      if(!candidateCache.has(pose.angle)){
       hc.putImageData(new ImageData(wristCandidate(original.data,320,400,hero,pose.angle),320,400),0,0);
       candidateCache.set(pose.angle,hand.toDataURL('image/png'));
      }
      after.push(candidateCache.get(pose.angle));
     }
     if(new Set(after).size<12||after.length!==37||after[0]!==before[0]||after[36]!==before[36])throw Error('Wrist motion preview endpoints or variety');
     output.wristMovie={before,after};
     // Elbow candidate uses the same untouched raised-hand reference. Keep it
     // separate from the live wrist animation until visual acceptance.
     const {elbowCandidate,elbowRegions,elbowAngles}=await import('/character/elbow-pilot.js');
     const er=elbowRegions[hero],elbowSheet=document.createElement('canvas');
     elbowSheet.width=320*7;elbowSheet.height=400*2;
     const ec=elbowSheet.getContext('2d'),elbowDistinct=new Set(),elbowMetrics=[];
     for(let j=0;j<elbowAngles.length;j++){
      const pixels=elbowCandidate(original.data,320,400,hero,elbowAngles[j]);
      let changed=0,alphaCount=0,sourceAlpha=0;
      for(let y=0;y<400;y++)for(let x=0;x<320;x++){
       const i=(y*320+x)*4,inside=x>=er.left&&x<er.right&&y>=er.top&&y<er.bottom;
       let diff=false;for(let k=0;k<4;k++)if(pixels[i+k]!==original.data[i+k])diff=true;
       if(diff&&!inside)throw Error('Elbow pilot changed protected pixels');
       if(diff)changed++;alphaCount+=pixels[i+3]>64?1:0;sourceAlpha+=original.data[i+3]>64?1:0;
      }
      if(elbowAngles[j]===0?changed!==0:changed<20)throw Error('Elbow pilot motion missing');
      if(Math.abs(alphaCount-sourceAlpha)>sourceAlpha*.02)throw Error('Elbow silhouette drift');
      hc.putImageData(new ImageData(pixels,320,400),0,0);elbowDistinct.add(hand.toDataURL());
      for(const [row,bg] of [[0,'#ffffff'],[1,'#171717']]){
       ec.fillStyle=bg;ec.fillRect(j*320,row*400,320,400);ec.drawImage(hand,j*320,row*400);
      }
      elbowMetrics.push({angle:elbowAngles[j],changed,alphaCount,sourceAlpha});
     }
     if(elbowDistinct.size!==7)throw Error('Elbow pilot duplicate positions');
     output.elbow={png:elbowSheet.toDataURL('image/png'),metrics:elbowMetrics};
     // Separate shoulder candidate; do not activate it in the runtime.
     const {shoulderCandidate,shoulderRegions,shoulderAngles}=await import('/character/shoulder-pilot.js');
     const sr=shoulderRegions[hero],shoulderSheet=document.createElement('canvas');
     shoulderSheet.width=320*7;shoulderSheet.height=400*2;
     const shc=shoulderSheet.getContext('2d'),shoulderDistinct=new Set(),shoulderMetrics=[];
     for(let j=0;j<shoulderAngles.length;j++){
      const pixels=shoulderCandidate(original.data,320,400,hero,shoulderAngles[j]);
      let changed=0,alphaCount=0,sourceAlpha=0;
      for(let y=0;y<400;y++)for(let x=0;x<320;x++){
       const i=(y*320+x)*4,inside=x>=sr.left&&x<sr.right&&y>=sr.top&&y<sr.bottom;
       let diff=false;for(let k=0;k<4;k++)if(pixels[i+k]!==original.data[i+k])diff=true;
       if(diff&&!inside)throw Error('Shoulder pilot changed protected pixels');
       if(diff)changed++;alphaCount+=pixels[i+3]>64?1:0;sourceAlpha+=original.data[i+3]>64?1:0;
      }
      if(shoulderAngles[j]===0?changed!==0:changed<20)throw Error('Shoulder pilot motion missing');
      if(Math.abs(alphaCount-sourceAlpha)>sourceAlpha*.03)throw Error('Shoulder silhouette drift');
      hc.putImageData(new ImageData(pixels,320,400),0,0);shoulderDistinct.add(hand.toDataURL());
      for(const [row,bg] of [[0,'#ffffff'],[1,'#171717']]){
       shc.fillStyle=bg;shc.fillRect(j*320,row*400,320,400);shc.drawImage(hand,j*320,row*400);
      }
      shoulderMetrics.push({angle:shoulderAngles[j],changed,alphaCount,sourceAlpha});
     }
     if(shoulderDistinct.size!==7)throw Error('Shoulder pilot duplicate positions');
     output.shoulder={png:shoulderSheet.toDataURL('image/png'),metrics:shoulderMetrics};
     const {armCandidate,armRegion,armPreviewPose}=await import('/character/arm-pilot.js');
     const ar=armRegion(hero),armCache=new Map(),armPixelCache=new Map(),armExpected=[],armAfter=[],armMetrics=[];
     for(let t=0;t<=1800;t+=50){
      const p=armPreviewPose(t);
      if(p.frame!==2){armAfter.push(output.wave[p.frame]);armExpected.push(null);continue;}
      const key=p.elbow+':'+p.wrist;
      if(!armCache.has(key)){
       const pixels=armCandidate(original.data,320,400,hero,p.elbow,p.wrist);
       let changed=0,alphaCount=0,sourceAlpha=0;
       for(let y=0;y<400;y++)for(let x=0;x<320;x++){
        const i=(y*320+x)*4,inside=x>=ar.left&&x<ar.right&&y>=ar.top&&y<ar.bottom;
        let diff=false;for(let k=0;k<4;k++)if(pixels[i+k]!==original.data[i+k])diff=true;
        if(diff&&!inside)throw Error('Arm pilot changed protected pixels');
        if(diff)changed++;alphaCount+=pixels[i+3]>64?1:0;sourceAlpha+=original.data[i+3]>64?1:0;
       }
       if(p.elbow===0&&p.wrist===0?changed!==0:changed<20)throw Error('Arm pilot motion missing');
       if(Math.abs(alphaCount-sourceAlpha)>sourceAlpha*.03)throw Error('Arm silhouette drift');
       hc.putImageData(new ImageData(pixels,320,400),0,0);
       armCache.set(key,hand.toDataURL('image/png'));
       armPixelCache.set(key,hc.getImageData(0,0,320,400).data);
       armMetrics.push({elbow:p.elbow,wrist:p.wrist,changed,alphaCount,sourceAlpha});
      }
      armAfter.push(armCache.get(key));armExpected.push(armPixelCache.get(key));
     }
     if(armAfter.length!==37||new Set(armAfter).size<12||armAfter[0]!==before[0]||armAfter[36]!==before[36])throw Error('Arm pilot endpoints or motion variety');
     output.armMovie={before,after:armAfter,metrics:armMetrics};
     const {fullArmCandidate,fullArmRegion,fullArmPreviewPose}=await import('/character/full-arm-pilot.js');
     const fr=fullArmRegion(hero),fullCache=new Map(),fullPixelCache=new Map(),fullExpected=[],fullAfter=[],fullMetrics=[];
     for(let t=0;t<=1800;t+=50){
      const p=fullArmPreviewPose(t);
      if(p.frame!==2){fullAfter.push(output.wave[p.frame]);fullExpected.push(null);continue;}
      const key=p.shoulder+':'+p.elbow+':'+p.wrist;
      if(!fullCache.has(key)){
       const pixels=fullArmCandidate(original.data,320,400,hero,p.shoulder,p.elbow,p.wrist);
       let changed=0,alphaCount=0,sourceAlpha=0;
       for(let y=0;y<400;y++)for(let x=0;x<320;x++){
        const i=(y*320+x)*4,inside=x>=fr.left&&x<fr.right&&y>=fr.top&&y<fr.bottom;
        let diff=false;for(let k=0;k<4;k++)if(pixels[i+k]!==original.data[i+k])diff=true;
        if(diff&&!inside)throw Error('Full arm changed protected pixels');
        if(diff)changed++;alphaCount+=pixels[i+3]>64?1:0;sourceAlpha+=original.data[i+3]>64?1:0;
       }
       if(p.shoulder===0&&p.elbow===0&&p.wrist===0?changed!==0:changed<20)throw Error('Full arm motion missing');
       if(Math.abs(alphaCount-sourceAlpha)>sourceAlpha*.03)throw Error('Full arm silhouette drift');
       hc.putImageData(new ImageData(pixels,320,400),0,0);
       fullCache.set(key,hand.toDataURL('image/png'));fullPixelCache.set(key,hc.getImageData(0,0,320,400).data);
       fullMetrics.push({...p,changed,alphaCount,sourceAlpha});
      }
      fullAfter.push(fullCache.get(key));fullExpected.push(fullPixelCache.get(key));
     }
     if(fullAfter.length!==37||new Set(fullAfter).size!==19||fullAfter[0]!==before[0]||fullAfter[36]!==before[36])throw Error('Full arm endpoints or variety');
     if(fullAfter.every((png,i)=>png===armAfter[i]))throw Error('Shoulder contribution missing');
     output.fullArmMovie={before:armAfter,after:fullAfter,metrics:fullMetrics};
     // Experimental bridge: use the original raised-arm texture, displaced
     // towards the preparation pose around the shoulder attachment.
     // No crossfade, no changes to the face/body outside the arm region.
     const {landmarkBridge}=await import('/character/full-arm-pilot.js');
     const bridgePixels=landmarkBridge(original.data,320,400,hero);
     if(!bridgePixels)throw Error('Bridge candidate unavailable');
     hc.putImageData(new ImageData(bridgePixels,320,400),0,0);
     const bridgePNG=hand.toDataURL('image/png');
     const {waveBridgePlan}=await import('/character/full-arm-pilot.js');
     const bridgePlan=waveBridgePlan();if(!bridgePlan)throw Error('Bridge timing unavailable');
     const bridgeAfter=fullAfter.map((png,i)=>bridgePlan.keys[bridgePlan.sequence[i]]==='bridge'?bridgePNG:png);
     const bridgeSheet=document.createElement('canvas');bridgeSheet.width=320*3;bridgeSheet.height=400*2;
     const bridgeContext=bridgeSheet.getContext('2d');
     const bridgePrepImage=new Image();bridgePrepImage.src=output.wave[1];await bridgePrepImage.decode();
     const bridgeRaisedImage=new Image();bridgeRaisedImage.src=output.wave[2];await bridgeRaisedImage.decode();
     for(const [row,bg] of [[0,'#ffffff'],[1,'#171717']]){
      bridgeContext.fillStyle=bg;bridgeContext.fillRect(0,row*400,960,400);
      bridgeContext.drawImage(bridgePrepImage,0,row*400);bridgeContext.drawImage(hand,320,row*400);bridgeContext.drawImage(bridgeRaisedImage,640,row*400);
     }
     output.waveBridge={png:bridgeSheet.toDataURL('image/png'),before:fullAfter,after:bridgeAfter};
     const bridgeLiveCanvas=document.createElement('canvas');document.body.append(bridgeLiveCanvas);
     const bridgeLive=createPoseAtlasPlayer(bridgeLiveCanvas,{wavePilot:'landmark'});
     try{
      if(!await bridgeLive.play(hero,0,'wave')||bridgeLiveCanvas.dataset.waveVariant!=='landmark')throw Error('Landmark runtime unavailable');
      const uniqueBridge=new Set();
      const bridgeRefCanvas=document.createElement('canvas');bridgeRefCanvas.width=320;bridgeRefCanvas.height=400;
      const bridgeRefCtx=bridgeRefCanvas.getContext('2d',{willReadFrequently:true});
      const {compareVisibleFrame:compareBridge,equivalentVisibleFrame:equivalentBridge}=await import('/character/frame-compare.js');
      for(let t=0;t<=1800;t+=50){
       const expectedImage=new Image();expectedImage.src=bridgeAfter[t/50];await expectedImage.decode();
       bridgeRefCtx.clearRect(0,0,320,400);bridgeRefCtx.drawImage(expectedImage,0,0);
       bridgeLive.seek(t);uniqueBridge.add(bridgeLiveCanvas.toDataURL('image/png'));
       const m=compareBridge(bridgeLiveCanvas.getContext('2d').getImageData(0,0,320,400).data,bridgeRefCtx.getImageData(0,0,320,400).data);
       if(!equivalentBridge(m))throw Error('Landmark runtime visible mismatch '+hero+'/'+t+' '+JSON.stringify(m));
      }
      if(uniqueBridge.size!==20)throw Error('Landmark frame count '+uniqueBridge.size);
     }finally{bridgeLive.destroy();bridgeLiveCanvas.remove();}


     const liveCanvas=document.createElement('canvas');document.body.append(liveCanvas);
     const live=createPoseAtlasPlayer(liveCanvas,{wavePilot:true});
     try{
      if(!await live.prepare(hero,0,'wave')||!await live.play(hero,0,'wave')||liveCanvas.dataset.wavePilot!=='true')throw Error('Live wrist candidate unavailable');
      const unique=new Set(),liveFrames=[];for(let t=0;t<=1800;t+=50){live.seek(t);const png=liveCanvas.toDataURL();unique.add(png);liveFrames.push(png);if((t===0||t===1800)&&png!==before[t/50])throw Error('Live wrist endpoints changed');}
      if(liveFrames.every((png,i)=>png===armAfter[i]))throw Error('Arm candidate identical to live wrist animation');
      output.armMovie.before=liveFrames;
      if(unique.size!==12)throw Error('Live wrist expected 12 distinct images, got '+unique.size);
      if(!await live.play(hero,0,'thumb')||liveCanvas.dataset.wavePilot!=='false')throw Error('Wrist pilot leaked into other gesture');
     }finally{live.destroy();liveCanvas.remove();}
     const armCanvas=document.createElement('canvas');document.body.append(armCanvas);
     const integratedArm=createPoseAtlasPlayer(armCanvas,{wavePilot:'arm'});
     try{
      if(!await integratedArm.prepare(hero,0,'wave')||!await integratedArm.play(hero,0,'wave')||armCanvas.dataset.waveVariant!=='arm')throw Error('Integrated arm candidate unavailable');
      const unique=new Set();
      const {compareVisibleFrame,equivalentVisibleFrame}=await import('/character/frame-compare.js');
      const comparisons=[];
      for(let t=0;t<=1800;t+=50){
       integratedArm.seek(t);const png=armCanvas.toDataURL();unique.add(png);
       const expected=armExpected[t/50];
       if(!expected){if(png!==armAfter[t/50])throw Error('Original arm endpoint changed '+hero+'/'+t);continue;}
       const actual=armCanvas.getContext('2d').getImageData(0,0,320,400).data;
       const metrics=compareVisibleFrame(actual,expected);comparisons.push({t,...metrics});
       if(!equivalentVisibleFrame(metrics))throw Error('Integrated arm visible pixels differ '+hero+'/'+t+' '+JSON.stringify(metrics));
      }
      output.armMovie.comparisons=comparisons;
      if(unique.size!==19)throw Error('Integrated arm pose count '+unique.size);
      if(!await integratedArm.play(hero,0,'thumb')||armCanvas.dataset.waveVariant!=='original')throw Error('Arm candidate leaked into other gesture');
     }finally{integratedArm.destroy();armCanvas.remove();}
     const fullCanvas=document.createElement('canvas');document.body.append(fullCanvas);
     const integratedFull=createPoseAtlasPlayer(fullCanvas,{wavePilot:'full-arm'});
     try{
      if(!await integratedFull.prepare(hero,0,'wave')||!await integratedFull.play(hero,0,'wave')||fullCanvas.dataset.waveVariant!=='full-arm')throw Error('Integrated full arm unavailable');
      const unique=new Set(),comparisons=[];
      const {compareVisibleFrame,equivalentVisibleFrame}=await import('/character/frame-compare.js');
      for(let t=0;t<=1800;t+=50){
       integratedFull.seek(t);const png=fullCanvas.toDataURL();unique.add(png);
       const expected=fullExpected[t/50];
       if(!expected){if(png!==fullAfter[t/50])throw Error('Full arm endpoint changed '+hero+'/'+t);continue;}
       const actual=fullCanvas.getContext('2d').getImageData(0,0,320,400).data;
       const metrics=compareVisibleFrame(actual,expected);comparisons.push({t,...metrics});
       if(!equivalentVisibleFrame(metrics))throw Error('Full arm visible pixels differ '+hero+'/'+t+' '+JSON.stringify(metrics));
      }
      if(unique.size!==19)throw Error('Integrated full arm pose count '+unique.size);
      output.fullArmMovie.comparisons=comparisons;
      if(!await integratedFull.play(hero,0,'thumb')||fullCanvas.dataset.waveVariant!=='original')throw Error('Full arm leaked into other gesture');
     }finally{integratedFull.destroy();fullCanvas.remove();}
     output.matte=[];
     if(hero===0){
      const {cleanDetachedPatch,classicWavePatch}=await import('/character/pose-atlas.js?v=32');
      const track=lookupPoseTrack(hero,0,'wave',registry),img=new Image();
      await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=track.src;});
      const raw=document.createElement('canvas');raw.width=320;raw.height=400;
      const rc=raw.getContext('2d',{willReadFrequently:true});rc.drawImage(img,0,400,320,400,0,0,320,400);
      const pixels=rc.getImageData(0,0,320,400),before=pixels.data.slice();
      const count=cleanDetachedPatch(pixels.data,320,400,classicWavePatch);
      if(!await player.play(hero,0,'wave')||player.seek(200)!==4)throw Error('Classic wave patch playback');
      const actual=dest.getContext('2d').getImageData(0,0,320,400).data;
      for(let y=0;y<400;y++)for(let x=0;x<320;x++){
       const i=(y*320+x)*4+3;
       if(actual[i]!==pixels.data[i])throw Error('Classic wave patch alpha mismatch');
       if((x<classicWavePatch.left||x>classicWavePatch.right||y<classicWavePatch.top||y>classicWavePatch.bottom)&&actual[i]!==before[i])throw Error('Classic wave body alpha changed');
      }
      const qa=document.createElement('canvas');qa.width=1280;qa.height=400;const qc=qa.getContext('2d');
      for(const [col,background,src] of [[0,'#ffffff',raw],[1,'#ffffff',dest],[2,'#171717',raw],[3,'#171717',dest]]){
       qc.fillStyle=background;qc.fillRect(col*320,0,320,400);qc.drawImage(src,col*320,0);
      }
      output.matte.push({name:'wave-detached-patch',counts:[count],png:qa.toDataURL('image/png')});
     }
     // Capture the real raw and cleaned cells on opaque light/dark backgrounds.
     // Report stronger alpha coverage; it is not automatically removed.
     for(const name of ['clap','watch','water']){
      const track=lookupPoseTrack(hero,0,name,registry),img=new Image();
      await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=track.src;});
      const raw=document.createElement('canvas');raw.width=track.width;raw.height=track.height;
      const rc=raw.getContext('2d',{willReadFrequently:true});
      const montage=document.createElement('canvas');montage.width=track.width*4;montage.height=track.height*3;
      const mc=montage.getContext('2d');const counts=[];
      if(!await player.play(hero,0,name))throw Error('Matte audit load '+name);
      for(let n=0;n<3;n++){
       rc.clearRect(0,0,track.width,track.height);rc.drawImage(img,n*track.width,0,track.width,track.height,0,0,track.width,track.height);
       const rawPixels=rc.getImageData(0,0,track.width,track.height),before=rawPixels.data.slice();
       const count=cleanIsolatedMatte(rawPixels.data,track.width,track.height);
       for(let i=3;i<before.length;i+=4)if(before[i]>48&&before[i]!==rawPixels.data[i])throw Error('Opaque art altered');
       const t=(track.sequence.indexOf(n)+.5)*1000/track.fps;
       if(player.seek(t)!==n)throw Error('Matte audit wrong frame');
       const actual=dest.getContext('2d').getImageData(0,0,track.width,track.height).data;
       for(let i=3;i<actual.length;i+=4)if(rawPixels.data[i]!==actual[i])throw Error('Matte alpha differs from runtime '+hero+'/'+name+'/'+n);
       for(const [col,background,source] of [[0,'#ffffff',raw],[1,'#ffffff',dest],[2,'#171717',raw],[3,'#171717',dest]]){
        mc.fillStyle=background;mc.fillRect(col*track.width,n*track.height,track.width,track.height);
        mc.drawImage(source,col*track.width,n*track.height);
       }
       counts.push(count);
      }
      output.matte.push({name,counts,png:montage.toDataURL('image/png')});
     }
     for(const name of ['clap','nod','watch','water']){
      const track=lookupPoseTrack(hero,0,name,registry);
      if(!await player.play(hero,0,name))throw Error('Missing reaction '+name);
      const samples=new Set();
      for(const n of [0,1,2]){
       const t=(track.sequence.indexOf(n)+.5)*1000/track.fps;
       if(player.seek(t)!==n)throw Error('Wrong reaction frame '+name);
       smallCtx.clearRect(0,0,112,140);smallCtx.drawImage(dest,0,0,112,140);
       samples.add(small.toDataURL());
      }
      if(samples.size!==3||player.seek(3000)!==0)throw Error('Static or unfinished reaction '+name);
     }
     // A genuinely different rest action: chest expansion from the original
     // neutral drawing, with no bottle, watch, closed eyes or replacement face.
     const {breathingRegions,breathingWeight,breathingCandidate,breathingSequence}=await import('/character/breathing-pilot.js');
     if(!await player.play(hero,0,'nod')||player.seek(0)!==0)throw Error('Breathing neutral unavailable');
     const breathSource=dest.getContext('2d').getImageData(0,0,320,400).data,br=breathingRegions[hero];
     const breathCanvas=document.createElement('canvas');breathCanvas.width=320;breathCanvas.height=400;
     const bc=breathCanvas.getContext('2d'),breathSheet=document.createElement('canvas');breathSheet.width=320*5;breathSheet.height=800;
     const bsc=breathSheet.getContext('2d'),breathMetrics=[],breathUnique=new Set(),breathReference=[];
     for(let j=0;j<=8;j++){
      const level=j/8,pixels=breathingCandidate(breathSource,320,400,hero,level);
      let changed=0,sourceAlpha=0,alphaCount=0;
      for(let i=0;i<pixels.length;i+=4){
       const x=i/4%320,y=Math.floor(i/4/320);let diff=false;
       for(let k=0;k<4;k++)if(pixels[i+k]!==breathSource[i+k])diff=true;
       if(diff){changed++;if(!breathingWeight(br,x,y))throw Error('Breathing altered protected pixels');}
       sourceAlpha+=breathSource[i+3]>64?1:0;alphaCount+=pixels[i+3]>64?1:0;
      }
      if(j?changed<100:changed!==0)throw Error('Breathing indistinct '+hero+'/'+level+'/'+changed);
      if(Math.abs(alphaCount-sourceAlpha)>sourceAlpha*.03)throw Error('Breathing silhouette drift '+hero+'/'+level+'/'+alphaCount+'/'+sourceAlpha);
      bc.putImageData(new ImageData(pixels,320,400),0,0);breathUnique.add(breathCanvas.toDataURL());breathReference.push(bc.getImageData(0,0,320,400).data);
      const x=j%5*320,y=Math.floor(j/5)*400;
      bsc.fillStyle='#eeeeee';bsc.fillRect(x,y,320,400);bsc.drawImage(breathCanvas,x,y);
      breathMetrics.push({level,changed,sourceAlpha,alphaCount});
     }
     if(breathUnique.size!==9||new Set(breathingSequence).size!==9)throw Error('Breathing duplicate poses');
     output.breathing={png:breathSheet.toDataURL('image/png'),metrics:breathMetrics};
     const liveBreathCanvas=document.createElement('canvas');document.body.append(liveBreathCanvas);
     const liveBreath=createPoseAtlasPlayer(liveBreathCanvas,{breathPilot:true});
     try{
      if(!await liveBreath.prepare(hero,0,'breathe')||!await liveBreath.play(hero,0,'breathe')||liveBreathCanvas.dataset.breathVariant!=='inhale-exhale')throw Error('Breathing player unavailable');
      const {compareVisibleFrame:compareBreath,equivalentVisibleFrame:equivalentBreath}=await import('/character/frame-compare.js');
      for(let j=0;j<breathingSequence.length;j++){
       liveBreath.seek((j+.5)*100);
       const m=compareBreath(liveBreathCanvas.getContext('2d').getImageData(0,0,320,400).data,breathReference[breathingSequence[j]]);
       if(!equivalentBreath(m))throw Error('Breathing frame differs '+hero+'/'+j+' '+JSON.stringify(m));
      }
      if(!await liveBreath.play(hero,0,'nod')||liveBreathCanvas.dataset.breathVariant!=='original')throw Error('Breathing leaked into nod');
     }finally{liveBreath.destroy();liveBreathCanvas.remove();}
     // Inspect the rest-gesture pilot on actual cleaned player drawings.
     const {restGestureRegions,restGestureWeight,restGestureCandidate,restGestureSequences}=await import('/character/rest-gesture-pilot.js');
     output.restGesture=[];
     for(const name of ['watch','water']){
      const track=lookupPoseTrack(hero,0,name,registry),sources=[];
      if(!await player.play(hero,0,name))throw Error('Rest gesture reference unavailable');
      for(let n=0;n<3;n++){
       player.seek((track.sequence.indexOf(n)+.5)*1000/track.fps);
       sources.push(dest.getContext('2d').getImageData(0,0,320,400).data);
      }
      const sheet=document.createElement('canvas');sheet.width=320*5;sheet.height=800;
      const sc=sheet.getContext('2d'),cell=document.createElement('canvas');cell.width=320;cell.height=400;
      const rc=cell.getContext('2d'),r=restGestureRegions[name][hero],metrics=[],distinct=new Set(),reference=[];
      for(let n=0;n<5;n++){
       const level=n===3?.5:n===4?1:0,source=sources[Math.min(n,2)],pixels=level?restGestureCandidate(source,320,400,hero,name,level):source;
       let changed=0,sourceAlpha=0,alphaCount=0;
       for(let i=0;i<pixels.length;i+=4){
        const x=i/4%320,y=Math.floor(i/4/320);let diff=false;
        for(let k=0;k<4;k++)if(pixels[i+k]!==source[i+k])diff=true;
        if(diff){changed++;if(!restGestureWeight(r,x,y))throw Error('Rest gesture altered protected pixels');}
        sourceAlpha+=source[i+3]>64?1:0;alphaCount+=pixels[i+3]>64?1:0;
       }
       if(level&&changed<30)throw Error('Rest gesture indistinct '+hero+'/'+name+'/'+level+'/'+changed);
       if(Math.abs(alphaCount-sourceAlpha)>sourceAlpha*.02)throw Error('Rest gesture silhouette drift '+hero+'/'+name+'/'+level);
       rc.putImageData(new ImageData(pixels,320,400),0,0);distinct.add(cell.toDataURL());reference.push(rc.getImageData(0,0,320,400).data);
       for(const [row,bg] of [[0,'#ffffff'],[1,'#171717']]){
        sc.fillStyle=bg;sc.fillRect(n*320,row*400,320,400);sc.drawImage(cell,n*320,row*400);
       }
       metrics.push({n,level,changed,sourceAlpha,alphaCount});
      }
      if(distinct.size!==5||new Set(restGestureSequences[name]).size!==5)throw Error('Rest gesture duplicate poses');
      const liveCanvas=document.createElement('canvas');document.body.append(liveCanvas);
      const liveRest=createPoseAtlasPlayer(liveCanvas,{restPilot:true});
      try{
       if(!await liveRest.prepare(hero,0,name)||!await liveRest.play(hero,0,name)||liveCanvas.dataset.restVariant!=='apex-motion')throw Error('Rest opt-in unavailable');
       const {compareVisibleFrame:compareRest,equivalentVisibleFrame:equivalentRest}=await import('/character/frame-compare.js');
       const seq=restGestureSequences[name],seen=new Set();
       for(let j=0;j<seq.length;j++){
        liveRest.seek((j+.5)*100);
        seen.add(liveCanvas.toDataURL());
        const m=compareRest(liveCanvas.getContext('2d').getImageData(0,0,320,400).data,reference[seq[j]]);
        if(!equivalentRest(m))throw Error('Rest candidate differs '+hero+'/'+name+'/'+j+' '+JSON.stringify(m));
       }
       if(seen.size!==5)throw Error('Live rest distinct poses');
       if(!await liveRest.play(hero,0,'thumb')||liveCanvas.dataset.restVariant!=='original')throw Error('Rest leaked into gesture');
      }finally{liveRest.destroy();liveCanvas.remove();}
      output.restGesture.push({name,png:sheet.toDataURL('image/png'),metrics});
     }
     // Inspect two locally interpolated palm positions on the actual cleaned
     // open-palm drawing; retain the distinct original contact frame.
     const {clapCandidate,clapRegions,clapWeight,clapPilotSequence}=await import('/character/clap-pilot.js');
     const clapTrack=lookupPoseTrack(hero,0,'clap',registry);
     if(!await player.play(hero,0,'clap'))throw Error('Clap reference unavailable');
     const clapSource=[];
     for(let n=0;n<3;n++){
      player.seek((clapTrack.sequence.indexOf(n)+.5)*1000/clapTrack.fps);
      clapSource.push(dest.getContext('2d').getImageData(0,0,320,400).data);
     }
     const clapSheet=document.createElement('canvas');clapSheet.width=320*5;clapSheet.height=400;
     const csc=clapSheet.getContext('2d'),clapCanvas=document.createElement('canvas');clapCanvas.width=320;clapCanvas.height=400;
     const cctx=clapCanvas.getContext('2d'),clapImages=new Map(),clapMetrics=[];
     const originalClap=clapSource[1];
     for(const [j,key,pixels] of [[0,'neutral',clapSource[0]],[1,'open',originalClap],[2,'approach1',clapCandidate(originalClap,320,400,hero,.5)],[3,'approach2',clapCandidate(originalClap,320,400,hero,1)],[4,'contact',clapSource[2]]]){
      if(key.startsWith('approach')){
       let changed=0,sourceAlpha=0,alphaCount=0;
       for(let i=0;i<pixels.length;i+=4){
        sourceAlpha+=originalClap[i+3]>64?1:0;alphaCount+=pixels[i+3]>64?1:0;
        const x=i/4%320,y=Math.floor(i/4/320),diff=pixels[i]!==originalClap[i]||pixels[i+1]!==originalClap[i+1]||pixels[i+2]!==originalClap[i+2]||pixels[i+3]!==originalClap[i+3];
        if(diff){changed++;if(!clapWeight(clapRegions[hero],x,y))throw Error('Clap moved protected pixels');}
       }
       if(changed<40)throw Error('Clap approach indistinct '+hero+'/'+key+'/'+changed);
       if(Math.abs(alphaCount-sourceAlpha)>sourceAlpha*.03)throw Error('Clap silhouette drift '+hero+'/'+key+'/'+alphaCount+'/'+sourceAlpha);
       clapMetrics.push({key,changed,alphaCount,sourceAlpha});
      }
      cctx.putImageData(new ImageData(pixels,320,400),0,0);
      clapImages.set(key,clapCanvas.toDataURL('image/png'));csc.fillStyle='#eeeeee';csc.fillRect(j*320,0,320,400);csc.drawImage(clapCanvas,j*320,0);
     }
     if(new Set(clapImages.values()).size!==5)throw Error('Clap duplicate poses');
     output.clapPilot={png:clapSheet.toDataURL('image/png'),metrics:clapMetrics,frames:clapPilotSequence.map(k=>clapImages.get(k))};

     const liveClapCanvas=document.createElement('canvas');document.body.append(liveClapCanvas);
     const liveClap=createPoseAtlasPlayer(liveClapCanvas,{clapPilot:true});
     try{
      if(!await liveClap.prepare(hero,0,'clap')||!await liveClap.play(hero,0,'clap')||liveClapCanvas.dataset.clapVariant!=='approach')throw Error('Clap opt-in unavailable');
      const {compareVisibleFrame,equivalentVisibleFrame}=await import('/character/frame-compare.js');
      const unique=new Set();
      for(let j=0;j<clapPilotSequence.length;j++){
       liveClap.seek((j+.5)*1000/12);
       unique.add(liveClapCanvas.toDataURL());
       const expected=new Image();await new Promise((ok,fail)=>{expected.onload=ok;expected.onerror=fail;expected.src=output.clapPilot.frames[j];});
       cctx.clearRect(0,0,320,400);cctx.drawImage(expected,0,0);
       const m=compareVisibleFrame(liveClapCanvas.getContext('2d').getImageData(0,0,320,400).data,cctx.getImageData(0,0,320,400).data);
       if(!equivalentVisibleFrame(m))throw Error('Clap candidate differs from QA '+hero+'/'+j+' '+JSON.stringify(m));
      }
      if(unique.size!==5)throw Error('Live clap distinct poses');
      if(!await liveClap.play(hero,0,'thumb')||liveClapCanvas.dataset.clapVariant!=='original')throw Error('Clap leaked into other motion');
     }finally{liveClap.destroy();liveClapCanvas.remove();}
     // Deferred loads: preload deduplicates requests, and a delayed next pose
     // preserves exactly the old complete frame instead of flashing neutral.
     const staged=document.createElement('canvas');document.body.append(staged);
     let release,loads=0;
     const gate=new Promise(resolve=>{release=resolve;});
     const transition=createPoseAtlasPlayer(staged,{registry,register:true,load:async src=>{
      loads++;if(src.endsWith('-wave.webp'))await gate;
      const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=src;});return img;
     }});
     try{
      if(!await transition.play(hero,0,'walk'))throw Error('Initial transition pose');
      transition.seek(200);const previous=staged.toDataURL();
      const pre=transition.prepare(hero,0,'wave');
      const next=transition.play(hero,0,'wave',{keepVisible:true});
      await Promise.resolve();await Promise.resolve();
      if(staged.hidden||staged.toDataURL()!==previous||loads!==2)throw Error('Transition lost pose or duplicated load');
      release();
      if(!await pre||!await next||staged.hidden||loads!==2)throw Error('Prepared transition failed');
      if(await transition.play((hero+1)%3,0,'wave',{keepVisible:true})||!staged.hidden)throw Error('Transition leaked identity');
     }finally{release();transition.destroy();staged.remove();}
     // A preloaded but transparent sheet cannot be registered to the hero.
     const blank=document.createElement('canvas'),probe=document.createElement('canvas');
     const waveTrack=lookupPoseTrack(hero,0,'wave',registry);
     blank.width=waveTrack.width*waveTrack.cols;blank.height=waveTrack.height*waveTrack.rows;
     const invalid=createPoseAtlasPlayer(probe,{registry,register:true,load:async()=>blank});
     try{
      if(await invalid.prepare(hero,0,'wave'))throw Error('Empty pose incorrectly preloaded');
      if(await invalid.play(hero,0,'wave')||!probe.hidden)throw Error('Empty pose displayed');
     }finally{invalid.destroy();}
     // Exercise the real workout/settings sprite renderer, not only the isolated player.
     const host=document.createElement('div');host.className='character-preview-model';document.body.append(host);
     const sprite=mountSprite(host,{hero,outfit:6});
     try{
      if(!await sprite.ready)throw Error('Integrated sprite not ready');
      const composite=host.querySelector('.char-composite'),atlasCanvas=host.querySelector('.char-atlas'),rig=host.querySelector('.char-rig');
      const face=host.querySelector('.char-face'),deadline=performance.now()+4000;
      while(face?.dataset.faceReady!=='true'){if(performance.now()>deadline)throw Error('Missing face patch '+hero);await new Promise(r=>setTimeout(r,25));}
      if(face.dataset.faceHero!==String(hero))throw Error('Wrong face identity');
      const states=[];const observer=new MutationObserver(()=>states.push(face.dataset.facePhase));observer.observe(face,{attributes:true,attributeFilter:['data-face-phase']});
      try{
       if(!sprite.blink())throw Error('Manual blink did not start');
       // Deliberately miss the old 65–140ms window. Closed eyes must still
       // appear, even on WebKit under load, then the neutral face must return.
       const blockedUntil=performance.now()+165;while(performance.now()<blockedUntil){}
       const blinkDeadline=performance.now()+1500;
       while((!states.includes('closed')||face.dataset.facePhase!=='open')&&performance.now()<blinkDeadline)await new Promise(resolve=>setTimeout(resolve,25));
       if(!states.includes('closed')||face.dataset.facePhase!=='open'||rig.dataset.motion!=='idle')throw Error('Blink phase timing '+JSON.stringify(states));
       if(!sprite.blink())throw Error('Second blink did not start');
       const gesture=sprite.play('wave');
       if(face.dataset.facePhase!=='open'||!await gesture||sprite.blink())throw Error('Face patch leaked into moving atlas');
      }finally{observer.disconnect();}

      // Repeated active-state notifications must not cancel an in-flight blink.
      const {mountFace}=await import('/character/face.js?v=4');
      const ns='http://www.w3.org/2000/svg',faceRig=document.createElementNS(ns,'svg');
      host.append(faceRig);
      const isolated=mountFace(faceRig,hero,...[[449,657],[450,656],[419,660]][hero]);
      try{
       const layer=faceRig.querySelector('.char-face'),until=performance.now()+4000;
       while(layer.dataset.faceReady!=='true'){if(performance.now()>until)throw Error('Isolated face not ready');await new Promise(r=>setTimeout(r,25));}
       isolated.setActive(true);
       if(!isolated.blink())throw Error('Isolated blink did not start');
       isolated.setActive(true);
       if(layer.dataset.facePhase!=='half')throw Error('Repeated activation cancelled blink');
       isolated.setActive(false);
       if(layer.dataset.facePhase!=='open'||isolated.blink())throw Error('Deactivation did not cancel blink');
      }finally{isolated.destroy();faceRig.remove();}
      await sprite.play('idle');
      const expression=host.querySelector('.char-expression'),smileDeadline=performance.now()+4000;
      while(expression?.dataset.expressionReady!=='true'){if(performance.now()>smileDeadline)throw Error('Missing smile patch '+hero);await new Promise(r=>setTimeout(r,25));}
      if(expression.dataset.faceHero!==String(hero)||!sprite.smile()||expression.dataset.expressionPhase!=='half')throw Error('Smile did not start');
      await new Promise(resolve=>setTimeout(resolve,300));
      if(expression.dataset.expressionPhase!=='smile'||rig.dataset.motion!=='idle')throw Error('Missing full smile');
      // Deliberately skip the entire nominal 940 ms timeline in one callback.
      // Like blink, the full smile and its release must still be painted.
      if(!sprite.smile())throw Error('Delayed smile restart failed');
      const smileStates=[],smileObserver=new MutationObserver(()=>smileStates.push(expression.dataset.expressionPhase));
      smileObserver.observe(expression,{attributes:true,attributeFilter:['data-expression-phase']});
      try{
       const blockSmile=performance.now()+1050;while(performance.now()<blockSmile){}
       const until=performance.now()+2200;
       while((!smileStates.includes('smile')||expression.dataset.expressionPhase!=='open')&&performance.now()<until)await new Promise(r=>setTimeout(r,25));
       const full=smileStates.indexOf('smile'),release=smileStates.indexOf('half',full+1);
       if(full<0||release<0||expression.dataset.expressionPhase!=='open')throw Error('Smile skipped painted phase '+JSON.stringify(smileStates));
      }finally{smileObserver.disconnect();}
      if(!sprite.smile())throw Error('Smile interrupt restart failed');
      const smileGesture=sprite.play('wave');if(expression.dataset.expressionPhase!=='open'||!await smileGesture||sprite.smile())throw Error('Smile leaked onto gesture');
      if(atlasCanvas.dataset.waveVariant!=='landmark')throw Error('Default renderer did not select landmark bridge for '+hero);

      function checkRegistered(name){
       const target=neutralRegistration[hero],w=atlasCanvas.width,h=atlasCanvas.height;
       if(w!==target.width||h!==target.height||atlasCanvas.dataset.registered!=='true')throw Error('Live atlas surface mismatch '+hero+'/'+name);
       const data=atlasCanvas.getContext('2d').getImageData(0,0,w,h).data;
       let top=h,bottom=0,left=w,right=0;
       for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(data[(y*w+x)*4+3]>64){top=Math.min(top,y);bottom=Math.max(bottom,y+1);left=Math.min(left,x);right=Math.max(right,x+1);}
       if(Math.abs(top-target.top)>4||Math.abs(bottom-target.bottom)>4||left<2||right>w-2)throw Error('Live pose not aligned to neutral '+hero+'/'+name+' '+JSON.stringify({top,bottom,left,right}));
      }
      for(const name of names){
       if(!await sprite.play(name)||atlasCanvas.hidden||composite.dataset.artSource!=='atlas'||!rig.classList.contains('char-atlas-active'))throw Error('Integrated atlas not visible '+hero+'/'+name);
       checkRegistered(name);
      }
      for(const name of ['clap','watch','water','nod','breathe']){
       if(!await sprite.play(name)||atlasCanvas.hidden)throw Error('Missing live gesture '+name);
       if(atlasCanvas.dataset.clapVariant!==(name==='clap'?'approach':'original'))throw Error('Default clap selection '+hero+'/'+name);
       if(atlasCanvas.dataset.restVariant!==(['watch','water'].includes(name)?'apex-motion':'original'))throw Error('Default rest selection '+hero+'/'+name);
       if(atlasCanvas.dataset.breathVariant!==(name==='breathe'?'inhale-exhale':'original'))throw Error('Default breathing selection '+hero+'/'+name);
       checkRegistered(name);
       const first=atlasCanvas.toDataURL(),deadline=performance.now()+1500;
       while(first===atlasCanvas.toDataURL()){
        if(performance.now()>deadline)throw Error('Frozen live gesture '+name);
        await new Promise(resolve=>setTimeout(resolve,60));
       }
      }
      sprite.setDirection('left');
      if(!await sprite.play('walk')||atlasCanvas.dataset.mirror!=='true')throw Error('Integrated direction');
      if(atlasCanvas.dataset.gaitVariant!=='swing')throw Error('Default gait variant '+hero);
      if(await sprite.play('stretch')||!atlasCanvas.hidden||composite.dataset.artSource!=='fallback'||rig.classList.contains('char-atlas-active'))throw Error('Missing motion did not restore original sprite');
      if(!await sprite.preload('wave'))throw Error('Integrated preload failed');if(await sprite.preload('stretch'))throw Error('Missing preload unexpectedly succeeded');
      // Observe the actual outgoing/incoming animation boundary. An outgoing
      // WAAPI fill must survive cancellation until the incoming fade starts.
      if(!await sprite.play('walk',{segmentMs:800}))throw Error('Missing opacity source');
      const originalAnimate=atlasCanvas.animate,opacityTransitions=[];
      atlasCanvas.animate=function(keyframes,options){
       opacityTransitions.push({from:keyframes[0].opacity,to:keyframes[1].opacity,inline:this.style.opacity});
       return originalAnimate.call(this,keyframes,options);
      };
      try{
       if(!await sprite.play('wave'))throw Error('Opacity turn failed');
       if(opacityTransitions.length!==2||opacityTransitions[0].from!==1||opacityTransitions[1].from!==.4||opacityTransitions[1].inline!=='0.4')throw Error('Handoff opacity discontinuity '+JSON.stringify(opacityTransitions));
       const deadline=performance.now()+800;
       while(atlasCanvas.dataset.handoff&&performance.now()<deadline)await new Promise(resolve=>setTimeout(resolve,25));
       if(atlasCanvas.dataset.handoff||atlasCanvas.style.opacity!=='')throw Error('Handoff opacity not restored');
      }finally{atlasCanvas.animate=originalAnimate;}
      // A timer may become due before a delayed animation frame. The
      // terminal handoff must draw the real final pose and reject stale work.
      if(!await sprite.play('thumb'))throw Error('Missing terminal gesture');
      if(await sprite.waitForTerminal())throw Error('Premature terminal approval');
      const terminalDeadline=performance.now()+1850;
      while(performance.now()<terminalDeadline){}
      const terminal=sprite.waitForTerminal();
      if(atlasCanvas.dataset.frame!=='3'||atlasCanvas.hidden)throw Error('Final thumb frame not drawn');
      if(!await terminal)throw Error('Terminal frame not acknowledged');
      const staleTerminal=sprite.waitForTerminal(),replacement=sprite.play('watch');
      if(await staleTerminal||!await replacement||rig.dataset.motion!=='watch')throw Error('Stale terminal handoff');
      // Interrupt an actual profile-to-front handoff; old animation cannot win.
      if(!await sprite.play('walk',{segmentMs:800}))throw Error('Missing turn source');
      const older=sprite.play('wave'),newer=sprite.play('thumb');
      if(await older||!await newer||rig.dataset.motion!=='thumb'||composite.dataset.artSource!=='atlas')throw Error('Stale action won a load race');
      if(atlasCanvas.style.opacity!==''&&atlasCanvas.style.opacity!=='0.4')throw Error('Invalid opacity after interrupted turn');
      // Wrong identity must not show this hero's candidate, even with legacy outfit.
      const wrongHost=document.createElement('div');document.body.append(wrongHost);
      const wrong=mountSprite(wrongHost,{hero:(hero+1)%3,outfit:6},{registry});
      try{if(!await wrong.ready||await wrong.play('wave')||!wrongHost.querySelector('.char-atlas').hidden)throw Error('Integrated hero isolation');}
      finally{wrong.destroy();wrongHost.remove();}
     }finally{sprite.destroy();host.remove();}
     return output;
    }finally{player.destroy();dest.remove();}
   },{hero,names:coreNames});
   for(const name of coreNames){
    const count=name==='wave'?8:name==='walk'?5:4;
    assert.equal(new Set(frames[name]).size,count);
    for(let i=0;i<count;i++)await writeFile(qaDir+'/v5-'+output+'-'+name+'-'+i+'.png',Buffer.from(frames[name][i].split(',')[1],'base64'));
   }
   wristMovies.push({name:['Классический','Комикс','Реалистичный атлет'][hero],...frames.wristMovie});
   armMovies.push({name:['Классический','Комикс','Реалистичный атлет'][hero],before:frames.armMovie.before,after:frames.armMovie.after});
   fullArmMovies.push({name:['Классический','Комикс','Реалистичный атлет'][hero],before:frames.fullArmMovie.before,after:frames.fullArmMovie.after});
   bridgeMovies.push({name:['Классический','Комикс','Реалистичный атлет'][hero],before:frames.waveBridge.before,after:frames.waveBridge.after});
   await writeFile(qaDir+'/wave-bridge-'+output+'.png',Buffer.from(frames.waveBridge.png.split(',')[1],'base64'));
   await writeFile(qaDir+'/full-arm-pilot-'+output+'.json',JSON.stringify(frames.fullArmMovie.metrics,null,2));
   await writeFile(qaDir+'/full-arm-frame-compare-'+output+'.json',JSON.stringify(frames.fullArmMovie.comparisons,null,2));
   await writeFile(qaDir+'/arm-pilot-'+output+'.json',JSON.stringify(frames.armMovie.metrics,null,2));
   await writeFile(qaDir+'/arm-frame-compare-'+output+'.json',JSON.stringify(frames.armMovie.comparisons,null,2));
   await writeFile(qaDir+'/breathing-'+output+'.png',Buffer.from(frames.breathing.png.split(',')[1],'base64'));
   await writeFile(qaDir+'/breathing-'+output+'.json',JSON.stringify(frames.breathing.metrics,null,2));
   for(const a of frames.restGesture){
    await writeFile(qaDir+'/rest-gesture-'+output+'-'+a.name+'.png',Buffer.from(a.png.split(',')[1],'base64'));
    await writeFile(qaDir+'/rest-gesture-'+output+'-'+a.name+'.json',JSON.stringify(a.metrics,null,2));
   }
   await writeFile(qaDir+'/clap-pilot-'+output+'.png',Buffer.from(frames.clapPilot.png.split(',')[1],'base64'));
   await writeFile(qaDir+'/clap-pilot-'+output+'.json',JSON.stringify(frames.clapPilot.metrics,null,2));
   await writeFile(qaDir+'/gait-swing-'+output+'.png',Buffer.from(frames.swing.png.split(',')[1],'base64'));
   await writeFile(qaDir+'/gait-swing-'+output+'.json',JSON.stringify(frames.swing.metrics,null,2));
   await writeFile(qaDir+'/gait-pilot-'+output+'.png',Buffer.from(frames.gait.png.split(',')[1],'base64'));
   await writeFile(qaDir+'/gait-pilot-'+output+'.json',JSON.stringify(frames.gait.metrics,null,2));
   await writeFile(qaDir+'/shoulder-pilot-'+output+'.png',Buffer.from(frames.shoulder.png.split(',')[1],'base64'));
   await writeFile(qaDir+'/shoulder-pilot-'+output+'.json',JSON.stringify(frames.shoulder.metrics,null,2));
   await writeFile(qaDir+'/elbow-pilot-'+output+'.png',Buffer.from(frames.elbow.png.split(',')[1],'base64'));
   await writeFile(qaDir+'/elbow-pilot-'+output+'.json',JSON.stringify(frames.elbow.metrics,null,2));
   await writeFile(qaDir+'/wrist-pilot-'+output+'.png',Buffer.from(frames.wrist.png.split(',')[1],'base64'));
   await writeFile(qaDir+'/wrist-pilot-'+output+'.json',JSON.stringify(frames.wrist.metrics,null,2));
   for(const a of frames.matte)await writeFile(qaDir+'/matte-'+output+'-'+a.name+'.png',Buffer.from(a.png.split(',')[1],'base64'));
   await writeFile(qaDir+'/matte-'+output+'.json',JSON.stringify(frames.matte.map(({name,counts})=>({name,counts})),null,2));
   console.log('CHARACTER_V5_CORE_CANDIDATES_OK',profile,hero,pack);
  }
 }

 await writeFile(qaDir+'/wrist-motion-comparison.html',wristMotionPreview(wristMovies));
 await writeFile(qaDir+'/arm-motion-comparison.html',wristMotionPreview(armMovies).replace('Слева текущие кадры, справа локальный наклон кисти.','Слева рабочая анимация кисти 5.1.26, справа совместное движение предплечья и кисти.'));
 await writeFile(qaDir+'/full-arm-motion-comparison.html',wristMotionPreview(fullArmMovies).replace('Слева текущие кадры, справа локальный наклон кисти.','Слева локоть и кисть 5.1.30, справа добавлено согласованное движение плеча.'));
 await writeFile(qaDir+'/wave-bridge-comparison.html',wristMotionPreview(bridgeMovies).replace('Слева текущие кадры, справа локальный наклон кисти.','Слева текущий жест, справа экспериментальный промежуточный кадр.'));
 const weak=report.filter(x=>x.hero===2&&x.name&&x.scale<.5).map(x=>({name:x.name,scale:x.scale}));
 await writeFile(qaDir+'/art-required.json',JSON.stringify({threshold:.5,weak,approved:false,note:'Geometry-only checks cannot approve visual poses.'},null,2));

 await page.evaluate(()=>{window.characterQA.sprite?.destroy();window.characterQA.host.remove();delete window.characterQA;});

 await page.evaluate(async()=>{
  const {mountRest}=await import('/rest-timer.js?v=20261212-motivator2');
  const {mountMotivator,saveMotivatorSettings}=await import('/motivator.js?v=5.1.48-breath');
  saveMotivatorSettings('timer-fixture',{enabled:true,frequency:'events',hideOnInput:false,speech:false});
  mountMotivator({owner:'timer-fixture',workout:'timer-workout',items:[],history:[]});
  const panel=document.createElement('section');panel.id='motivator-rest-test';panel.className='rest-panel';document.querySelector('#editor').append(panel);
  window.motRestEvents=[];window.motRestResize=false;window.motRestListener=e=>{window.motRestEvents.push(e.detail);if(e.detail==='rest'&&!window.motRestResize){window.motRestResize=true;window.dispatchEvent(new Event('resize'));}};
  document.addEventListener('lift:rest',window.motRestListener);
  mountRest(panel,{mode:'stopwatch',seconds:1,enabled:true,sound:false,vibration:false,compact:false},'motivator-rest-test');
 });
 await page.locator('#motivator-rest-test [data-rest=start]').click();
 await page.locator('.character-overlay[data-event=rest][data-phase=reaction] .character-figure').waitFor({timeout:15000});
 assert.equal(await page.evaluate(()=>window.motRestResize),true,'Rest survives a resize during arrival');
 assert.equal(await mot.evaluate(el=>Number(getComputedStyle(el).zIndex)>12&&[...el.querySelectorAll('*')].every(x=>getComputedStyle(x).pointerEvents==='none')),true,'Character above rest panel and click-through');
 await page.locator('#motivator-rest-test [data-rest=timer]').click();
 await page.locator('#motivator-rest-test [data-rest=start]').click();
 await page.locator('#motivator-rest-test [data-rest-status]').filter({hasText:'Отдых завершён'}).waitFor({state:'attached',timeout:10000});
 assert.deepEqual(await page.evaluate(()=>window.motRestEvents),['rest','rest','ready']);
 await page.locator('.character-overlay[data-event=ready] .character-figure').waitFor({timeout:15000});
 assert.equal(await page.locator('.character-overlay[data-event=ready]').getAttribute('data-scene'),'pop');
 await page.evaluate(async()=>{
  const {mountRest}=await import('/rest-timer.js?v=20261212-motivator2');mountRest(null,{},null);
  document.removeEventListener('lift:rest',window.motRestListener);delete window.motRestListener;delete window.motRestEvents;delete window.motRestResize;
 });
 await page.evaluate(async()=>{const {clearMotivator}=await import('/motivator.js?v=5.1.48-breath');clearMotivator();document.querySelector('#app').remove();document.querySelector('#planner').hidden=false;delete window.motTest;});
 assert.equal(await mot.count(),0);
 console.log('MOTIVATOR_MOBILE_LAYOUT_AND_EVENTS_OK',profile);
 const completion=await page.evaluate(async()=>{const {mountMotivatorFinish,saveMotivatorSettings,clearMotivator}=await import('/motivator.js?v=5.1.48-breath');saveMotivatorSettings('achievement-fixture',{enabled:true,frequency:'events',hideOnInput:false});mountMotivatorFinish(document.body,'achievement-fixture',{event:'level'});const node=document.querySelector('.character-overlay');const result={event:node?.dataset.event,mood:node?.dataset.mood};clearMotivator();mountMotivatorFinish(document.body,'achievement-fixture',{event:'level',offline:true});result.offline=document.querySelector('.character-overlay')?.dataset.event;clearMotivator();return result;});assert.deepEqual(completion,{event:'level',mood:'celebrate',offline:'finish'});
 // A real achievement overlay must finish the gesture, restore the original
 // neutral sprite and express a smile before its eventual departure.
 await page.evaluate(async()=>{
  const {mountMotivatorFinish,saveMotivatorSettings}=await import('/motivator.js?v=5.1.48-breath');
  saveMotivatorSettings('settle-fixture',{enabled:true,hero:2,behavior:'lively',frequency:'events',hideOnInput:false,speech:false});
  mountMotivatorFinish(document.body,'settle-fixture',{event:'level'});
 });
 const settled=page.locator('.character-overlay[data-event=level]');
 await settled.locator('.char-composite[data-art-source=atlas] .char-atlas').waitFor({state:'visible',timeout:15000});
 await settled.locator('[data-motion=idle]').waitFor({state:'attached',timeout:10000});
 await settled.locator('.char-expression[data-expression-phase=smile]').waitFor({state:'attached',timeout:10000});
 assert.equal(await settled.getAttribute('data-settled'),'true');
 assert.equal(await settled.locator('.char-atlas').isVisible(),false);
 await page.evaluate(async()=>{const {clearMotivator}=await import('/motivator.js?v=5.1.48-breath');clearMotivator();});
 assert.equal(await settled.count(),0);
 await page.evaluate(async()=>{
  document.querySelector('#planner').hidden=true;window.scrollTo(0,0);
  const app=document.createElement('div');app.id='app';app.innerHTML='<div id="wizard-test"></div>';document.body.append(app);
  const {mountGenerator}=await import('/workout-generator.js?v=20261212-wizard2');
  const catalog=[{id:'default-chest-press',name:'Жим от груди в тренажёре',group:'Грудь'},{id:'bench',name:'Жим штанги лёжа',group:'Грудь'}];
  window.genFixture={catalog,workouts:[],today:'2026-12-12',scope:'wizard-test',coach:false,onGyms:async()=>({gyms:[{id:'a',name:'Тестовый зал'}],machines:[{gymId:'a',name:'Подтверждённый жим',verified:true,exerciseIds:['default-chest-press']},{gymId:'a',name:'Неподтверждённый',verified:false,exerciseIds:['bench']}]}),onEdit:(kind,record)=>{window.genSaved={kind,record}},onDetails:()=>{},onProgress:()=>{},onWeek:async()=>{}};
  mountGenerator(app.querySelector('#wizard-test'),window.genFixture);
 });
 const wizard=page.locator('#wizard-test');
 const next=()=>wizard.locator('[data-gen=next]').click();
 assert.equal(await wizard.locator('[data-gw-heading]').innerText(),'Формат');
 await next();assert.equal(await wizard.locator('[data-gw-heading]').innerText(),'Мышцы');
 await next();assert.match(await wizard.locator('[data-gen-error]').innerText(),/Выбери/);
 await wizard.locator('[data-gw-body] path[data-gen=groupChip][data-value="Грудь"]').first().click();
 assert.equal(await wizard.locator('[data-gw-groups] [data-value="Грудь"]').getAttribute('aria-pressed'),'true');
 assert.equal(await wizard.locator('[data-gw-groups] [data-gen=groupChip]').count(),11);
 assert.equal(await wizard.locator('[data-gw-body] path[data-target="area:neck"]').count(),2);
 assert.equal(await wizard.locator('[data-gw-body] path[data-target="area:forearms"]').count()>0,true);
 await next();assert.equal(await wizard.locator('[data-gw-heading]').innerText(),'Место и время');
 await wizard.locator('[data-gen=place][data-value=gym]').click();
 await wizard.locator('[name=selectedGym]').selectOption('a');
 await wizard.locator('[data-gen=minutes][data-value="30"]').click();
 await next();assert.equal(await wizard.locator('[data-gw-heading]').innerText(),'Проверка');
 assert.match(await wizard.locator('[data-gw-review]').innerText(),/Тестовый зал/);
 await next();assert.equal(await wizard.locator('[data-gw-heading]').innerText(),'Результат');
 assert.equal(await wizard.locator('.gen-item').count(),1);
 assert.match(await wizard.locator('.gen-item').innerText(),/Жим от груди в тренажёре/);
 assert.equal(await wizard.locator('.gen-item').getByText('Жим штанги лёжа',{exact:true}).count(),0);
 await wizard.locator('.gw-item-menu summary').click();await wizard.locator('[data-gen=lock]').click();
 assert.match(await wizard.locator('.gw-item-menu summary').innerText(),/Закреплено/);
 await wizard.locator('[data-gen=workout]').click();
 assert.equal(await page.evaluate(()=>window.genSaved.record.items[0].id),'default-chest-press');
 await page.evaluate(async()=>{const {clearGenerator,mountGenerator}=await import('/workout-generator.js?v=20261212-wizard2');clearGenerator();const old=document.querySelector('#wizard-test'),node=old.cloneNode(false);old.replaceWith(node);mountGenerator(node,window.genFixture);});
 assert.equal(await wizard.locator('[data-gw-heading]').innerText(),'Проверка');
 await wizard.locator('[data-gw-review] [data-gen=editStep][data-value=place]').click();
 await wizard.locator('[data-gen=place][data-value=any]').click();await next();
 assert.equal(await wizard.locator('[data-gw-heading]').innerText(),'Проверка');
 await wizard.locator('[data-gen=restart]').click();
 await wizard.locator('[data-gen=mode][data-value=weekly]').click();
 await wizard.locator('[data-gen=flow][data-value=detail]').click();
 await next();assert.equal(await wizard.locator('[data-gw-heading]').innerText(),'Цель и опыт');
 await next();await next();await next();await next();
 assert.equal(await wizard.locator('[data-gw-heading]').innerText(),'Расписание');
 assert.equal(await wizard.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,'Wizard horizontal overflow');
 await page.evaluate(()=>{document.querySelector('#app').remove();document.querySelector('#planner').hidden=false;delete window.genFixture;delete window.genSaved;});
 console.log('GENERATOR_WIZARD_BROWSER_OK',profile);
 await page.evaluate(async()=>{
  const {setCompletionMark,hasRecordedMetrics}=await import('/set-completion.js?v=1');
  const app=document.createElement('div');app.id='app';
  app.innerHTML='<section class="panel"><form id="set-test"><table class="sets active-sets"><thead><tr><th>Подход</th><th>Вес, кг</th><th>Повторы</th><th><span class="sr">Действия</span></th></tr></thead><tbody>'+[0,1,2].map(j=>'<tr><th scope="row">'+(j+1)+'</th><td><input type="number" value="80" name="kg-0-'+j+'"></td><td><input type="number" value="10" name="reps-0-'+j+'"></td><td class="set-actions"><div class="set-actions-inner">'+setCompletionMark('0-'+j,false,'Жим лёжа',j+1)+'<button type="button" class="button quiet remove-set">×</button></div></td></tr>').join('')+'</tbody></table></form></section>';
  document.querySelector('#planner').hidden=true;document.body.append(app);
  window.hasRecordedMetricsTest=hasRecordedMetrics;
 });
 const sets=page.locator('#set-test'),labels=sets.locator('.set-completion');
 assert.equal(await labels.count(),3);
 for(const width of profile==='desktop'?[1280,320]:[null]){
  if(width)await page.setViewportSize({width,height:900});
  assert.equal(await sets.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,'Set editor overflow');
  const bb=await labels.first().boundingBox();assert(bb.height>=44&&bb.width>=44,'Touch target must be 44px');
  const icon=await labels.first().locator('.set-completion-icon').boundingBox();assert(icon.width>=20&&icon.width<=24,'Compact visible mark');
  const remove=await sets.locator('.remove-set').first().boundingBox();assert(bb.y+bb.height<=remove.y+1,'Delete and completion targets overlap');
 }
 if(profile==='desktop')await page.setViewportSize({width:1280,height:900});
 assert.equal((await labels.first().innerText()).trim(),'');
 const initial=await page.evaluate(()=>getComputedStyle(document.querySelector('.set-completion-icon')).backgroundColor);
 await labels.first().locator('.set-completion-icon').click();
 assert.equal(await labels.first().locator('input').isChecked(),true);
 assert.notEqual(await page.evaluate(()=>getComputedStyle(document.querySelector('.set-completion-icon')).backgroundColor),initial);
 assert.equal(await page.evaluate(()=>new FormData(document.querySelector('#set-test')).has('done-0-0')),true);
 await labels.first().locator('.set-completion-icon').click();
 assert.equal(await labels.first().locator('input').isChecked(),false);
 assert.equal(await page.evaluate(()=>new FormData(document.querySelector('#set-test')).has('done-0-0')),false);
 assert.equal(await page.evaluate(()=>window.hasRecordedMetricsTest({kg:80,reps:10,completed:false},['kg','reps'])),true);
 assert.equal(await page.evaluate(()=>window.hasRecordedMetricsTest({kg:null,reps:10,completed:true},['kg','reps'])),false);
 await page.evaluate(()=>{document.querySelector('#app').remove();document.querySelector('#planner').hidden=false;delete window.hasRecordedMetricsTest;});
 console.log('SET_COMPLETION_TOUCH_STATUS_OK',profile);
 // Analytics boundary: mock external tag only, never send real traffic from CI.
 await page.route('https://mc.yandex.ru/metrika/tag.js',route=>route.fulfill({contentType:'application/javascript',body:'window.__metrikaMock=true;'}));
 const result=await page.evaluate(async()=>{
  const {analytics,analyticsContext,analyticsConsentPanel}=await import('/analytics.js?v=3');
  analyticsContext('synthetic-test');
  const box=document.createElement('div');box.id='analytics-fixture';document.body.append(box);
  analyticsConsentPanel(box,{scope:'synthetic-test',onChange:()=>analytics.page('overview')});
  return {before:!!document.querySelector('iframe[src="/metrika/frame.html"]'),blocked:analytics.page('overview')};
 });
 assert.deepEqual(result,{before:false,blocked:false});
 await page.locator('#analytics-fixture [data-analytics-choice=yes]').click();
 const af=page.locator('iframe[src="/metrika/frame.html"]');
 await af.waitFor({state:'attached'});
 assert.equal(await af.getAttribute('sandbox'),'allow-scripts');
 const handle=await af.elementHandle(),child=await handle.contentFrame();
 // WebKit's waitForFunction uses string evaluation under CSP; poll via
 // direct browser evaluation without adding unsafe-eval to production policy.
 let metrikaMockReady=false;
 for(let attempt=0;attempt<100;attempt++){
  if(await child.evaluate(()=>window.__metrikaMock===true)){metrikaMockReady=true;break;}
  await new Promise(resolve=>setTimeout(resolve,100));
 }
 if(!metrikaMockReady)console.error('METRIKA_FRAME_DIAGNOSTICS',await child.evaluate(()=>({url:location.href,origin:location.origin,ym:typeof window.ym,queued:window.ym?.a?.length??0,violations:window.violations??[],scripts:[...document.scripts].map(s=>s.src||'inline')})));
 assert(metrikaMockReady,'Isolated analytics tag did not initialize');
 const events=await child.evaluate(()=>({queue:window.ym.a.map(x=>Array.from(x)),parentBlocked:(()=>{try{return !parent.document;}catch{return true;}})()}));
 assert(events.parentBlocked);
 assert.equal(events.queue[0][0],115065761);
 assert.equal(events.queue[0][2].webvisor,false);
 assert.equal(events.queue[0][2].clickmap,false);
 assert.equal(events.queue[1][1],'hit');
 assert.equal(events.queue[1][2],'https://mysportdairy.ru/#overview');
 // Simulate another tab revoking consent, then confirm explicit opt-in can restore it.
 await page.evaluate(()=>{
  const key='lift.analytics.consent.v1:synthetic-test';
  localStorage.setItem(key,'no');
  window.dispatchEvent(new StorageEvent('storage',{key,newValue:'no'}));
 });
 assert.equal(await af.count(),0);
 await page.locator('#analytics-fixture [data-analytics-choice=yes]').click();
 await af.waitFor({state:'attached'});
 await page.locator('#analytics-fixture [data-analytics-choice=no]').click();
 assert.equal(await af.count(),0);
 await page.evaluate(()=>document.getElementById('analytics-fixture').remove());
 console.log('METRIKA_CONSENT_ISOLATION_OK',profile);
 // Exact shell resources must already be in the actual service worker cache.
 await page.evaluate(async()=>{await navigator.serviceWorker.register('/sw.js');await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(new Error('PWA activation timeout')),90000))]);});
 // WebKit's waitForFunction can use string evaluation when polling and trip the real CSP.
 // Wait for the browser's native lifecycle event instead; keep the same timeout and assertions.
 await page.evaluate(async()=>{
  const sw=navigator.serviceWorker;
  if(sw.controller)return;
  await new Promise((resolve,reject)=>{
   const cleanup=()=>{clearTimeout(timer);sw.removeEventListener('controllerchange',changed);};
   const changed=()=>{if(sw.controller){cleanup();resolve();}};
   const timer=setTimeout(()=>{cleanup();reject(new Error('PWA controller timeout'));},20000);
   sw.addEventListener('controllerchange',changed);
   changed();
  });
 });
 assert.equal(await page.evaluate(()=>navigator.serviceWorker.controller!==null),true,'PWA must control the page');
 const missing=await page.evaluate(async()=>{const out=[];for(const p of ["/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-gympass3-bottomnav1-autosave1-conflict1-catalogschedule5-pwacanonical1-acl1-gymqr05b-analyticsgate1-aggregateon1-hms1-library55-stretch-gymfit-hms1-catalog2-covers1-maps1-motionpass1-motionsettings1-motioncalibration1-longaxis1-relativepose1-motionresume1-clubaccess07-workoutcompact1-roles1-assign1-aead1-membership1-restcollapse1-anatomy2f","/plan-map-engine.js?v=4-anatomy2","/plan-map.js?v=4-anatomy2","/plan-load.js?v=20261220-anatomy2f","/planner.js?v=20261220-anatomy2f","/workout-generator-engine.js?v=20261220-anatomy2f","/workout-generator.js?v=20261220-anatomy2f","/avatar/panel.js?v=20261220-anatomy2f","/avatar/scene.js?v=20261220-anatomy2f","/avatar/atlas/view.js?v=20261220-anatomy2f","/avatar/settings.js?v=20261220-anatomy2f","/workout-library-ui.js?v=5-anatomy2",'/gym-setup.js?v=1','/gym-setup-data.js?v=1','/gym.js?v=19-setup','/plan-map-engine.js?v=3-anatomy2','/plan-load.js?v=20261220-anatomy2','/avatar/panel.js?v=20261220-anatomy2','/avatar/atlas/view.js?v=20261220-anatomy2','/avatar/scene.js?v=20261220-anatomy2','/plan-map.js?v=3-anatomy2','/plan-map-engine.js?v=2-anatomy2','/planner.js?v=20261220-anatomy2','/muscle-classification.js?v=20261220-anatomy2','/muscle-classification-data.js?v=20261220-anatomy2','/workout-picker-ui.js?v=2-anatomy2','/plan-map.js?v=1','/plan-map-engine.js?v=1','/plan-map-art.js?v=1','/style.css?v=20261212-character4','/gym.css?v=1','/gym.js?v=3','/motivator.js?v=5.1.48-breath','/motivator-engine.js?v=2.20','/motivator-mascot.js?v=1','/motivator.css?v=5.0.5','/planner.js?v=20261208-loadmap1'])if(!await caches.match(p))out.push(p);return out;});
 assert.deepEqual(missing,[]);
 console.log('PLAN_MAP_ONLINE_AND_CACHE_OK',profile);
 // Disconnect the real origin, rather than using WebKit's emulated offline
 // flag (which can prevent even service-worker-intercepted fetches).
 const serverPid=Number(process.env.MAP_SERVER_PID);
 assert(Number.isSafeInteger(serverPid)&&serverPid>1,'isolated server process group required');
 process.kill(-serverPid,'SIGTERM');
 let stopped=false;
 for(let i=0;i<30;i++){
  try{await fetch(url+'/plan-map-test.html',{signal:AbortSignal.timeout(1000)});}
  catch{stopped=true;break;}
  await new Promise(resolve=>setTimeout(resolve,200));
 }
 assert(stopped,'Apache origin must be unreachable before offline checks');
 const offlineModules=await page.evaluate(async()=>Promise.all(['/plan-map.js?v=1','/plan-map-engine.js?v=1','/plan-map-art.js?v=1'].map(async p=>(await fetch(p)).ok)));
 assert.deepEqual(offlineModules,[true,true,true]);
 const offlineGenerator=await page.evaluate(async()=>Promise.all(['/generator-wizard.js?v=2-category258','/generator-wizard.css?v=1','/workout-generator.js?v=20261212-wizard2','/workout-generator-engine.js?v=20261212-wizard2'].map(async p=>(await fetch(p)).ok)));
 assert.deepEqual(offlineGenerator,[true,true,true,true]);
 const offlineSet=await page.evaluate(async()=>(await fetch('/set-completion.js?v=1')).ok);assert.equal(offlineSet,true);
 const offlineCharacters=await page.evaluate(async()=>Promise.all(["/character/full-arm-pilot.js?v=1","/character/shoulder-pilot.js?v=1","/character/arm-pilot.js?v=1","/character/elbow-pilot.js?v=1","/character/wrist-pilot.js?v=2","/character/pose-atlas.js?v=32","/character/pose-atlas-manifest.js?v=9","/character/motions.js?v=1","/character/mesh-renderer.js?v=2","/character/preferences.js?v=3","/character/renderer.js?v=42","/character/assets-0.js?v=1","/character/assets-1.js?v=1","/character/assets-2.js?v=1"].map(async p=>(await fetch(p)).ok)));assert(offlineCharacters.every(Boolean));
 const offlinePoses=await page.evaluate(async()=>{const {poseAtlases}=await import('/character/pose-atlas-manifest.js?v=9');return Promise.all(Object.values(poseAtlases).flatMap(tracks=>Object.values(tracks)).map(async t=>(await fetch(t.src)).ok));});assert.equal(offlinePoses.length,24);assert(offlinePoses.every(Boolean));
 const offlineGait=await page.evaluate(async()=>Promise.all(['/character/gait-atlas-pilot.js','/character/gait-swing-pilot.js','/character/gait-pilot.js'].map(async p=>(await fetch(p)).ok)));assert(offlineGait.every(Boolean));
 const offlineBreath=await page.evaluate(async()=>(await fetch('/character/breathing-pilot.js')).ok);assert(offlineBreath);
 const offlineRest=await page.evaluate(async()=>(await fetch('/character/rest-gesture-pilot.js')).ok);assert(offlineRest);
 const offlineClap=await page.evaluate(async()=>(await fetch('/character/clap-pilot.js')).ok);assert(offlineClap);
 const offlineFace=await page.evaluate(async()=>Promise.all(['/character/faces/h0-smile.webp','/character/faces/h1-smile.webp','/character/faces/h2-smile.webp','/character/face.js?v=4','/character/faces/h0-blink.webp','/character/faces/h1-blink.webp','/character/faces/h2-blink.webp'].map(async p=>(await fetch(p)).ok)));assert(offlineFace.every(Boolean));
 const offlineGym=await page.evaluate(async()=>Promise.all(['/gym.js?v=3','/gym.css?v=1'].map(async p=>(await fetch(p)).ok)));
 assert.deepEqual(offlineGym,[true,true]);
 const offlineMotivator=await page.evaluate(async()=>Promise.all(['/motivator.js?v=5.1.48-breath','/motivator-engine.js?v=2.20','/motivator-mascot.js?v=1','/motivator.css?v=5.0.5','/rest-timer.js?v=20261212-motivator2'].map(async p=>(await fetch(p)).ok)));
 assert.deepEqual(offlineMotivator,[true,true,true,true,true]);
 console.log('PLAN_MAP_OFFLINE_NETWORK_DISCONNECTED_OK',profile);
 await host.getByRole('button',{name:'Спереди',exact:true}).click();
 await host.getByRole('button',{name:'План',exact:true}).click();
 await clickMuscle(/Верх груди ·/);
 assert.match(await host.locator('.loadmap-info').innerText(),/Жим штанги лёжа/);
 assert.deepEqual(await page.evaluate(()=>window.violations),[]);
 assert.deepEqual(errors,[]);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'page overflows viewport');
 await host.screenshot({path:'plan-map-preview-'+profile+'.png'});
 console.log('PLAN_MAP_BROWSER_OK',profile);
}finally{await browser.close();}
