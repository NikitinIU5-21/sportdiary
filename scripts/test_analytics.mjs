import assert from 'node:assert/strict';
import {createAnalytics,analytics,enabled,pages,goals,counterId,consentValue,setConsent,invalidatesConsent} from '../www/mysportdairy.ru/analytics.js';
assert.equal(enabled,true);
assert.equal(counterId,115065761);
assert.equal(analytics.page('overview'),false);
assert.equal(analytics.goal('workout_complete'),false);
const calls=[];let consent=false;
const a=createAnalytics({active:true,consent:()=>consent,send:v=>calls.push(v)});
assert.equal(a.page('overview'),false);assert.equal(calls.length,0);
consent=true;
assert.equal(a.page('overview'),true);assert.equal(a.page('overview'),false);
assert.equal(a.page('history'),true);assert.equal(a.page('history?login=private'),false);assert.equal(a.goal('workout_complete',{weight:200}),true);
assert.equal(a.goal('arbitrary data'),false);assert.equal(a.page('users'),false);
assert.deepEqual(calls,[{type:'pageview',name:'overview'},{type:'pageview',name:'history'},{type:'goal',name:'workout_complete'}]);
consent=false;assert.equal(a.goal('login_complete'),false);assert.equal(a.page('overview'),false);assert.equal(calls.length,3);
assert.equal(createAnalytics({active:true,consent:()=>true,send:()=>{throw Error('offline');}}).goal('workout_start'),false);
assert(pages.includes('templates'));assert(goals.includes('template_create'));
console.log('ANALYTICS_ALLOWLIST_CONSENT_OK');

const mem=new Map(),storage={getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)};
assert.equal(consentValue('alice',storage),null);assert(setConsent('alice',true,storage));assert.equal(consentValue('alice',storage),true);assert.equal(consentValue('bob',storage),null);assert(setConsent('alice',false,storage));assert.equal(consentValue('alice',storage),false);

assert.equal(setConsent('alice','yes',storage),false);
assert.equal(invalidatesConsent({key:'lift.analytics.consent.v1:alice',newValue:'no'},'alice'),true);
assert.equal(invalidatesConsent({key:'lift.analytics.consent.v1:alice',newValue:null},'alice'),true);
assert.equal(invalidatesConsent({key:null,newValue:null},'alice'),true);
assert.equal(invalidatesConsent({key:'lift.analytics.consent.v1:bob',newValue:'no'},'alice'),false);
assert.equal(invalidatesConsent({key:'lift.analytics.consent.v1:alice',newValue:'yes'},'alice'),false);
console.log('ANALYTICS_SCOPE_REVOCATION_OK');

// The only executable local code in the sandbox is pinned by its exact CSP hash.
const {readFileSync}=await import('node:fs');
const {createHash}=await import('node:crypto');
const frameHtml=readFileSync(new URL('../www/mysportdairy.ru/metrika/frame.html',import.meta.url),'utf8');
const frameSource=readFileSync(new URL('../www/mysportdairy.ru/metrika/frame.js',import.meta.url),'utf8');
const headers=readFileSync(new URL('../www/mysportdairy.ru/.htaccess',import.meta.url),'utf8');
const inline=frameHtml.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.equal(inline,frameSource);
const digest=createHash('sha256').update(inline).digest('base64');
const framePolicy=headers.split("'/metrika/frame.html'")[1];
assert(framePolicy.includes("script-src 'sha256-"+digest+"' https://mc.yandex.ru https://yastatic.net;"));
assert(!framePolicy.includes('unsafe-inline')&&!framePolicy.includes('unsafe-eval')&&!framePolicy.includes('allow-same-origin'));
console.log('METRIKA_CSP_HASH_OK');
