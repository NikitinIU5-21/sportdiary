const svgNS='http://www.w3.org/2000/svg';
const node=(tag,attrs={})=>{const el=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));return el;};
export async function showEquipmentMap(gym,equipment){
 const dialog=document.createElement('dialog');dialog.style.cssText='width:min(94vw,760px);max-height:90vh;padding:16px;border:1px solid #888;border-radius:12px;background:Canvas;color:CanvasText';
 const close=document.createElement('button');close.textContent='Закрыть';close.onclick=()=>dialog.close();dialog.append(close);
 const content=document.createElement('div');content.textContent='Загрузка карты…';dialog.append(content);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
 const get=async(path,args)=>{const r=await fetch('./api/gym/'+path+'?'+new URLSearchParams(args),{credentials:'same-origin',cache:'no-store'});if(!r.ok)throw Error('Карта клуба недоступна');return r.json();};
 try{
  const [a,b]=await Promise.all([get('floor-map',{gym}),get('equipment-location',{gym,equipment})]);
  if(!a.publication||!b.locations?.length){content.textContent='Расположение тренажёра ещё не опубликовано.';return;}
  if(a.publication.revision!==b.revision)throw Error('Карта обновилась. Откройте её снова.');
  const map=a.publication.map,targets=new Set(b.locations.map(p=>p.instance_id));
  content.replaceChildren();const heading=document.createElement('h3');heading.textContent='Где находится тренажёр';content.append(heading);
  const floor=document.createElement('select'),room=document.createElement('select');floor.setAttribute('aria-label','Этаж');room.setAttribute('aria-label','Помещение');content.append(floor,room);
  const status=document.createElement('p'),drawing=document.createElement('div');content.append(status,drawing);
  const fill=(el,rows,selected)=>{el.replaceChildren();for(const r of rows)el.add(new Option(r.name,r.id));el.value=selected||rows[0]?.id||'';};
  function render(){
   drawing.replaceChildren();const plan=map.plans.find(p=>p.room_id===room.value)?.layout;
   const placements=map.placements.filter(p=>p.room_id===room.value),hits=placements.filter(p=>targets.has(p.instance_id));
   status.textContent=hits.length?'Подсвечено экземпляров: '+hits.length:'В этом помещении выбранного тренажёра нет.';
   if(!plan?.walls?.length){drawing.textContent='План помещения не опубликован.';return;}
   const xs=plan.walls.flatMap(w=>[w.x1,w.x2]),ys=plan.walls.flatMap(w=>[w.y1,w.y2]);const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y;
   const svg=node('svg',{viewBox:[x-1,y-1,Math.max(w,1)+2,Math.max(h,1)+2].join(' '),role:'img','aria-label':'План помещения с подсвеченными тренажёрами'});svg.style.cssText='width:100%;max-height:60vh;background:#f4f6f8;border-radius:8px';
   for(const wall of plan.walls)svg.append(node('line',{x1:wall.x1,y1:wall.y1,x2:wall.x2,y2:wall.y2,stroke:'#334155','stroke-width':.08}));
   function rect(x,y,w,h,rot,hit=false,architecture=false){x=Number(x);y=Number(y);w=Number(w);h=Number(h);svg.append(node('rect',{x:x-w/2,y:y-h/2,width:w,height:h,transform:'rotate('+Number(rot)+' '+x+' '+y+')',fill:hit?'#f59e0b':architecture?'#cbd5e1':'#94a3b8',stroke:hit?'#92400e':'#64748b','stroke-width':hit?.12:.04,rx:.05}));}
   for(const o of plan.objects)rect(o.x,o.y,o.width,o.depth,o.rotation,false,true);
   for(const p of placements)rect(p.x_m,p.y_m,p.width_m,p.depth_m,p.rotation_deg,targets.has(p.instance_id));
   drawing.append(svg);
  }
  const first=b.locations[0];fill(floor,map.floors,first.floor_id);fill(room,map.rooms.filter(r=>r.floor_id===floor.value),first.room_id);
  floor.onchange=()=>{const rooms=map.rooms.filter(r=>r.floor_id===floor.value);fill(room,rooms,rooms.find(r=>b.locations.some(p=>p.room_id===r.id))?.id);render();};room.onchange=render;
  if(b.locations.length>1){const chooser=document.createElement('select');chooser.setAttribute('aria-label','Расположение экземпляра');for(const [i,p] of b.locations.entries()){const r=map.rooms.find(r=>r.id===p.room_id),f=map.floors.find(f=>f.id===p.floor_id);chooser.add(new Option((f?.name||'')+' / '+(r?.name||'')+' · экземпляр '+(i+1),String(i)));}chooser.onchange=()=>{const p=b.locations[Number(chooser.value)];floor.value=p.floor_id;fill(room,map.rooms.filter(r=>r.floor_id===floor.value),p.room_id);render();};content.insertBefore(chooser,status);}
  render();
 }catch(e){content.textContent=e.message;}
}
