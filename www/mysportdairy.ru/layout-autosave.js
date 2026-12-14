const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// A durable per-account outbox. Only one request per owner may be in flight.
export function createLayoutAutosave({read,write,clear,clean,send,valid,online,onUpdate,onStatus,delay=350,schedule=setTimeout,cancel=clearTimeout}){
 const flights=new Map(),timers=new Map(),statuses=new Map();
 function status(owner,text){statuses.set(owner,text);if(valid(owner))onStatus(owner,text);}
 function stop(owner){if(timers.has(owner)){cancel(timers.get(owner));timers.delete(owner);}}
 function queue(owner){stop(owner);if(!valid(owner)||!online())return;timers.set(owner,schedule(()=>{timers.delete(owner);void flush(owner);},delay));}
 function stage(owner,base,items){
  if(!valid(owner))throw Error("Сменился аккаунт.");
  items=clean(items);base=clean(read(owner)?.base??base);if(!items||!base)throw Error("Некорректная конфигурация.");
  write(owner,{base,items}); // Persist before publishing the local UI change.
  status(owner,online()?"Сохранение…":"Сохранено на устройстве · без сети");
  queue(owner);return items;
 }
 function flush(owner){
  stop(owner);if(flights.has(owner))return flights.get(owner);
  if(!valid(owner)||!online()||!read(owner))return Promise.resolve();
  const task=(async()=>{
   while(valid(owner)&&online()){
    const sent=read(owner);if(!sent)return;
    status(owner,"Сохранение…");
    try{
     const saved=clean(await send(owner,sent));
     if(!saved)throw Error("Некорректный ответ сервера.");
     const latest=read(owner);
     if(latest&&same(latest.items,sent.items))clear(owner);
     else if(latest)write(owner,{base:saved,items:latest.items});
     if(valid(owner))onUpdate(owner,saved,latest&&!same(latest.items,sent.items)?latest.items:saved,false);
     if(!read(owner)){status(owner,"Сохранено автоматически");return;}
    }catch(error){
     const server=error.status===409?clean(error.result):null;
     if(server){
      clear(owner);if(valid(owner))onUpdate(owner,server,server,true);
      status(owner,"Изменено на другом устройстве · загружена версия аккаунта");
     }else status(owner,online()?"Сохранено на устройстве · синхронизация не завершена":"Сохранено на устройстве · без сети");
     return;
    }
   }
  })();
  const settled=task.finally(()=>flights.delete(owner));flights.set(owner,settled);return settled;
 }
 function message(owner){return read(owner)?(statuses.get(owner)??(online()?"Ожидает синхронизации":"Сохранено на устройстве · без сети")):(statuses.get(owner)??"Изменения сохраняются автоматически");}
 return {stage,flush,message,settled:owner=>flights.get(owner)??Promise.resolve()};
}
