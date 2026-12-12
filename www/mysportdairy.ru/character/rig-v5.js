// 5.0 experimental shared rig. Original flattened sprites are immutable.
// Explicitly authored, registered layer textures can share the same geometry.
import {createMesh,boundedPose,fitFrame} from './mesh-renderer.js?v=2';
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
export function solveRig(binding,motion,ms){
 if(!Object.hasOwn(motions,motion)||!Number.isFinite(ms))throw Error('Unknown motion');
 const result=boundedPose(binding.mesh,samplePose(motion,ms));
 const W=binding.rig.width+180,H=binding.rig.height+130;
 // Keep the full shared coordinate system, independent of which outfit is active.
 const fit=fitFrame(result.positions,W,H,90,65);
 for(let i=0;i<result.positions.length;i+=2){const p=fit([result.positions[i],result.positions[i+1]]);result.positions[i]=p[0];result.positions[i+1]=p[1];}
 return {positions:result.positions,scale:result.scale,stats:result.stats,width:W,height:H};
}
export async function decodeLayer(rig,src,id,kind='composite'){
 const image=new Image();const ready=new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('Layer load failed'));});image.src=src;await ready;
 if(image.naturalWidth!==rig.width||image.naturalHeight!==rig.height)throw Error('Uncalibrated source size '+id);
 const canvas=document.createElement('canvas');canvas.width=rig.width;canvas.height=rig.height;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
 return bindLayer(rig,{id,kind,width:canvas.width,height:canvas.height,rgba:ctx.getImageData(0,0,canvas.width,canvas.height).data});
}
