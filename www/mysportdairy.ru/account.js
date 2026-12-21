let activeAthlete="";
export const setAthlete=id=>{activeAthlete=id||"";};
export const getAthlete=()=>activeAthlete;
export async function request(endpoint,body) {
 if(activeAthlete&&!["logout","coach/summary","coach/consent","coach/admin","coach/batch"].includes(endpoint)){
  if(!["state","record","body","exercise/media"].includes(endpoint)&&!(body===undefined&&/^recovery\/journal\?day=\d{4}-\d{2}-\d{2}$/.test(endpoint)))throw new Error("Действие доступно только в личном дневнике.");
  endpoint+=(endpoint.includes("?")?"&":"?")+"athlete="+encodeURIComponent(activeAthlete);
 }
 const response=await fetch("./api/"+endpoint,body===undefined?{cache:"no-store"}:{
  method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)
 });
 if(!response.headers.get("content-type")?.includes("application/json"))throw new Error("Сервер дневника временно недоступен.");
 const result=await response.json();
 if(!response.ok)throw Object.assign(new Error(result.error||"Не удалось сохранить изменения."),{status:response.status,result});
 return result;
}

const legacyKey="personal-lift-diary.v1";
const migratedKey="personal-lift-diary.migrated";
export function legacyRecords(storage=localStorage) {
 try{
  if(storage.getItem(migratedKey))return [];
  const diary=JSON.parse(storage.getItem(legacyKey));
  return [["workout","workouts"],["plan","plans"],["template","templates"]].flatMap(([kind,key])=>
   Array.isArray(diary?.[key])?diary[key].map(record=>({kind,record})):[]);
 }catch{return [];}
}
export async function importLegacy(records) {
 let imported=0;
 let batch=[];
 let size=0;
 for(const row of records){
  const length=JSON.stringify(row).length;
  if(batch.length===40||size+length>750000){
   imported+=(await request("import",{records:batch})).imported;
   batch=[];
   size=0;
  }
  batch.push(row);
  size+=length;
 }
 if(batch.length)imported+=(await request("import",{records:batch})).imported;
 try{localStorage.setItem(migratedKey,"1");}catch{}
 return imported;
}
