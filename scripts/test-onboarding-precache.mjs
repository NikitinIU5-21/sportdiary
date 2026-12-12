import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const root=new URL('../www/mysportdairy.ru/',import.meta.url);
const origin='https://fixture.invalid';
const pathOf=url=>url.pathname+url.search;
test('all static module imports reachable from app entry are in the exact PWA cache',async()=>{
 const sw=await readFile(new URL('sw.js',root),'utf8');
 // Evaluate only the checked-in static cache list, never the service worker handlers.
 const prefix=sw.slice(0,sw.indexOf('self.addEventListener('));
 const assets=new Set(runInNewContext(prefix+'\nassets;'));
 const html=await readFile(new URL('index.html',root),'utf8');
 const entry=html.match(/<script\s+type="module"\s+src="([^"]+)"/)?.[1];
 assert.ok(entry,'app module entry');
 const pending=[new URL(entry,origin+'/')],visited=new Set(),missing=[];
 while(pending.length){
  const u=pending.pop(),path=pathOf(u);
  if(visited.has(path))continue;visited.add(path);
  if(!assets.has(path))missing.push(path);
  const source=await readFile(new URL(u.pathname.slice(1),root),'utf8');
  // Local static import/export declarations; dynamic feature modules are lazy.
  for(const match of source.matchAll(/(?:^\s*import\s+(?:[^;'"]*?\s+from\s+)?|^\s*export\s+[^;'"]*?\s+from\s+)['"](\.{1,2}\/[^'"]+)['"]/gm)){
   pending.push(new URL(match[1],u));
  }
 }
 assert.ok(visited.size>20,'must check the actual graph, not just the entry');
 assert.deepEqual(missing.sort(),[],'module URLs missing from precache (including query versions)');
 for(const match of html.matchAll(/<link\s+rel="stylesheet"\s+href="([^"]+)"/g))assert.ok(assets.has(pathOf(new URL(match[1],origin+'/'))),'missing stylesheet '+match[1]);
});
