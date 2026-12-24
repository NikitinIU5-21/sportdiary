// V8.5 editor coordinates are metres; equipment requires a physical instance.
const kinds={window:'window',stairs:'stairs',exit:'emergency_exit',door:'door',custom:'custom'};
const number=v=>{if(typeof v!=='number'||!Number.isFinite(v)||Math.abs(v)>100000)throw new Error('Invalid map coordinate');return Math.round(v*1000)/1000;};
export function encodeEditorRoom(room,items){
 if(!Array.isArray(room?.polygon)||room.polygon.length<3||!Array.isArray(items))throw new Error('Invalid editor room');
 const points=room.polygon.map(p=>({x:number(p.x),y:number(p.y)}));
 const walls=points.map((p,i)=>{const q=points[(i+1)%points.length];if(p.x===q.x&&p.y===q.y)throw new Error('Zero-length wall');return {x1:p.x,y1:p.y,x2:q.x,y2:q.y};});
 const objects=[],placements=[],unsupported=[],seen=new Set();
 for(const item of items){
  const shape={x:number(item.x),y:number(item.y),width:number(item.w),depth:number(item.d),rotation:number(item.rot??0)};
  if(shape.width<=0||shape.depth<=0)throw new Error('Invalid object dimensions');
  if(item.kind==='machine'){
   if(!/^[a-f0-9]{32}$/.test(item.instanceId??'')||seen.has(item.instanceId))throw new Error('Select a unique physical equipment instance');
   seen.add(item.instanceId);placements.push({instanceId:item.instanceId,...shape});
  }else if(Object.hasOwn(kinds,item.kind))objects.push({type:kinds[item.kind],...shape,...(typeof item.name==='string'?{name:item.name}:{}),...(typeof item.color==='string'?{color:item.color}:{}),work:number(item.work??0)});
  else unsupported.push({id:item.id,kind:item.kind});
 }
 return {layout:{version:1,walls,objects},placements,unsupported};
}

/** Decode a single ordered closed contour; refuse unsupported topology rather than lose walls. */
export function decodeEditorRoom(layout,placements=[],catalog=[]){
 if(layout?.version!==1||!Array.isArray(layout.walls)||layout.walls.length<3||!Array.isArray(layout.objects))throw new Error('Invalid room layout');
 const polygon=layout.walls.map((w,i)=>{
  const next=layout.walls[(i+1)%layout.walls.length];
  if(number(w.x2)!==number(next.x1)||number(w.y2)!==number(next.y1))throw new Error('Unsupported wall topology');
  return {x:number(w.x1),y:number(w.y1)};
 });
 const names={window:'Окно',stairs:'Лестница',emergency_exit:'Эвакуационный выход',door:'Дверь',custom:'Объект помещения'};
 const items=layout.objects.map((o,i)=>{
  const kind=Object.keys(kinds).find(k=>kinds[k]===o.type);
  if(!kind)throw new Error('Unsupported architecture object');
  return {id:'object-'+i,kind,name:o.name??names[o.type],color:o.color??'#a7bdc9',x:number(o.x),y:number(o.y),w:number(o.width),d:number(o.depth),rot:number(o.rotation),work:number(o.work??0)};
 });
 for(const p of placements){
  const instanceId=p.instance_id??p.instanceId;
  const model=catalog.find(c=>c.instanceId===instanceId);
  items.push({id:instanceId,instanceId,kind:'machine',name:model?.name??'Тренажёр',gymMachineId:model?.equipmentId??null,x:number(Number(p.x_m??p.x)),y:number(Number(p.y_m??p.y)),w:number(Number(p.width_m??p.width)),d:number(Number(p.depth_m??p.depth)),rot:number(Number(p.rotation_deg??p.rotation)),work:0,photoCount:model?.photoCount??0});
 }
 return {room:{polygon,w:Math.max(...polygon.map(p=>p.x))-Math.min(...polygon.map(p=>p.x)),h:Math.max(...polygon.map(p=>p.y))-Math.min(...polygon.map(p=>p.y))},items};
}
