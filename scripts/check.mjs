import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
const web = 'www/mysportdairy.ru';
const privateDir = 'lift-diary-private';
const tracked = execFileSync('git',['ls-files','-z'],{encoding:'utf8'}).split('\0').filter(Boolean);
const deploy = tracked.filter(p=>p.startsWith(web+'/')||p.startsWith(privateDir+'/'));
assert(deploy.length > 0);
for (const p of deploy) {
  assert(!/(^|\/)(?:\.env(?:\..*)?|config(?:\.local)?\.php|secrets\.php|push-keys\.php|admin-first-login\.txt|\.push-cron\.lock|\.maintenance-cron\.lock|logs|sessions|uploads|user-data|backups?|\.ssh)(\/|$)/i.test(p), 'Forbidden release path: '+p);
  assert(!/\.(?:pem|key|p12|pfx|log|sqlite3?|db|dump|bak|zip|tar|gz)$/i.test(p), 'Forbidden release file: '+p);
  assert(fs.lstatSync(p).isFile(), 'Not a regular file: '+p);
  if(p.endsWith('.php')) execFileSync('php',['-l',p],{stdio:'inherit'});
  if(p.endsWith('.js')) execFileSync(process.execPath,['--input-type=module','--check'],{input:fs.readFileSync(p),stdio:['pipe','inherit','inherit']});
  if(p.endsWith('.json')||p.endsWith('.webmanifest')) JSON.parse(fs.readFileSync(p,'utf8'));
  if(p.endsWith('.glb')) {
    const b=fs.readFileSync(p); assert(b.length>=12&&b.toString('ascii',0,4)==='glTF'&&b.readUInt32LE(4)===2&&b.readUInt32LE(8)===b.length,'Invalid GLB: '+p);
  }
}
const readJson = p=>JSON.parse(fs.readFileSync(p,'utf8'));
const catalog=[...readJson(privateDir+'/catalog.json'),...readJson(privateDir+'/catalog-expansion.json')];
assert(catalog.length>=250,'Catalog has lost exercises');
assert.equal(new Set(catalog.map(e=>e.id)).size,catalog.length,'Duplicate exercise IDs');
for(const e of catalog) for(const key of ['id','name','group','description']) assert(typeof e[key]==='string'&&e[key].trim(),'Missing '+key+' for '+e.id);
const auditedSource=fs.readFileSync(web+'/smart-catalog.js','utf8');
const audited=vm.runInNewContext(auditedSource.replace(/export const audited\s*=/,'globalThis.audited =')+'\n;audited');
for(const e of catalog) assert(Object.hasOwn(audited,e.id),'No tracking audit: '+e.id);
const callbacks={}; const cached=[];
const refreshed=new Set();const sandbox={URL,fetch:async(url,options)=>{assert.equal(url.origin,'https://example.invalid');assert.equal(options.cache,'no-store');assert(url.searchParams.has('_shell'));url.searchParams.delete('_shell');refreshed.add(url.pathname+url.search);return {ok:true};},self:{location:{origin:'https://example.invalid'},skipWaiting:async()=>{},addEventListener:(name,fn)=>{callbacks[name]=fn;}},caches:{open:async()=>({put:async path=>{assert(refreshed.has(path),'Missing network refresh: '+path);cached.push(path);},addAll:async urls=>cached.push(...urls)})}};
vm.runInNewContext(fs.readFileSync(web+'/sw.js','utf8'),sandbox,{timeout:1000});
let installation; callbacks.install({waitUntil:p=>{installation=p;}}); await installation;
assert(cached.length>0);
for(const value of cached) {
  const u=new URL(value,'https://example.invalid');
  assert.equal(u.origin,'https://example.invalid');
  const rel=decodeURIComponent(u.pathname).replace(/^\//,'')||'index.html';
  const p=path.join(web,rel);
  assert(p.startsWith(web+'/')&&fs.existsSync(p)&&fs.statSync(p).isFile(),'Missing offline resource: '+value);
}
console.log('PASS: '+catalog.length+' exercises; '+cached.length+' offline entries; '+deploy.length+' tracked deployment files.');

if(process.env.CI_CORE_ONLY==='1'){console.log('CI_CORE_SYNTAX_AND_PRECACHE_OK');process.exit(0);}

await import('./test_gym.mjs');

await import('./test_motivator.mjs');
for(const p of ['/motivator.js?v=5.1.48-breath','/motivator.js?v=5.1.48-breath-tour1','/motivator-engine.js?v=2.20','/motivator-mascot.js?v=1','/motivator.css?v=5.0.5'])assert(cached.includes(p),'Missing motivator offline resource '+p);

await import('./test_generator_wizard.mjs');
for(const p of ['/generator-wizard.js?v=1','/generator-wizard.css?v=1','/workout-generator.js?v=20261212-wizard2','/workout-generator-engine.js?v=20261212-wizard2'])assert(cached.includes(p),'Missing generator offline resource '+p);

await import('./test_set_completion.mjs');
assert(cached.includes('/set-completion.js?v=1'));

await import('./test_character_v4.mjs');
for(const p of ["/character/full-arm-pilot.js?v=1","/character/shoulder-pilot.js?v=1","/character/arm-pilot.js?v=1","/character/elbow-pilot.js?v=1","/character/wrist-pilot.js?v=2","/character/pose-atlas.js?v=32","/character/pose-atlas-manifest.js?v=9","/character/motions.js?v=1","/character/mesh-renderer.js?v=2","/character/preferences.js?v=3","/character/renderer.js?v=42","/character/assets-0.js?v=1","/character/assets-1.js?v=1","/character/assets-2.js?v=1"])assert(cached.includes(p),'Missing character offline resource '+p);

await import('./test_avatar_material_ownership.mjs');

await import('./test_character_pose_atlas.mjs');
import {poseAtlases} from '../www/mysportdairy.ru/character/pose-atlas-manifest.js';
import {validatePoseTrack} from '../www/mysportdairy.ru/character/pose-atlas.js';
for(const [key,tracks] of Object.entries(poseAtlases)){const [hero,outfit]=key.split(':').map(Number);for(const [name,track] of Object.entries(tracks)){const accepted=validatePoseTrack(hero,outfit,name,track);assert(accepted,'Invalid approved pose track '+key+'/'+name);assert(cached.includes(accepted.src),'Pose sheet missing from offline cache: '+accepted.src);}}

await import('./test_character_rig_v5.mjs');

for(const i of [3,4,5])assert(!cached.includes('/character/assets-'+i+'.js?v=1'),'Retired hero still precached');

import {blinkArt,blinkPhaseAt,advanceBlink} from '../www/mysportdairy.ru/character/face.js';
{let i=0,t=0;const actual=[];for(const now of [300,350,380,500]){const n=advanceBlink(i,t,now);actual.push(n.phase);i=n.index;t=n.since;}assert.deepEqual(actual,['closed','closed','half','open'],'Late frame must show closed eyes before reopening');}
assert.equal(blinkArt.length,3);assert.deepEqual([0,64,65,139,140,204,205].map(blinkPhaseAt),['half','half','closed','closed','half','half','open']);
assert(cached.includes('/character/face.js?v=4'));for(const m of blinkArt){assert(cached.includes(m.src));const b=fs.readFileSync(web+m.src);assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WEBP');assert.equal(b.readUInt32LE(4)+8,b.length);assert.equal(b.readUIntLE(24,3)+1,m.w*2);assert.equal(b.readUIntLE(27,3)+1,m.h);assert(b.length<3000);}
console.log('CHARACTER_V5110_BLINK_ART_AND_TIMING_OK');

import {smileArt,smilePhaseAt,smileDuration} from '../www/mysportdairy.ru/character/face.js';
assert.equal(smileArt.length,3);assert.equal(smileDuration,940);
assert.deepEqual([0,119,120,819,820,939,940].map(smilePhaseAt),['half','half','smile','smile','half','half','open']);
for(const m of smileArt){assert(cached.includes(m.src));const b=fs.readFileSync(web+m.src);assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WEBP');assert.equal(b.readUInt32LE(4)+8,b.length);assert(b.length<7000);assert(m.x+m.w<=m.width&&m.y+m.h<=m.height);}
console.log('CHARACTER_V5111_SMILE_ART_AND_TIMING_OK');

await import('./test_analytics.mjs');
assert(cached.includes('/analytics.js?v=3'));

assert.equal(new Set(cached).size,cached.length,'Duplicate URLs in precache');
assert(!cached.some(p=>p.startsWith('/metrika/')),'Analytics frame must not be cached');

// Personal avatar is intentionally retired from body UI, not deleted from storage.
const retiredBodySource=fs.readFileSync(web+'/body.js','utf8');
assert(!retiredBodySource.includes('mountWardrobe')&&!retiredBodySource.includes('mountAvatar')&&!retiredBodySource.includes('Мой аватар'));
for(const p of ['/body.js?v=20261214-noavatar1','/onboarding-context.js?v=12','/help.js?v=20261214-noavatar1','/help-data.js?v=20261214-noavatar1'])assert(cached.includes(p));
assert(!cached.some(p=>p.startsWith('/avatar/wardrobe/')),'Wardrobe must stay out of precache');

await import('./test_body_overview.mjs');
for(const p of ['/body.js?v=20261214-overview1','/body-overview.js?v=1','/style.css?v=20261214-bodyoverview1','/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-bodyoverview1'])assert(cached.includes(p));

await import('./test_training_overview.mjs');
for(const p of ['/training-overview.js?v=1','/body.js?v=20261214-overview2','/style.css?v=20261214-trainingoverview1','/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1'])assert(cached.includes(p));

execFileSync('php',['scripts/test-yandex-oauth.php'],{stdio:'inherit'});

import {trustedYandexUrl} from '../www/mysportdairy.ru/yandex-login.js';
assert.equal(trustedYandexUrl('https://oauth.yandex.ru/authorize?state=test'),'https://oauth.yandex.ru/authorize?state=test');
for(const u of ['https://oauth.yandex.ru.example.invalid/authorize','http://oauth.yandex.ru/authorize','https://oauth.yandex.ru/token','https://evil@oauth.yandex.ru/authorize','javascript:alert(1)'])assert.equal(trustedYandexUrl(u),null);
assert(cached.includes('/yandex-login.js?v=1'),'Missing Yandex UI offline asset');
console.log('YANDEX_UI_TRUSTED_REDIRECT_OK');

import {trustedVkUrl} from '../www/mysportdairy.ru/yandex-login.js';
assert.equal(trustedVkUrl('https://id.vk.ru/authorize?state=test'),'https://id.vk.ru/authorize?state=test');
for(const u of ['https://id.vk.ru.example.invalid/authorize','http://id.vk.ru/authorize','https://oauth.yandex.ru/authorize','https://id.vk.ru/oauth2/auth','javascript:alert(1)'])assert.equal(trustedVkUrl(u),null);
assert(cached.includes('/yandex-login.js?v=2'),'Missing dual provider UI cache entry');
console.log('VK_UI_TRUSTED_REDIRECT_OK');

assert(cached.includes('/yandex-login.js?v=3'),'Missing social registration module in PWA cache');

assert(cached.includes('/yandex-login.js?v=4'),'Missing nickname privacy module');

assert(cached.includes('/body.js?v=20261214-privacy1'),'Missing privacy body module');

assert(cached.includes('/settings-ui.js?v=4')&&cached.includes('/privacy.js?v=1'),'Missing privacy settings modules');

assert(cached.includes('/privacy.js?v=2'),'Missing account deletion request UI module');

assert(cached.includes('/privacy.js?v=3'),'Missing account data export UI module');

assert(cached.includes('/body.js?v=20261214-overview2-privacy1'));
assert(cached.some(p=>p.includes('rev=')&&p.endsWith('trainingoverview1-authprivacy1')));

await import('./test_retention_policy.mjs');

await import('./test-overview-builder.mjs');
execFileSync('php',['scripts/test-overview-builder.php'],{stdio:'inherit'});
for(const p of ['/overview-builder.js?v=1','/overview-builder.css?v=1',"/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder1"])assert(cached.includes(p),'Missing overview builder offline asset '+p);

for(const p of ['/overview-builder.js?v=2','/overview-builder.css?v=2',"/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder2"])assert(cached.includes(p),'Missing overview builder v2 offline asset '+p);

for(const p of ['/overview-builder.js?v=3','/overview-builder.css?v=3','/overview-analytics.js?v=1','/body.js?v=20261214-overview2-privacy1-retention1-ov3',"/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder3"])assert(cached.includes(p),'Missing overview analytics offline asset '+p);

for(const p of ['/overview-builder.js?v=3.1','/overview-analytics.js?v=1.1',"/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder31"])assert(cached.includes(p),'Missing overview hotfix offline asset '+p);

for(const p of ['/overview-builder.js?v=4','/overview-builder.css?v=4','/overview-analytics.js?v=1.2',"/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4"])assert(cached.includes(p),'Missing catalog offline asset '+p);

await import('./test-bottom-navigation.mjs');
execFileSync('php',['scripts/test-bottom-navigation.php'],{stdio:'inherit'});
for(const p of ['/navigation-ui.js?v=3','/settings-ui.js?v=5','/bottom-navigation-builder.js?v=1','/bottom-navigation-builder.css?v=1',"/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-bottomnav1"])assert(cached.includes(p),'Missing navigation asset '+p);

assert(cached.includes("/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-gympass3-bottomnav1"));

await import('./test-layout-autosave.mjs');
for(const p of ['/overview-builder.js?v=5','/bottom-navigation-builder.js?v=2','/layout-autosave.js?v=1',"/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-gympass3-bottomnav1-autosave1"])assert(cached.includes(p),'Missing autosave resource '+p);

assert(cached.includes("/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-gympass3-bottomnav1-autosave1-conflict1"));

// PWA-01: no chained redirect from .online and the diagnostic module is cached.
assert.match(fs.readFileSync(web+'/.htaccess','utf8'),/mysportdiary\[\.\]online\$ \[NC\]\nRewriteRule \^ https:\/\/mysportdiary\.ru/);
assert(cached.includes('/pwa.js?v=20261203-pwa2-canonical1'));
const {pwaLaunchInfo}=await import('../www/mysportdairy.ru/pwa.js');
assert.equal(pwaLaunchInfo({host:'mysportdiary.ru',standalone:true}).installed,true);
assert.equal(pwaLaunchInfo({host:'mysportdiary.ru',displayStandalone:true}).installed,true);
assert.equal(pwaLaunchInfo({host:'mysportdairy.ru'}).canonical,false);
assert.equal(pwaLaunchInfo({host:'mysportdiary.ru',ios:true}).installed,false);

for(const p of ['/gym.js?v=4','/gym-instances.js?v=1',"/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-gympass3-bottomnav1-autosave1-conflict1-gymqr01"])assert(cached.includes(p),'Missing gym registry resource '+p);
await import('./test-gym-instances.mjs');

for(const p of ['/gym.js?v=5','/gym-instances.js?v=2','/gym-qr.js?v=1',"/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-gympass3-bottomnav1-autosave1-conflict1-gymqr01-gymqr02"])assert(cached.includes(p));
await import('./test-gym-qr.mjs');

for(const p of ['/gym.js?v=6','/gym.css?v=2','/gym-qr-center.js?v=1','/gym-qr-labels.js?v=1','/vendor/qrcode-generator.js?v=2.0.4-pinned1',"/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-gympass3-bottomnav1-autosave1-conflict1-gymqr01-gymqr02-gymqr03"])assert(cached.includes(p));
await import('./test-gym-qr-labels.mjs');

for(const p of ['/gym-qr.js?v=2','/gym-qr-workout.js?v=1',"/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-gympass3-bottomnav1-autosave1-conflict1-gymqr01-gymqr02-gymqr03-gymqr04"])assert(cached.includes(p));
await import('./test-gym-qr-workout.mjs');

for(const p of ['/gym.js?v=7','/gym-qr-center.js?v=2','/gym-qr.js?v=3','/gym-qr-analytics.js?v=1',"/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-gympass3-bottomnav1-autosave1-conflict1-catalogschedule5-gymqr04-gymqr05a"])assert(cached.includes(p));

for(const p of ["/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-gympass3-bottomnav1-autosave1-conflict1-catalogschedule5-pwacanonical1-gymqr05a-gymqr05b","/gym.js?v=8","/gym-qr-center.js?v=3","/gym-qr.js?v=4","/yandex-login.js?v=5-qr05b"])assert(cached.includes(p));

for(const p of ["/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-gympass3-bottomnav1-autosave1-conflict1-catalogschedule5-pwacanonical1-acl1-gymqr05b-analyticsgate1-aggregateon1","/gym.js?v=9","/gym-qr-center.js?v=4","/gym-qr.js?v=6"])assert(cached.includes(p));

await import('./test_cardio_duration.mjs');
for(const p of ['/workout-set-ui.js?v=2-hms','/smart-editor.js?v=2-hms'])assert(cached.includes(p),'Missing duration offline resource '+p);

await import('./test_gym_workout_fit.mjs');
for(const p of ['/gym-workout-fit.js?v=1','/gym-workout-fit-ui.js?v=1','/gym.js?v=10-gymfit'])assert(cached.includes(p),'Missing gym fit offline resource '+p);

await import('./test_workout_library.mjs');

await import('./test_stretching.mjs');

await import('./test_workout_library_integrated.mjs');
assert(cached.includes("/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-gympass3-bottomnav1-autosave1-conflict1-catalogschedule5-pwacanonical1-acl1-gymqr05b-analyticsgate1-aggregateon1-hms1-library55-stretch-gymfit-hms1"));

await import('./test_workout_catalog_2.mjs');
for(const p of ["/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-gympass3-bottomnav1-autosave1-conflict1-catalogschedule5-pwacanonical1-acl1-gymqr05b-analyticsgate1-aggregateon1-hms1-library55-stretch-gymfit-hms1-catalog2","/workout-library.js?v=1","/workout-library-ui.js?v=1","/workout-library.css?v=1"])assert(cached.includes(p));

for(const p of ["/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-gympass3-bottomnav1-autosave1-conflict1-catalogschedule5-pwacanonical1-acl1-gymqr05b-analyticsgate1-aggregateon1-hms1-library55-stretch-gymfit-hms1-catalog2-covers1","/workout-library-ui.js?v=2-covers","/workout-library.css?v=2-covers","/catalog-covers/flex.webp","/catalog-covers/jump.webp","/catalog-covers/pushup.webp","/catalog-covers/squat.webp","/catalog-covers/stretch.webp","/catalog-covers/thumb.webp","/catalog-covers/warmup.webp"])assert(cached.includes(p),'Missing catalog cover cache '+p);

await import('./test_workout_library_map.mjs');
for(const p of ["/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-gympass3-bottomnav1-autosave1-conflict1-catalogschedule5-pwacanonical1-acl1-gymqr05b-analyticsgate1-aggregateon1-hms1-library55-stretch-gymfit-hms1-catalog2-covers1-maps1","/workout-library-ui.js?v=3-map","/workout-library.css?v=3-map","/plan-map.js?v=3-catalog-preview","/workout-library-map.js?v=1"])assert(cached.includes(p),'Missing catalog map cache '+p);

await import('./test_motion_gym_pass.mjs');
for(const p of ["/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-gympass3-bottomnav1-autosave1-conflict1-catalogschedule5-pwacanonical1-acl1-gymqr05b-analyticsgate1-aggregateon1-hms1-library55-stretch-gymfit-hms1-catalog2-covers1-maps1-motionpass1","/gym.js?v=11-motion-pass","/gym.css?v=3-motion-pass","/motion-gym-pass.js?v=1","/motion-gym-pass-engine.js?v=1"])assert(cached.includes(p));

for(const p of ["/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-gympass3-bottomnav1-autosave1-conflict1-catalogschedule5-pwacanonical1-acl1-gymqr05b-analyticsgate1-aggregateon1-hms1-library55-stretch-gymfit-hms1-catalog2-covers1-maps1-motionpass1-motionsettings1","/settings-ui.js?v=6-motion","/gym.css?v=4-motion-settings","/motion-gym-pass.js?v=2-settings","/motion-gym-pass-engine.js?v=2"])assert(cached.includes(p));

await import('./test_motion_calibration.mjs');
for(const p of ["/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-gympass3-bottomnav1-autosave1-conflict1-catalogschedule5-pwacanonical1-acl1-gymqr05b-analyticsgate1-aggregateon1-hms1-library55-stretch-gymfit-hms1-catalog2-covers1-maps1-motionpass1-motionsettings1-motioncalibration1","/motion-gym-pass.js?v=3-calibration","/motion-calibration.js?v=1"])assert(cached.includes(p));

for(const p of ["/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-gympass3-bottomnav1-autosave1-conflict1-catalogschedule5-pwacanonical1-acl1-gymqr05b-analyticsgate1-aggregateon1-hms1-library55-stretch-gymfit-hms1-catalog2-covers1-maps1-motionpass1-motionsettings1-motioncalibration1-longaxis1","/motion-gym-pass.js?v=4-long-axis","/motion-gym-pass-engine.js?v=3-long-axis","/motion-calibration.js?v=2-long-axis"])assert(cached.includes(p));

// The two signup paths share one explicit consent, not three mandatory toggles.
import {signupConsentField,signupLegalNotice} from '../www/mysportdairy.ru/yandex-login.js';
const signupField=signupConsentField(),signupNote=signupLegalNotice();
assert.equal((signupField.match(/type="checkbox"/g)||[]).length,1);
assert.match(signupField,/name="consent" required/);
assert.doesNotMatch(signupField,/\bchecked\b/);
assert.match(signupField,/href="\/legal\/consent\.html"/);
assert.match(signupNote,/href="\/legal\/terms\.html"/);
assert.match(signupNote,/href="\/legal\/privacy\.html"/);
assert.doesNotMatch(signupNote,/type="checkbox"/);
const compactHtml=fs.readFileSync(web+'/index.html','utf8');
for(const match of compactHtml.matchAll(/(?:src|href)="\.([^"]+-compactlegal1)"/g))assert(cached.includes(match[1]),'Missing compact signup cache '+match[1]);
assert(cached.includes('/yandex-login.js?v=6-compact-legal'));
console.log('COMPACT_SIGNUP_LEGAL_UI_OK');

const optionalPhotoConsent=signupConsentField({consentMode:'optional-photo'});
assert.equal((optionalPhotoConsent.match(/type="checkbox"/g)||[]).length,1);
assert.doesNotMatch(optionalPhotoConsent,/\b(?:required|checked)\b/);
assert.match(optionalPhotoConsent,/href="\/legal\/photo-consent\.html"/);
assert(cached.includes('/yandex-login.js?v=7-photo-consent'));
assert(cached.includes("/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-gympass3-bottomnav1-autosave1-conflict1-catalogschedule5-pwacanonical1-acl1-gymqr05b-analyticsgate1-aggregateon1-hms1-library55-stretch-gymfit-hms1-catalog2-covers1-maps1-motionpass1-motionsettings1-motioncalibration1-longaxis1-relativepose1-motionresume1-compactlegal1-photoconsent1"));
console.log('OPTIONAL_PHOTO_SIGNUP_UI_OK');

import {LOCAL_PHOTO_WARNING} from '../www/mysportdairy.ru/local-photo-diary.js';
for(const phrase of ['удалении данных сайта','переустановке браузера','сбросе устройства','автоматической очистке','смене браузера','На сервере резервной копии'])assert(LOCAL_PHOTO_WARNING.includes(phrase),'Missing local data-loss warning: '+phrase);
assert(cached.includes('/local-photo-diary.js?v=1'));
assert(cached.includes('/body.js?v=20261214-overview2-privacy1-retention1-ov3-acl1-local1'));
assert(cached.includes('/body-photos.js?v=20261214-retention1-local1'));
const localPhotoSource=fs.readFileSync(web+'/local-photo-diary.js','utf8');
assert.doesNotMatch(localPhotoSource,/\b(?:fetch|XMLHttpRequest|sendBeacon)\s*\(/);
assert.match(localPhotoSource,/keyPath:\['owner','day','pose'\]/);
console.log('LOCAL_PHOTO_WARNING_AND_ASSETS_OK');

assert(cached.includes('/local-photo-diary.js?v=2-copy'));
assert(cached.includes('/body.js?v=20261214-overview2-privacy1-retention1-ov3-acl1-local2'));
assert(cached.includes("/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-gympass3-bottomnav1-autosave1-conflict1-catalogschedule5-pwacanonical1-acl1-gymqr05b-analyticsgate1-aggregateon1-hms1-library55-stretch-gymfit-hms1-catalog2-covers1-maps1-motionpass1-motionsettings1-motioncalibration1-longaxis1-relativepose1-motionresume1-compactlegal1-photoconsent1-localphotos1-photocopy1"));
assert.match(localPhotoSource,/s\.add\(\{owner,day,pose,blob\}\)/);
console.log('PHOTO_COPY_ASSETS_AND_NO_OVERWRITE_OK');

assert(cached.includes('/local-photo-diary.js?v=3-move'));
assert(cached.includes('/body.js?v=20261214-overview2-privacy1-retention1-ov3-acl1-local3'));
assert(cached.includes("/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-gympass3-bottomnav1-autosave1-conflict1-catalogschedule5-pwacanonical1-acl1-gymqr05b-analyticsgate1-aggregateon1-hms1-library55-stretch-gymfit-hms1-catalog2-covers1-maps1-motionpass1-motionsettings1-motioncalibration1-longaxis1-relativepose1-motionresume1-compactlegal1-photoconsent1-localphotos1-photocopy1-photomove1"));
console.log('PHOTO_MOVE_ASSETS_OK');

assert(cached.includes('/privacy.js?v=4-photo-consent'));
assert(cached.includes("/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-gympass3-bottomnav1-autosave1-conflict1-catalogschedule5-pwacanonical1-acl1-gymqr05b-analyticsgate1-aggregateon1-hms1-library55-stretch-gymfit-hms1-catalog2-covers1-maps1-motionpass1-motionsettings1-motioncalibration1-longaxis1-relativepose1-motionresume1-compactlegal1-photoconsent1-localphotos1-photocopy1-photomove1-consenthistory1"));
console.log('PHOTO_CONSENT_HISTORY_ASSETS_OK');

execFileSync('php',['scripts/test-photo-cipher.php'],{stdio:'inherit'});

execFileSync('php',['scripts/test-backup-cipher.php'],{stdio:'inherit'});

execFileSync('php',['-l','scripts/photo-security-preflight.php'],{stdio:'inherit'});

assert(cached.includes('/yandex-login.js?v=8-photo-document'));
assert(cached.includes("/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-gympass3-bottomnav1-autosave1-conflict1-catalogschedule5-pwacanonical1-acl1-gymqr05b-analyticsgate1-aggregateon1-hms1-library55-stretch-gymfit-hms1-catalog2-covers1-maps1-motionpass1-motionsettings1-motioncalibration1-longaxis1-relativepose1-motionresume1-compactlegal1-photoconsent1-localphotos1-photocopy1-photomove1-consenthistory1-photodoc1"));

assert(cached.includes("/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-gympass3-bottomnav1-autosave1-conflict1-catalogschedule5-pwacanonical1-acl1-gymqr05b-analyticsgate1-aggregateon1-hms1-library55-stretch-gymfit-hms1-catalog2-covers1-maps1-motionpass1-motionsettings1-motioncalibration1-longaxis1-relativepose1-motionresume1-compactlegal1-photoconsent1-localphotos1-photocopy1-photomove1-consenthistory1-photodoc1-photopermission1"));
assert(cached.includes("/body.js?v=20261214-overview2-privacy1-retention1-ov3-acl1-local3-photopermission1"));
const photoPermissionBody=fs.readFileSync(new URL('../www/mysportdairy.ru/body.js',import.meta.url),'utf8');
assert(photoPermissionBody.includes('data-photo-permission-notice'));
assert(photoPermissionBody.includes('href="#settings-privacy"'));
console.log('PHOTO_PERMISSION_ENTRY_OK');

const privacyUi=fs.readFileSync(path.join(web,'privacy.js'),'utf8');
assert(privacyUi.includes("consent.documents?.path==='/legal/photo-consent.html'"),'Photo settings must link to the dedicated consent document');
assert(privacyUi.includes("a.href='/legal/photo-consent.html'"),'Photo consent link must not point to general consent');
assert(cached.includes('/privacy.js?v=5-photo-document'),'Missing dedicated photo-consent UI offline asset');
const shellHtml=fs.readFileSync(path.join(web,'index.html'),'utf8');
const shellApp=shellHtml.match(/src="\\.\\/(app\\.js\\?[^"]+)"/)?.[1];
assert(shellApp&&cached.includes('/'+shellApp),'Current app shell must be precached');
