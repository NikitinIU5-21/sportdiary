import {fitLayers} from './surface-fit.js?v=1';
self.onmessage=({data})=>{
  try{
    const reports=fitLayers(data.body,data.garments,data.scale);
    self.postMessage({token:data.token,reports},reports.map(x=>x.positions.buffer));
  }catch(e){self.postMessage({token:data.token,error:e.message})}
};
