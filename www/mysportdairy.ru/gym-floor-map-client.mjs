// Same-origin authenticated transport. Never retry a conflicting write automatically.
export class FloorMapClient {
 constructor(gym,fetcher=globalThis.fetch.bind(globalThis)){if(typeof gym!=='string'||!gym)throw new Error('Club required');this.gym=gym;this.fetcher=fetcher;this.revision=null;this.busy=false;}
 async request(query={},body=null){
  const url='./api/gym/floor-map/admin?'+new URLSearchParams({gym:this.gym,...query});
  const response=await this.fetcher(url,{credentials:'same-origin',cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  const data=await response.json();
  if(!response.ok){const error=new Error(data.error||data.message||'Ошибка карты клуба');error.status=response.status;throw error;}
  return data;
 }
 async load(){if(this.busy)throw new Error('Операция уже выполняется');this.busy=true;try{const data=await this.request();this.revision=data.draftRevision;return data;}finally{this.busy=false;}}
 async listVariants(roomId){if(this.busy)throw new Error('Операция уже выполняется');return this.request({action:'variants',roomId});}
 async getVariant(roomId,variantId){if(this.busy)throw new Error('Операция уже выполняется');return this.request({action:'variant',roomId,variantId});}
 async saveVariant(roomId,variantId,name,layout,placements,renameOnly=false,expectedRevision=null){
  if(this.busy)throw new Error('Операция уже выполняется');this.busy=true;
  try{return await this.request({}, {gym:this.gym,action:'saveVariant',roomId,variantId,name,layout,placements,renameOnly,expectedRevision});}
  finally{this.busy=false;}
 }
 async deleteVariant(roomId,variantId){
  if(this.busy)throw new Error('Операция уже выполняется');this.busy=true;
  try{return await this.request({}, {gym:this.gym,action:'deleteVariant',roomId,variantId});}
  finally{this.busy=false;}
 }
 async write(action,fields={}){
  if(this.busy||!Number.isInteger(this.revision))throw new Error('Сначала загрузите черновик');
  this.busy=true;
  try{const data=await this.request({},{...fields,gym:this.gym,action,expectedRevision:this.revision});if(Number.isInteger(data.revision))this.revision=data.revision;return data;}
  catch(error){this.revision=null;throw error;}finally{this.busy=false;}
 }
}
