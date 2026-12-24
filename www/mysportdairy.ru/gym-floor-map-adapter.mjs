// V8.5 editor coordinates are metres; equipment requires a physical instance.
const kinds={window:'window',stairs:'stairs',exit:'emergency_exit',door:'door'};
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
  }else if(Object.hasOwn(kinds,item.kind))objects.push({type:kinds[item.kind],...shape});
  else unsupported.push({id:item.id,kind:item.kind});
 }
 return {layout:{version:1,walls,objects},placements,unsupported};
}
