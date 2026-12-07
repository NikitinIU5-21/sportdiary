import * as T from "../vendor/three.module.js";
import { GLTFLoader } from "../vendor/GLTFLoader.js";
import { structure } from "./catalog.js";

// Atlas geometry is shared across view instances. Materials remain instance-owned.
const sources = new Map();
const loader = new GLTFLoader();
const cacheName = "lift-anatomy-atlas-20261204-atlas2";
export const qualities = { low:"Низкое", medium:"Среднее", high:"Высокое", ultra:"Ультра" };
export function qualityLevel() {
  const compact = window.matchMedia("(max-width: 700px)").matches;
  const limited = navigator.deviceMemory && navigator.deviceMemory <= 4;
  return compact || limited ? "medium" : "high";
}
export const pixelRatio = { low:.75, medium:1, high:1.55, ultra:2.5 };

async function readAtlas(sex) {
  const url = new URL(sex+".glb",import.meta.url).href;
  const cache = await globalThis.caches?.open(cacheName).catch(()=>null);
  const stored = await cache?.match(url).catch(()=>null);
  const response = stored ?? await fetch(url);
  if (!response.ok) throw new Error("Анатомический атлас недоступен.");
  const backup = !stored && cache ? response.clone() : null;
  const {scene} = await loader.parseAsync(await response.arrayBuffer(),new URL(".",url).href);
  if (backup) await cache.put(url,backup).catch(()=>{});
  scene.traverse(mesh=>{
    if (!mesh.isMesh) return;
    mesh.userData.detail = mesh.userData.muscleId ? structure(mesh.userData) : null;
    mesh.geometry.computeBoundingBox();
    if (mesh.userData.muscleId) addFiberCoordinates(mesh.geometry);
  });
  return scene;
}

function asset(sex) {
  if (!sources.has(sex)) sources.set(sex,readAtlas(sex).catch(error=>{sources.delete(sex);throw error;}));
  return sources.get(sex);
}

function addFiberCoordinates(geometry) {
  const points=geometry.attributes.position;
  const center=geometry.boundingBox.getCenter(new T.Vector3());
  const point=new T.Vector3();
  const tensor=new T.Matrix3().set(0,0,0,0,0,0,0,0,0).elements;
  for(let i=0;i<points.count;i++){
    point.fromBufferAttribute(points,i).sub(center);
    const {x,y,z}=point;
    tensor[0]+=x*x; tensor[1]+=x*y; tensor[2]+=x*z;
    tensor[4]+=y*y; tensor[5]+=y*z; tensor[8]+=z*z;
  }
  tensor[3]=tensor[1]; tensor[6]=tensor[2]; tensor[7]=tensor[5];
  const covariance=new T.Matrix3().fromArray(tensor);
  const axis=new T.Vector3(.73,.61,.29);
  for(let i=0;i<12;i++)axis.applyMatrix3(covariance).normalize();
  const cross=new T.Vector3(1,.1,.4);
  for(let i=0;i<12;i++){
    cross.applyMatrix3(covariance);
    cross.addScaledVector(axis,-cross.dot(axis)).normalize();
  }
  const sideways=new T.Vector3().crossVectors(axis,cross);
  const uv=new Float32Array(points.count*2);
  for(let i=0;i<points.count;i++){
    point.fromBufferAttribute(points,i).sub(center);
    // Slight curvature gives the surface detail a wrap near the flanks.
    uv[2*i]=(cross.dot(point)+sideways.dot(point)*.36)*9;
    uv[2*i+1]=axis.dot(point)*5;
  }
  geometry.setAttribute("uv",new T.BufferAttribute(uv,2));
}

let fibers;
function fiberTextures(){
  if(fibers)return fibers;
  const size=128, height=new Uint8Array(size*size*4), tint=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++){
    for(let x=0;x<size;x++){
      const u=x/size*Math.PI*2,v=y/size*Math.PI*2;
      const wave=u+.043*Math.sin(v)+.02*Math.sin(3*v+2*u);
      const rib=Math.cos(21*wave)*.66+Math.sin(15*wave+v)*.24+Math.cos(33*wave-v)*.1;
      const i=(y*size+x)*4;
      height[i]=height[i+1]=height[i+2]=128+92*rib;
      tint[i]=tint[i+1]=tint[i+2]=237+17*rib;
      height[i+3]=tint[i+3]=255;
    }
  }
  const textures=[height,tint].map(pixels=>{
    const texture=new T.DataTexture(pixels,size,size);
    texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.magFilter=T.LinearFilter;
    texture.minFilter=T.LinearMipmapLinearFilter;
    texture.generateMipmaps=true;
    texture.needsUpdate=true;
    return texture;
  });
  fibers={bump:textures[0],diffuse:textures[1]};
  return fibers;
}

