// 5.0 experimental shared rig. Original flattened sprites are immutable.
// Explicitly authored, registered layer textures can share the same geometry.
import {createMesh,boundedPose,poseVertices,fitFrame} from './mesh-renderer.js?v=2';
import {motions,samplePose} from './motions.js?v=1';
export const channelNames=Object.freeze(['shoulderL','shoulderR','elbowL','elbowR','hipL','hipR','kneeL','kneeR','torso','lift','breath','head']);
const kinds=new Set(['composite','skin','garment','face','accessory']);
export function createSharedRig(rig){
 if(!rig||!Number.isInteger(rig.w)||!Number.isInteger(rig.h)||rig.w<32||rig.h<32||rig.w>1024||rig.h>1024||rig.pivots?.length!==4||rig.limbs?.length!==4)throw Error('Invalid shared rig');
 const mesh=createMesh(rig);
 return {mesh,width:rig.w,height:rig.h,channels:channelNames};
}
export function bindLayer(rig,{id,kind,width,height,rgba}){
 if(typeof id!=='string'||!id||!kinds.has(kind)||width!==rig.width||height!==rig.height||!(rgba instanceof Uint8Array||rgba instanceof Uint8ClampedArray)||rgba.length!==width*height*4)throw Error('Layer must match the calibrated rig');
 // Conservative alpha coverage: keep every triangle whose source bounding box
 // touches any visible pixel, including a margin for texture interpolation.
 const stride=width+1,sum=new Uint32Array(stride*(height+1));let pixels=0;
 for(let y=0;y<height;y++){let row=0;for(let x=0;x<width;x++){const visible=rgba[(y*width+x)*4+3]>0?1:0;row+=visible;pixels+=visible;sum[(y+1)*stride+x+1]=sum[y*stride+x+1]+row;}}
 if(!pixels)throw Error('Empty layer '+id);
 const {verts,indices}=rig.mesh,faces=[];
 for(let i=0;i<indices.length;i+=3){const v=[verts[indices[i]],verts[indices[i+1]],verts[indices[i+2]]];
  const x0=Math.max(0,Math.floor(Math.min(...v.map(p=>p.x)))-2),x1=Math.min(width,Math.ceil(Math.max(...v.map(p=>p.x)))+2);
  const y0=Math.max(0,Math.floor(Math.min(...v.map(p=>p.y)))-2),y1=Math.min(height,Math.ceil(Math.max(...v.map(p=>p.y)))+2);
  if(sum[y1*stride+x1]-sum[y0*stride+x1]-sum[y1*stride+x0]+sum[y0*stride+x0]>0)faces.push(i/3);
 }
 return {id,kind,width,height,rgba:new Uint8Array(rgba),faces:Uint16Array.from(faces),pixels,rig};
}
export function composeRig(rig,layers){
 if(!Array.isArray(layers)||!layers.length||layers.some(l=>l.rig!==rig)||new Set(layers.map(l=>l.id)).size!==layers.length)throw Error('Incompatible rig layers');
 const flat=layers.some(l=>l.kind==='composite');
 if(flat&&layers.length!==1||!flat&&layers.filter(l=>l.kind==='skin').length!==1)throw Error('A flattened image cannot be mixed with modular body layers');
 const order={skin:0,garment:1,face:2,accessory:3,composite:0};
 const ordered=layers.slice().sort((a,b)=>order[a.kind]-order[b.kind]);
 const ids=[...new Set(ordered.flatMap(l=>Array.from(l.faces)))].sort((a,b)=>a-b);
 const indices=Uint16Array.from(ids.flatMap(i=>Array.from(rig.mesh.indices.subarray(i*3,i*3+3))));
 return {rig,layers:ordered,mesh:{...rig.mesh,indices},mode:flat?'composite':'modular',visibleFaces:ids.length};
}
// Independent articulation groups. Keep the existing guard limits; compare
// against the globally attenuated pose before improving any single group.
const groups=[[0,2],[1,3],[4,6],[5,7],[11]];
// Reference geometry is constant across the candidate search.
export function prepareGeometryGuard(indices,base){
 const refs=new Float64Array(indices.length/3*4);
 for(let i=0,k=0;i<indices.length;i+=3,k+=4){
  const a=indices[i]*2,b=indices[i+1]*2,d=indices[i+2]*2;
  const bx=base[b]-base[a],by=base[b+1]-base[a+1],cx=base[d]-base[a],cy=base[d+1]-base[a+1];
  refs[k]=1/(bx*cy-by*cx);refs[k+1]=1/(bx*bx+by*by||1);refs[k+2]=1/(cx*cx+cy*cy||1);refs[k+3]=1/((bx-cx)**2+(by-cy)**2||1);
 }
 return {indices,refs};
}
export function geometryStats(guard,out,{fast=false}={}){
 const {indices,refs}=guard;let min=Infinity,max=0,stretch2=0,checked=0;
 for(let i=0,k=0;i<indices.length;i+=3,k+=4){
  const a=indices[i]*2,b=indices[i+1]*2,d=indices[i+2]*2;
  const ux=out[b]-out[a],uy=out[b+1]-out[a+1],vx=out[d]-out[a],vy=out[d+1]-out[a+1];
  const ratio=(ux*vy-uy*vx)*refs[k];min=Math.min(min,ratio);max=Math.max(max,ratio);
  stretch2=Math.max(stretch2,(ux*ux+uy*uy)*refs[k+1],(vx*vx+vy*vy)*refs[k+2],((ux-vx)**2+(uy-vy)**2)*refs[k+3]);checked++;
  if(fast&&(!Number.isFinite(min)||min<.30||max>2.4||stretch2>1.85**2))return {ok:false,checked};
 }
 const stretch=Math.sqrt(stretch2);
 return {min,max,stretch,ok:Number.isFinite(min)&&min>=.30&&max<=2.4&&stretch<=1.85,checked};
}
export function weightedArticulation(pose,scales){
 const weights=groups.map(g=>g.reduce((n,i)=>n+Math.abs(pose[i]),0)),total=weights.reduce((a,b)=>a+b,0);
 return total?weights.reduce((n,w,i)=>n+w*scales[i],0)/total:1;
}
export function articulateRig(binding,pose){
 const mesh=binding.mesh,rigid=pose.map((v,i)=>i>=8&&i<=10?v:0);
 const base=poseVertices(mesh,rigid),legacy=boundedPose(mesh,pose),guard=prepareGeometryGuard(mesh.indices,base);
 // Use linear displacement contributions: torso transform is common and each
 // group acts independently except the shared head transformation. We evaluate
 // the actual combined candidate rather than relying on that approximation.
 let scales=groups.map(()=>legacy.scale);
 const get=values=>poseVertices(mesh,pose.map((v,i)=>{const g=groups.findIndex(indices=>indices.includes(i));return g<0?v:v*values[g];}));
 let positions=get(scales),stats=geometryStats(guard,positions);
 // Angular interpolation can be less safe than the old linear interpolation.
 // Fall back to the proven solution rather than weakening the geometry guard.
 if(!stats.ok){scales=groups.map(()=>0);positions=get(scales);stats=geometryStats(guard,positions);}
 const active=groups.map(g=>g.some(i=>Math.abs(pose[i])>.001));
 for(let pass=0;pass<2;pass++)for(let g=0;g<groups.length;g++){
  if(!active[g])continue;
  let lo=scales[g],hi=1,best=positions,bestStats=stats;
  for(let n=0;n<6;n++){
   const k=n===0?hi:(lo+hi)/2,trial=scales.slice();trial[g]=k;
   const candidate=get(trial),quality=geometryStats(guard,candidate,{fast:true});
   if(quality.ok){lo=k;best=candidate;bestStats=quality;if(k===1)break;}else hi=k;
  }
  scales[g]=lo;positions=best;stats=bestStats;
 }
 const sum=(values)=>values.reduce((n,x,i)=>n+(active[i]?x:0),0);
 const count=active.filter(Boolean).length;
 const gain=count?sum(scales)/count:1;
 // Do not replace the legacy result with a worse mean articulation.
 const legacyScales=groups.map(()=>legacy.scale),weighted=weightedArticulation(pose,scales),legacyWeighted=weightedArticulation(pose,legacyScales);
 if(!stats.ok||gain+1e-6<legacy.scale||weighted+1e-6<legacyWeighted)return {...legacy,legacyScale:legacy.scale,weightedScale:legacyWeighted,legacyWeighted,groupScales:legacyScales,mode:'linear-fallback'};
 return {positions,scale:gain,weightedScale:weighted,legacyWeighted,stats,legacyScale:legacy.scale,groupScales:scales,mode:'independent'};
}
export function solveRig(binding,motion,ms){
 if(!Object.hasOwn(motions,motion)||!Number.isFinite(ms))throw Error('Unknown motion');
 const result=articulateRig(binding,samplePose(motion,ms));
 const W=binding.rig.width+180,H=binding.rig.height+130;
 const fit=fitFrame(result.positions,W,H,90,65);
 for(let i=0;i<result.positions.length;i+=2){const p=fit([result.positions[i],result.positions[i+1]]);result.positions[i]=p[0];result.positions[i+1]=p[1];}
 return {positions:result.positions,scale:result.scale,stats:result.stats,legacyScale:result.legacyScale,weightedScale:result.weightedScale,legacyWeighted:result.legacyWeighted,groupScales:result.groupScales,mode:result.mode,width:W,height:H};
}
export async function decodeLayer(rig,src,id,kind='composite'){
 const image=new Image();const ready=new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('Layer load failed'));});image.src=src;await ready;
 if(image.naturalWidth!==rig.width||image.naturalHeight!==rig.height)throw Error('Uncalibrated source size '+id);
 const canvas=document.createElement('canvas');canvas.width=rig.width;canvas.height=rig.height;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
 return bindLayer(rig,{id,kind,width:canvas.width,height:canvas.height,rgba:ctx.getImageData(0,0,canvas.width,canvas.height).data});
}
