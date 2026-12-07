import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildSurface,correctSurface,fitLayers} from '../www/mysportdairy.ru/avatar/wardrobe/surface-fit.js';
const f=v=>Float32Array.from(v),u=v=>Uint32Array.from(v);
const plane=buildSurface(f([-1,-1,0,1,-1,0,0,1,0]),u([0,1,2]));
assert.ok(Math.abs(plane.nearest([0,0,-.005]).signed+.005)<1e-7);
const pos=f([0,0,-.005,.1,0,.02,0,0,-.05]),n=f([0,0,1,0,0,1,0,0,1]);
const stats=correctSurface(pos,n,[{tree:plane}]);
assert.equal(stats.initialViolations,2);assert.equal(stats.corrected,2);assert.equal(stats.unresolved,1);
assert.ok(Math.abs(pos[2]-.002)<1e-6);assert.ok(Math.abs(pos[5]-.02)<1e-6);
assert.ok(stats.maxShiftMm<=25.001);assert.ok(pos[8]<0);
const lower={slot:'underTop',positions:f([-.1,-.1,.003,.1,-.1,.003,0,.1,.003]),normals:f([0,0,1,0,0,1,0,0,1]),indices:u([0,1,2])};
const top={slot:'top',positions:f([-.03,-.03,.002,.03,-.03,.002,0,.03,.002]),normals:f([0,0,1,0,0,1,0,0,1]),indices:u([0,1,2])};
const result=fitLayers({positions:f([-1,-1,0,1,-1,0,0,1,0]),indices:u([0,1,2])},[top,lower]);
assert.equal(result[1].slot,'top');assert.equal(result[1].stats.unresolved,0);assert.ok(result[1].positions[2]>.004);
const root=new URL('../www/mysportdairy.ru/avatar/wardrobe/',import.meta.url);
const cat=JSON.parse(readFileSync(new URL('catalog.json',root)));
let cases=0,vertices=0,before=0,after=0,unmatched=0;const issues=[];
for(const gender of ['male','female']){
  const glb=readFileSync(new URL('avatar-'+gender+'-lite.glb',root));
  const jsonLen=glb.readUInt32LE(12),j=JSON.parse(glb.subarray(20,20+jsonLen)),bin=glb.subarray(28+jsonLen);
  const accessor=i=>{
    const a=j.accessors[i];assert.equal(a.componentType,5126);assert.equal(a.type,'VEC3');
    const out=new Float32Array(a.count*3);
    if(a.bufferView!==undefined){const v=j.bufferViews[a.bufferView],offset=(v.byteOffset||0)+(a.byteOffset||0),stride=v.byteStride||12;for(let n=0;n<a.count;n++)for(let k=0;k<3;k++)out[n*3+k]=bin.readFloatLE(offset+n*stride+k*4);}
    if(a.sparse){const sp=a.sparse,ix=sp.indices,values=sp.values,io=(j.bufferViews[ix.bufferView].byteOffset||0)+(ix.byteOffset||0),vo=(j.bufferViews[values.bufferView].byteOffset||0)+(values.byteOffset||0);const spec={5121:[1,'readUInt8'],5123:[2,'readUInt16LE'],5125:[4,'readUInt32LE']}[ix.componentType];assert.ok(spec);
      for(let n=0;n<sp.count;n++){const id=bin[spec[1]](io+n*spec[0]);assert.ok(id<a.count);for(let k=0;k<3;k++)out[id*3+k]=bin.readFloatLE(vo+n*12+k*4);}
    }
    return out;
  };
  const mesh=j.meshes.find(m=>m.name==='body-'+gender),primitive=mesh.primitives[0],base=accessor(primitive.attributes.POSITION);
  const indexFile=readFileSync(new URL('fit/'+gender+'-body-indices.bin',root)),indices=u(Array.from({length:indexFile.length/4},(_,i)=>indexFile.readUInt32LE(i*4)));
  for(const shape of ['base','shape_slim','shape_athletic','shape_massive']){
    const delta=new Float32Array(base.length),body=base.slice();
    if(shape!=='base'){
      const i=mesh.extras.targetNames.indexOf(shape);assert.ok(i>=0);const morph=accessor(primitive.targets[i].POSITION);
      for(let k=0;k<delta.length;k++){delta[k]=morph[k]*.65;body[k]+=delta[k];}
    }
    const tree=buildSurface(body,indices);
    for(const it of cat.filter(x=>x.fit[gender]&&['underTop','underBottom','underOutfit','socks','arms','top','bottom','outfit','shoes'].includes(x.slot))){
      const buf=readFileSync(new URL('fit/'+gender+'-'+it.id+'.bin',root)),count=buf.length/56;
      const p=new Float32Array(count*3),norm=new Float32Array(count*3);
      for(let i=0;i<count;i++)for(let k=0;k<3;k++){
        const q=i*3+k;let d=0;
        for(let l=0;l<4;l++)d+=buf.readFloatLE(count*28+(i*4+l)*4)*delta[buf.readUInt32LE(count*12+(i*4+l)*4)*3+k];
        p[q]=buf.readFloatLE(q*4)+d;norm[q]=buf.readFloatLE(count*44+q*4);
      }
      const m=correctSurface(p,norm,[{tree}]);assert.ok(p.every(Number.isFinite));assert.ok(m.maxShiftMm<=25.01);assert.ok(m.unresolved<=m.initialViolations);
      cases++;vertices+=count;before+=m.initialViolations;after+=m.unresolved;unmatched+=m.unmatched;if(m.unresolved||m.unmatched)issues.push({gender,shape,id:it.id,vertices:count,unresolved:m.unresolved,unmatched:m.unmatched,deepestMm:+m.deepestMm.toFixed(2)});
    }
  }
}
assert.ok(cases>400);assert.ok(after<before,'No improvement');
console.log('SURFACE_FIT_AUDIT',JSON.stringify({cases,vertices,before,after,unmatched}));

console.log('SURFACE_FIT_WORST',JSON.stringify(issues.sort((a,b)=>b.unresolved-a.unresolved||b.deepestMm-a.deepestMm).slice(0,20)));
