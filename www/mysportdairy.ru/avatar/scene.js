import { makeAtlas, pixelRatio } from "./atlas/view.js?v=20261204-generator1";
import * as T from "./vendor/three.module.js";
import { GLTFLoader } from "./vendor/GLTFLoader.js";
import { OrbitControls } from "./vendor/OrbitControls.js";

const loader = new GLTFLoader();
const assets = new Map();
function modelAsset(model) {
  if (!assets.has(model)) {
    const promise = loader.loadAsync(new URL(model + ".glb", import.meta.url).href)
      .then(({ scene }) => scene.getObjectByProperty("isMesh", true))
      .catch(error => { assets.delete(model); throw error; });
    assets.set(model, promise);
  }
  return assets.get(model);
}

function avatarMaterial(){
  const uniforms = {
    skinColor:{value:new T.Color()}, clothColor:{value:new T.Color()},
    shoeColor:{value:new T.Color(0x28292f)}, garment:{value:0}, showClothes:{value:1}
  };
  const material = new T.MeshStandardMaterial({roughness:.79, side:T.DoubleSide});
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = "varying vec3 restPosition;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\nrestPosition = position;");
    shader.fragmentShader = `varying vec3 restPosition;
      uniform vec3 skinColor, clothColor, shoeColor;
      uniform float garment, showClothes;
      float edge(float x, float cut) { return smoothstep(cut-.002,cut+.002,x); }
      ` + shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
      if (showClothes > .5) {
        float x = abs(restPosition.x), y = restPosition.y;
        float collar = 1.435 + .22 * min(x,.24);
        float sleeves = garment > 1.5 ? .462 : (garment > .5 ? .169 : .255);
        float top = edge(y,garment > .5 && garment < 1.5 ? 1.03 : .935)
          * (1.-edge(y,collar)) * (1.-edge(x,sleeves));
        float bottom = edge(y,garment > 1.5 ? .095 : .65) * (1.-edge(y,1.015)) * (1.-edge(x,.237));
        float shoe = 1.-edge(y,.093);
        diffuseColor.rgb = mix(mix(skinColor,shoeColor,max(bottom,shoe)),clothColor,top);
      }`);
  };
  material.userData.avatarUniforms = uniforms;
  return material;
}

function paint(body, settings) {
  const {skinColor,clothColor,garment}=body.material.userData.avatarUniforms;
  skinColor.value.set(settings.skin);
  clothColor.value.set(settings.clothingColor);
  garment.value={shirt:0,tank:1,long:2}[settings.outfit];
}

function ornament(group, material, size, center, tilt = 0) {
  const mesh = new T.Mesh(new T.SphereGeometry(1,24,16),material);
  mesh.scale.set(...size);
  mesh.position.set(...center);
  mesh.rotation.z = tilt;
  group.add(mesh);
}

function accessories(group, settings) {
  disposeGroup(group);
  const hair = settings.hair !== "none" && new T.MeshStandardMaterial({ color: settings.hairColor, roughness: .88 });
  const graphite = ["glasses","watch"].includes(settings.accessory) && new T.MeshStandardMaterial({color:0x252731, roughness:.62});
  const band = settings.accessory === "band" && new T.MeshStandardMaterial({color:settings.clothingColor});
  const style = settings.hair;
  if (style !== "none") {
    const capHeight = {buzz:.058,crop:.071,swept:.084,bob:.083,bun:.072}[style];
    ornament(group,hair,[.078,capHeight,.096],[0,1.677,.048]);
    if (style === "swept") ornament(group,hair,[.061,.042,.083],[.023,1.717,.061],-.22);
    if (style === "bob") {
      for (const sign of [-1,1]) ornament(group,hair,[.027,.102,.069],[sign*.06,1.603,.018],sign*.06);
    }
    if (style === "bun") ornament(group,hair,[.045,.042,.041],[0,1.701,-.061]);
  }
  if (settings.accessory === "band") ornament(group,band,[.081,.017,.108],[0,1.644,.049]);
  if (settings.accessory === "glasses") {
    for (const sign of [-1,1]) {
      const rim = new T.Mesh(new T.TorusGeometry(.025,.003,8,24),graphite);
      rim.scale.y = .79;
      rim.position.set(sign*.034,1.609,.148);
      group.add(rim);
    }
    ornament(group,graphite,[.015,.002,.003],[0,1.611,.148]);
  }
  if (settings.accessory === "watch") {
    const strap = new T.Mesh(new T.TorusGeometry(.033,.006,8,24),graphite);
    strap.position.set(.429,1.133,.138);
    strap.rotation.y = Math.PI / 2;
    strap.rotation.x = -.52;
    group.add(strap);
    ornament(group,graphite,[.024,.018,.012],[.429,1.145,.171]);
  }
}

function disposeGroup(group) {
  const materials = new Set();
  for (const object of [...group.children]) {
    object.geometry?.dispose();
    if (object.material) materials.add(object.material);
    group.remove(object);
  }
  materials.forEach(material => material.dispose());
}

export function viewer(host, onRegion) {
  const renderer = new T.WebGLRenderer({antialias:true, alpha:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  host.append(renderer.domElement);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(33, 1, .05, 14);
  camera.position.set(0, .94, 3.35);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0,.88,0);
  controls.enablePan = false;
  controls.minDistance = 1.42;
  controls.maxDistance = 5.85;
  controls.update();
  scene.add(new T.HemisphereLight(0xfff0e9,0x9393af,2.1));
  const key = new T.DirectionalLight(0xffefe1,2.2);
  key.position.set(2, 4, 3);
  scene.add(key);
  const rim = new T.DirectionalLight(0xadc4ff,1.4);
  rim.position.set(-2,3,-4);
  scene.add(rim);
  const wear = new T.Group(), marks = new T.Group();
  scene.add(wear,marks);
  let body, requested = 0, currentModel, appearance, disposed = false, pointer, lastMorph;
  const render = () => { if (!disposed) renderer.render(scene,camera); };
  controls.addEventListener("change",render);
  const size = new ResizeObserver(() => {
    const {clientWidth:w,clientHeight:h} = host;
    if (!w || !h) return;
    resize(w,h);
    render();
  });
  size.observe(host);
  let atlas, atlasSex, currentQuality;
  const fill=new T.DirectionalLight(0xffbead,.5);
  fill.position.set(-2,1.8,3);
  scene.add(fill);
  function resize(w,h){
    if (!w || !h) return;
    camera.aspect=w/h;
    camera.fov=Math.max(33,2*Math.atan(Math.tan(33*Math.PI/360)/camera.aspect)*180/Math.PI);
    camera.updateProjectionMatrix();
    renderer.setSize(w,h,false);
  }
  function applyQuality(quality,detailed){
    const setting=quality+(detailed?"-atlas":"-avatar");
    if (currentQuality===setting)return;
    currentQuality=setting;
    renderer.setPixelRatio(Math.min(quality==="ultra"?Math.max(1.65,window.devicePixelRatio||1):window.devicePixelRatio||1,pixelRatio[quality]));
    renderer.toneMapping=T.ACESFilmicToneMapping;
    renderer.toneMappingExposure=detailed?.94:1.13;
    key.intensity=detailed?2.45:2.2;
    rim.intensity=detailed?2.1:1.4;
    fill.intensity=detailed?.72:.12;
    resize(host.clientWidth,host.clientHeight);
  }
  const pointerStart = event => { pointer = [event.clientX,event.clientY]; };
  const pointerEnd = event => {
    if (!atlas?.model.visible || !pointer || Math.hypot(event.clientX-pointer[0],event.clientY-pointer[1]) > 5) return;
    const rect=renderer.domElement.getBoundingClientRect();
    const ray=new T.Raycaster();
    ray.setFromCamera(new T.Vector2((event.clientX-rect.x)/rect.width*2-1,1-(event.clientY-rect.y)/rect.height*2),camera);
    const id=atlas.pick(ray);
    if(id)onRegion(id);
  };
  renderer.domElement.addEventListener("pointerdown",pointerStart);
  renderer.domElement.addEventListener("pointerup",pointerEnd);
  return {
    async update(settings, fit, mode, load, selected, deep,quality,anatomyFocus) {
      const version = ++requested;
      const detailed=mode==="anatomy"||mode==="load";
      applyQuality(quality,detailed);
      if(detailed){
        if(atlasSex!==settings.model){
          const next=await makeAtlas(settings.model);
          if(disposed||version!==requested){next.dispose();return;}
          if(atlas){scene.remove(atlas.model);atlas.dispose();}
          atlas=next; atlasSex=settings.model;
          scene.add(atlas.model);
        }
        if(body)body.visible=false;
        wear.visible=marks.visible=false;
        atlas.model.visible=true;
        atlas.update({deep,mode,selected,load,quality,anatomyFocus});
        render();
        return atlas.structures;
      }
      if(atlas)atlas.model.visible=false;
      marks.visible=true;
      if (currentModel !== settings.model) {
        const source = await modelAsset(settings.model);
        if (disposed || version !== requested) return;
        if (body) { scene.remove(body); body.geometry.dispose(); body.material.dispose(); }
        body = source.clone();
        body.geometry = source.geometry.clone();
        body.material = avatarMaterial();
        body.morphTargetInfluences = [...source.morphTargetInfluences];
        scene.add(body);
        currentModel = settings.model;
        lastMorph = null;
      }
      const weights = {
        massPlus: Math.max(fit.mass,0), massMinus: Math.max(-fit.mass,0),
        musclePlus: Math.max(fit.muscle,0), muscleMinus: Math.max(-fit.muscle,0),
        shoulders: fit.shoulders, chest: fit.chest, waist: fit.waist, hips: fit.hips
      };
      for (const [name,value] of Object.entries(weights)) body.morphTargetInfluences[body.morphTargetDictionary[name]] = value;
      body.visible=true;
      paint(body,settings);
      const look = JSON.stringify([settings.hair,settings.hairColor,settings.accessory,settings.clothingColor]);
      if (look !== appearance) { accessories(wear,settings); appearance = look; }
      wear.visible = mode === "avatar" || mode === "measures";
      const ringKey = JSON.stringify([mode,fit.chest,fit.waist,fit.hips,fit.mass]);
      if (lastMorph !== ringKey) {
        disposeGroup(marks);
        if (mode === "measures") {
          const material = new T.MeshBasicMaterial({color:0xff6680});
          for (const [y,x,z,value] of [[1.24,.185,.126,fit.chest],[1.04,.159,.124,fit.waist],[.88,.184,.146,fit.hips]]) {
            const ring = new T.Mesh(new T.TorusGeometry(1,.018,8,80),material);
            const factor = 1 + .22 * value + .22 * fit.mass;
            ring.rotation.x = Math.PI/2;
            ring.position.y = y;
            ring.scale.set(x*factor,z*factor,.15);
            marks.add(ring);
          }
        }
        lastMorph = ringKey;
      }
      render();
    },
    angle(angle) {
      const radians=angle*Math.PI/180;
      const distance=camera.position.distanceTo(controls.target);
      camera.position.copy(controls.target).add(new T.Vector3(Math.sin(radians)*distance,.06,Math.cos(radians)*distance));
      controls.update();
      render();
    },
    aim(id){if(atlas&&id)this.angle(atlas.angleFor(id));},
    focus(id){
      const bounds=atlas?.boundsFor(id);
      if(!bounds)return;
      const center=bounds.getCenter(new T.Vector3());
      const radius=bounds.getSize(new T.Vector3()).length()/2;
      const direction=camera.position.clone().sub(controls.target).normalize();
      controls.minDistance=.20;
      controls.target.copy(center);
      camera.position.copy(center).addScaledVector(direction,T.MathUtils.clamp(radius*5,.43,1.30));
      controls.update();
      render();
    },
    reset(){
      controls.minDistance=1.42;
      controls.target.set(0,.88,0);
      camera.position.set(0,.94,3.35);
      controls.update();
      render();
    },
    zoom(factor) {
      const direction = camera.position.clone().sub(controls.target);
      direction.setLength(T.MathUtils.clamp(direction.length()*factor,controls.minDistance,controls.maxDistance));
      camera.position.copy(controls.target).add(direction);
      controls.update();
      render();
    },
    dispose() {
      disposed = true;
      size.disconnect();
      controls.dispose();
      disposeGroup(wear);
      disposeGroup(marks);
      if (body) { body.geometry.dispose(); body.material.dispose(); }
      atlas?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    }
  };
}
