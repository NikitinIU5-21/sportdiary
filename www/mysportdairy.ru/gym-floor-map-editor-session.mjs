import {FloorMapClient} from './gym-floor-map-client.mjs';
import {encodeEditorRoom,decodeEditorRoom} from './gym-floor-map-adapter.mjs';
export class FloorMapEditorSession {
 constructor(gym,fetcher){this.client=new FloorMapClient(gym,fetcher);this.draft=null;this.roomId=null;this.dirty=false;}
 async load(){if(this.dirty)throw new Error('Сначала сохраните или отмените изменения');this.draft=await this.client.load();return this.draft;}
 selectRoom(id,catalog=[]){
  if(this.dirty)throw new Error('Сначала сохраните или отмените изменения');
  const map=this.draft?.map;
  if(!map?.rooms.some(r=>r.id===id))throw new Error('Помещение недоступно');
  const plan=map.plans.find(p=>p.room_id===id);
  const placements=map.placements.filter(p=>p.room_id===id);
  const state=plan?.layout?.walls?.length?decodeEditorRoom(plan.layout,placements,catalog):(!placements.length&&!plan?.layout?.objects?.length&&(!plan||plan.layout)?{room:{polygon:[],w:0,h:0},items:[]}:null);
  if(!state)throw new Error('Геометрия требует исправления');
  this.roomId=id;return state;
 }
 markDirty(){this.dirty=true;}
 async save(room,items){
  if(!this.roomId)throw new Error('Выберите помещение');
  const {layout,placements,unsupported}=encodeEditorRoom(room,items);
  if(unsupported.length)throw new Error('На плане есть неподдерживаемые объекты');
  const result=await this.client.write('saveRoom',{roomId:this.roomId,layout,placements});
  this.dirty=false;this.draft=null;await this.load();return result;
 }
 async publish(){if(this.dirty||!this.draft)throw new Error('Сначала сохраните черновик');const result=await this.client.write('publish');await this.load();return result;}
 discard(){this.dirty=false;this.draft=null;this.roomId=null;this.client.revision=null;}
}
