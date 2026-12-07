// Pointer-based reordering; only the dedicated handle captures touch gestures.
export function moveItem(items,from,to){
 if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=items.length||to>=items.length||from===to)return false;
 items.splice(to,0,items.splice(from,1)[0]);return true;
}
export function insertionIndex(rects,from,y){
 let n=0;for(let i=0;i<rects.length;i++)if(i!==from&&y>rects[i].top+rects[i].height/2)n++;return n;
}
export function mountExerciseDrag(list,onMove){
 if(!list)return;
 let state=null,frame=0;
 const cards=()=>[...list.querySelectorAll(":scope > [data-exercise-card]")];
 function clear(){
  cancelAnimationFrame(frame);frame=0;
  if(!state)return;
  state.card.classList.remove("exercise-dragging");
  list.querySelectorAll(".exercise-insert-before,.exercise-insert-after").forEach(c=>c.classList.remove("exercise-insert-before","exercise-insert-after"));
  state.ghost?.remove();state=null;
 }
 function update(){
  if(!state?.active)return;
  if(!list.isConnected){clear();return;}
  const a=cards(),r=a.map(c=>c.getBoundingClientRect());
  state.to=insertionIndex(r,state.from,state.y);
  a.forEach(c=>c.classList.remove("exercise-insert-before","exercise-insert-after"));
  const others=a.filter((_,i)=>i!==state.from);
  if(state.to<others.length)others[state.to].classList.add("exercise-insert-before");
  else others.at(-1)?.classList.add("exercise-insert-after");
  state.ghost.style.transform="translate("+Math.max(8,Math.min(innerWidth-220,state.x-25))+"px,"+Math.max(4,Math.min(innerHeight-45,state.y-20))+"px)";
 }
 function loop(){
  if(!state?.active)return;
  const edge=78,y=state.y;
  const delta=y<edge?-Math.ceil((edge-y)/5):y>innerHeight-edge?Math.ceil((y-innerHeight+edge)/5):0;
  if(delta)window.scrollBy(0,Math.max(-32,Math.min(32,delta)));
  update();if(state)frame=requestAnimationFrame(loop);
 }
 list.addEventListener("pointerdown",e=>{
  const handle=e.target.closest("[data-drag-handle]");
  if(!handle||!e.isPrimary||e.button!==0||state)return;
  const card=handle.closest("[data-exercise-card]"),from=cards().indexOf(card);
  if(from<0)return;
  handle.setPointerCapture(e.pointerId);
  state={handle,card,from,to:from,id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,active:false};
  e.preventDefault();
 });
 list.addEventListener("pointermove",e=>{
  if(!state||e.pointerId!==state.id)return;
  state.x=e.clientX;state.y=e.clientY;
  if(!state.active&&Math.hypot(state.x-state.startX,state.y-state.startY)>7){
   state.active=true;state.card.classList.add("exercise-dragging");
   const ghost=document.createElement("div");ghost.className="exercise-drag-ghost";ghost.textContent=state.card.querySelector(".exercise-title")?.textContent||"Упражнение";document.body.append(ghost);state.ghost=ghost;
   if(e.pointerType==="touch")navigator.vibrate?.(15);
   loop();
  }
  if(state.active){e.preventDefault();update();}
 });
 list.addEventListener("pointerup",e=>{
  if(!state||e.pointerId!==state.id)return;
  if(state.active){state.y=e.clientY;update();}
  if(!state)return;
  const {active,from,to}=state;clear();
  if(active&&from!==to)onMove(from,to);
 });
 for(const type of ["pointercancel","lostpointercapture"])list.addEventListener(type,e=>{if(state?.id===e.pointerId)clear();});

}
