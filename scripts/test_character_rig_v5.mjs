import assert from 'node:assert/strict';
import {loadCharacter} from '../www/mysportdairy.ru/character/renderer.js';
import {createSharedRig,bindLayer,composeRig,solveRig,channelNames,prepareGeometryGuard,geometryStats,weightedArticulation} from '../www/mysportdairy.ru/character/rig-v5.js';
const asset=await loadCharacter(2),r=createSharedRig(asset.rig);
assert.equal(channelNames.length,12);
for(const source of asset.sprites){const p=Buffer.from(source.split(',')[1],'base64');assert.equal(p.readUIntLE(24,3)+1,r.width);assert.equal(p.readUIntLE(27,3)+1,r.height);}
function texture(x0,y0,x1,y1,color){const rgba=new Uint8Array(r.width*r.height*4);for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)rgba.set(color,(y*r.width+x)*4);return rgba;}
const skin=bindLayer(r,{id:'skin',kind:'skin',width:r.width,height:r.height,rgba:texture(80,30,160,480,[221,160,120,255])});
const garment=bindLayer(r,{id:'shirt',kind:'garment',width:r.width,height:r.height,rgba:texture(75,120,165,270,[30,60,180,255])});
const outfit=composeRig(r,[garment,skin]);assert.equal(outfit.mode,'modular');assert.equal(outfit.layers[0],skin);assert.equal(outfit.layers[1],garment);assert(outfit.visibleFaces<r.mesh.indices.length/3);
const saved=skin.rgba.slice();const alternate=bindLayer(r,{id:'shirt2',kind:'garment',width:r.width,height:r.height,rgba:texture(75,120,165,270,[180,30,60,255])});const next=composeRig(r,[skin,alternate]);
for(const name of ['wave','thumb','nod','clap','victory','watch','walk']){const a=solveRig(outfit,name,500),b=solveRig(next,name,500);assert.deepEqual(a.positions,b.positions);assert(a.stats.ok);assert(a.positions.every(Number.isFinite));}
assert.deepEqual(skin.rgba,saved,'Garment substitution cannot modify the skin texture');
assert.throws(()=>composeRig(r,[garment]));assert.throws(()=>bindLayer(r,{id:'wrong',kind:'skin',width:1,height:1,rgba:new Uint8Array(4)}));
console.log('CHARACTER_V5_SHARED_RIG_AND_EXPLICIT_LAYER_CONTRACT_OK');

// Articulation groups must retain the geometry guard for all six hero rigs.
for(let hero=0;hero<3;hero++){
 const a=await loadCharacter(hero),r=createSharedRig(a.rig),rgba=new Uint8Array(r.width*r.height*4);rgba.fill(255);
 const binding=composeRig(r,[bindLayer(r,{id:'fixture',kind:'composite',width:r.width,height:r.height,rgba})]);
 for(const name of ['wave','thumb','watch','victory','walk']){const f=solveRig(binding,name,430);assert(f.stats.ok);assert(f.scale+1e-6>=f.legacyScale);assert(f.groupScales.length===5&&f.groupScales.every(x=>Number.isFinite(x)&&x>=0&&x<=1));}
}
console.log('CHARACTER_V5_INDEPENDENT_ARTICULATION_GUARDS_OK');

import {performance} from 'node:perf_hooks';
const indices=new Uint16Array([0,1,2]),basePoints=new Float32Array([0,0,10,0,0,10]),guard=prepareGeometryGuard(indices,basePoints);
assert(geometryStats(guard,basePoints).ok);
for(const points of [[0,0,0,10,10,0],[0,0,25,0,0,10],[0,0,5,0,0,2]])assert(!geometryStats(guard,new Float32Array(points),{fast:true}).ok);
assert.equal(weightedArticulation([80,0,0,0,0,0,0,0,0,0,0,4],[.1,1,1,1,1]),12/84);
const dense=createSharedRig(asset.rig),flat=new Float32Array(dense.mesh.verts.flatMap(v=>[v.x,v.y])),denseGuard=prepareGeometryGuard(dense.mesh.indices,flat);
function reference(){let min=Infinity,max=0,stretch=0;const idx=dense.mesh.indices;for(let i=0;i<idx.length;i+=3){const a=idx[i]*2,b=idx[i+1]*2,d=idx[i+2]*2;const ux=flat[b]-flat[a],uy=flat[b+1]-flat[a+1],vx=flat[d]-flat[a],vy=flat[d+1]-flat[a+1];const bx=ux,by=uy,cx=vx,cy=vy;const ratio=(ux*vy-uy*vx)/(bx*cy-by*cx);min=Math.min(min,ratio);max=Math.max(max,ratio);stretch=Math.max(stretch,Math.hypot(ux,uy)/(Math.hypot(bx,by)||1),Math.hypot(vx,vy)/(Math.hypot(cx,cy)||1),Math.hypot(ux-vx,uy-vy)/(Math.hypot(bx-cx,by-cy)||1));}return {min,max,stretch};}
const old=reference(),fast=geometryStats(denseGuard,flat);assert(Math.abs(old.min-fast.min)<1e-9&&Math.abs(old.max-fast.max)<1e-9&&Math.abs(old.stretch-fast.stretch)<1e-9);
for(let i=0;i<30;i++){reference();geometryStats(denseGuard,flat);}
const iterations=300;let t0=performance.now();for(let i=0;i<iterations;i++)reference();const referenceMs=performance.now()-t0;t0=performance.now();for(let i=0;i<iterations;i++)geometryStats(denseGuard,flat);const optimizedMs=performance.now()-t0;
console.log('CHARACTER_V5_GUARD_BENCHMARK',JSON.stringify({iterations,triangles:dense.mesh.indices.length/3,referenceMs,optimizedMs}));
console.log('CHARACTER_V5_WEIGHTED_ARTICULATION_OK');
