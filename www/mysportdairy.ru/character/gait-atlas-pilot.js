// Opt-in QA atlas for the verified weight-transfer and swing candidates.
// Bake original integer offsets exactly once and keep the calibrated timebase.
import {gaitSwingPose,gaitSwingCandidate} from './gait-swing-pilot.js';
import {gaitPilotCycleMs,gaitPilotFps} from './gait-pilot.js';
export function gaitAtlasPlan(){
 const poses=[],sequence=[],keys=new Map();
 for(let i=0;i<gaitPilotCycleMs*gaitPilotFps/1000;i++){
  const p=gaitSwingPose(i*1000/gaitPilotFps),key=JSON.stringify(p);
  if(!keys.has(key)){keys.set(key,poses.length);poses.push(p);}
  sequence.push(keys.get(key));
 }
 return {poses,sequence,fps:gaitPilotFps,cycleMs:gaitPilotCycleMs};
}
export function buildGaitAtlas(sheet,track,hero){
 if(![0,1,2].includes(hero)||track.width!==320||track.height!==400||track.frames!==5||track.cols!==3||track.rows!==2||sheet.width!==960||sheet.height!==800||track.playback!=='loop'||track.fps!==5||track.offsetsX?.length!==5)return null;
 const plan=gaitAtlasPlan(),cols=4,rows=Math.ceil(plan.poses.length/cols);
 const atlas=document.createElement('canvas');atlas.width=cols*320;atlas.height=rows*400;
 const ctx=atlas.getContext('2d',{alpha:true});if(!ctx)return null;
 const sample=document.createElement('canvas');sample.width=320;sample.height=400;
 const sc=sample.getContext('2d',{willReadFrequently:true});if(!sc)return null;
 const sources=[];
 for(let n=0;n<5;n++){
  sc.clearRect(0,0,320,400);
  sc.drawImage(sheet,n%3*320,Math.floor(n/3)*400,320,400,track.offsetsX[n],0,320,400);
  sources.push(sc.getImageData(0,0,320,400).data);
 }
 for(let i=0;i<plan.poses.length;i++){
  const p=plan.poses[i],data=gaitSwingCandidate(sources[p.frame],320,400,hero,p);
  if(!data)return null;
  ctx.putImageData(new ImageData(data,320,400),i%cols*320,Math.floor(i/cols)*400);
 }
 return {sheet:atlas,track:{...track,cols,rows,frames:plan.poses.length,fps:plan.fps,sequence:plan.sequence,offsetsX:Array(plan.poses.length).fill(0)}};
}
