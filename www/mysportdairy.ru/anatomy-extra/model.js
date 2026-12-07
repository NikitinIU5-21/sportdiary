import * as T from "../avatar/vendor/three.module.js";
import {OrbitControls} from "../avatar/vendor/OrbitControls.js";
export const details={
 shell:["Корпус","Защищает узлы. Стабилизация без лишних повторений."],
 door:["Дверца","Герметично закрывает камеру. Полная амплитуда движения."],
 rack:["Корзины","Удерживают посуду на двух уровнях. Рабочий объём."],
 spray:["Распылители","Распределяют струи воды по камере. Круговая тренировка."],
 filter:["Фильтр","Задерживает остатки пищи. Чистая техника."],
 pump:["Насос","Обеспечивает циркуляцию воды. Двигатель процесса."],
 motor:["Электродвигатель","Приводит насос. Силовой агрегат."],
 heater:["Нагреватель","Подогревает воду. Разминка."],
 control:["Управление","Выбирает программу и длительность цикла."],
 dispenser:["Дозатор","Подаёт моющее средство в нужный момент."]
};
export function mountModel(host,select,signal){
 const scene=new T.Scene();const camera=new T.PerspectiveCamera(42,1,.1,50);camera.position.set(3,2.5,4);
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));host.append(renderer.domElement);
 const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,.15,0);controls.minDistance=2;controls.maxDistance=8;controls.enableDamping=false;controls.update();
 scene.add(new T.HemisphereLight(0xffffff,0x444455,2));const light=new T.DirectionalLight(0xffffff,3);light.position.set(3,5,4);scene.add(light);
 const root=new T.Group();scene.add(root);const shell=new T.Group();root.add(shell);const door=new T.Group();door.position.set(0,-.72,.59);root.add(door);
 const meshes=[];const mat=c=>new T.MeshStandardMaterial({color:c,metalness:.35,roughness:.38});
 function mesh(g,geo,id,c,x,y,z){const m=new T.Mesh(geo,mat(c));m.position.set(x,y,z);m.userData.part=id;g.add(m);meshes.push(m);return m;}
 const box=(g,id,c,x,y,z,w,h,d)=>mesh(g,new T.BoxGeometry(w,h,d),id,c,x,y,z);
 const cyl=(g,id,c,x,y,z,r,h)=>mesh(g,new T.CylinderGeometry(r,r,h,28),id,c,x,y,z);
 for(const x of [-.63,.63])box(shell,"shell",0xb5b9c0,x,.12,0,.06,1.72,1.23);
 box(shell,"shell",0xb5b9c0,0,1,0,1.32,.06,1.25);box(shell,"shell",0x8b919a,0,.13,-.61,1.27,1.7,.06);
 box(root,"shell",0x68717a,0,-.79,0,1.32,.15,1.25);
 box(door,"door",0xc3c7ce,0,.72,0,1.27,1.44,.07);box(door,"control",0x20242b,0,1.3,.045,1.23,.19,.035);box(door,"dispenser",0x52616e,.31,.92,-.055,.28,.14,.075);
 for(const y of [-.29,.45]){for(let i=-5;i<=5;i++){box(root,"rack",0x99abb9,i*.105,y,0,.023,.025,1.08);box(root,"rack",0x99abb9,0,y,i*.095,1.13,.025,.023);}for(const x of [-.56,.56])box(root,"rack",0x99abb9,x,y+.09,0,.028,.18,1.12);box(root,"spray",0x4089b2,0,y-.11,0,.98,.04,.09);cyl(root,"spray",0x4089b2,0,y-.11,0,.1,.07);}
 cyl(root,"filter",0x737d87,0,-.62,0,.19,.12);cyl(root,"pump",0x39788b,-.31,-.56,-.23,.16,.19);cyl(root,"motor",0x404951,.31,-.56,-.23,.16,.22);
 const heat=mesh(root,new T.TorusGeometry(.32,.024,12,48), "heater",0xd19965,0,-.49,0);heat.rotation.x=Math.PI/2;
 let active="";function highlight(id){active=id;for(const m of meshes)m.material.emissive.setHex(m.userData.part===id?0xd52f40:0);draw();}
 function draw(){renderer.render(scene,camera);}
 const resize=new ResizeObserver(()=>{const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();draw();});resize.observe(host);
 controls.addEventListener("change",draw);const ray=new T.Raycaster();let start;
 renderer.domElement.addEventListener("pointerdown",e=>{start=[e.clientX,e.clientY];},{signal});
 renderer.domElement.addEventListener("pointerup",e=>{if(!start||Math.hypot(e.clientX-start[0],e.clientY-start[1])>6)return;const r=renderer.domElement.getBoundingClientRect();ray.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1),camera);const hit=ray.intersectObjects(meshes.filter(m=>m.parent!==shell||shell.visible))[0];if(hit)select(hit.object.userData.part);},{signal});
 signal.addEventListener("abort",()=>{resize.disconnect();controls.dispose();for(const m of meshes){m.geometry.dispose();m.material.dispose();}renderer.dispose();renderer.domElement.remove();},{once:true});
 door.rotation.x=Math.PI/2;draw();return {highlight,door(open){door.rotation.x=open?Math.PI/2:0;draw();},shell(show){shell.visible=show;draw();},angle(a){camera.position.set(Math.sin(a)*4,2.2,Math.cos(a)*4);controls.update();draw();},zoom(f){camera.position.sub(controls.target).multiplyScalar(f).add(controls.target);controls.update();draw();}};
}