const warm=new T.Color("#b65950");
const faded=new T.Color("#623d41");
const accent=new T.Color("#f58b61");
const cold=new T.Color("#73404b");
const heat=new T.Color("#fa6746");
const matByType={
  bone:{color:0xb8a5a0,roughness:.82},
  connective:{color:0xd9c4a8,roughness:.83},
  context:{color:0x9b655d,roughness:.82}
};

export async function makeAtlas(sex) {
  const model=(await asset(sex)).clone(true);
  const muscles=[], support=[];
  const materials=new Map();
  function material(type){
    if (!materials.has(type)) {
      const props=matByType[type] ?? {color:0xffffff,roughness:.67};
      materials.set(type,new T.MeshStandardMaterial(props));
    }
    return materials.get(type);
  }
  model.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const {detail,contextType}=mesh.userData;
    if(detail){
      mesh.material=material("normal");
      muscles.push(mesh);
    }else{
      mesh.material=material(contextType==="bone"||contextType==="connective"?contextType:"context");
      support.push(mesh);
    }
  });
  return {
    model,
    structures:muscles.map(mesh=>mesh.userData.detail).filter(detail=>detail.id),
    update({deep,mode,selected,load,quality,anatomyFocus=false}){
      const texture=quality==="high"||quality==="ultra";
      const scores=load.muscleScores??load;
      const max=Math.max(1,...Object.values(scores));
      const loadMode=mode==="load";
      const color=new T.Color();
      for(const mesh of muscles){
        const detail=mesh.userData.detail;
        mesh.visible=detail.deep===deep&&(!anatomyFocus||detail.id===selected);
        if (!mesh.visible) continue;
        const chosen=detail.id&&detail.id===selected;
        const group=load.muscleScores?detail.id?.replace(/_(left|right)$/,"")??"":detail.loadGroup??"";
        const role=chosen?"selected":loadMode?"load-"+group:selected?"dim":"normal";
        const mat=material(role);
        if(chosen)color.copy(accent);
        else if(loadMode&&load.planPalette){const ratio=(scores[group]??0)/(Math.max(0,...Object.values(scores))||1);color.set(ratio===0?"#55555b":ratio>=.67?"#ef4444":ratio>=.34?"#f97316":"#eab308");}
        else if(loadMode)color.copy(cold).lerp(heat,(scores[group]??0)/max);
        else color.copy(selected?faded:warm);
        mat.color.copy(color);
        mat.emissive.set(chosen ? 0x7d2d17 : 0x000000);
        mat.emissiveIntensity=chosen?.25:0;
        mat.roughness=quality==="ultra"?.56:.69;
        const surface=texture?fiberTextures():null;
        const bump=surface?.bump??null;
        if(mat.bumpMap!==bump){mat.bumpMap=bump;mat.map=surface?.diffuse??null;mat.needsUpdate=true;}
        mat.bumpScale=quality==="ultra"?.0055:.0036;
        mesh.material=mat;
      }
      for(const mesh of support){
        const {contextType}=mesh.userData;
        mesh.visible=!anatomyFocus&&(contextType==="bone"||(!deep&&["muscle","connective"].includes(contextType)));
      }
    },
    pick(ray){
      return ray.intersectObjects(muscles.filter(m=>m.visible&&m.userData.detail.id),false)[0]?.object.userData.detail.id;
    },
    boundsFor(id){ return muscles.find(m=>m.userData.detail.id===id)?.geometry.boundingBox; },
    angleFor(id){
      const mesh=muscles.find(m=>m.userData.detail.id===id);
      if (!mesh)return 0;
      const {x,z}=mesh.geometry.boundingBox.getCenter(new T.Vector3());
      return Math.abs(x)>.16&&Math.abs(z)<.08 ? (x>0?60:300) : z<-.035?180:0;
    },
    dispose(){ for(const mat of materials.values())mat.dispose(); }
  };
}
