
const wallSection=document.getElementById('wallSection');
const wallSectionToggle=document.getElementById('toggleWallSection');
wallSectionToggle.addEventListener('click',()=>{
 const collapsed=wallSection.classList.toggle('collapsed');
 wallSectionToggle.setAttribute('aria-expanded',String(!collapsed));
 wallSectionToggle.textContent=collapsed?'Развернуть +':'Свернуть −';
});
 
const toolbarToggle=document.getElementById('toggleToolbar');
const mainToolbar=document.getElementById('mainToolbar');
toolbarToggle.addEventListener('click',()=>{
 const collapsed=mainToolbar.classList.toggle('collapsed');
 toolbarToggle.setAttribute('aria-expanded',String(!collapsed));
 toolbarToggle.textContent=collapsed?'Развернуть панель ⌄':'Свернуть панель ⌃';
});

(async()=>{
const {FloorMapEditorSession}=await import('./gym-floor-map-editor-session.mjs');
const gym=new URLSearchParams(location.search).get('gym');
if(!gym){document.body.textContent='Выберите клуб в административной панели.';return;}
const session=new FloorMapEditorSession(gym);let physicalCatalog=[];let baseline='';
const $=id=>document.getElementById(id);
function parseFlexibleNumber(value){
 if(typeof value==='number')return value;
 const normalized=String(value??'').trim().replace(/[\s\u00a0\u202f]/g,'').replace(',', '.');
 if(!normalized)return NaN;
 return Number(normalized);
}

let catalog=[];
const architecture=[
 {name:'Окно',w:1.5,d:0.18,work:0,color:'#6bc5e8',kind:'window'},
 {name:'Лестница',w:1.2,d:3,work:0,color:'#c4b0e8',kind:'stairs',steps:12},
 {name:'Эвакуационный выход',w:1,d:0.18,work:0,color:'#55c98b',kind:'exit'}
];
let highlightedWallIndex=null;
let room={w:12,h:18,wallHeight:3,wallHeights:[],polygon:[{x:0,y:0},{x:12,y:0},{x:12,y:18},{x:0,y:18}]},items=[],selected=null,selectedIds=new Set(),history=[],showGrid=true,showZones=true,zoom=1,variants={};
const base={x:80,y:70,w:600,h:900};
let drawingWalls=false,draftPoints=[],wallCursor=null,activeWallGuides=[],wallAngleMode='90';
const scale=()=>Math.min(base.w/room.w,base.h/room.h);
function snapshot(){history.push(JSON.stringify({room,items}));if(history.length>60)history.shift()}
function mmToPx(v){return v*scale()}
function setStatus(t){$('status').textContent=t}
function addItem(src){
 if(!session.roomId)return setStatus('Выберите помещение');
 if(src.kind==='machine'&&items.some(i=>i.instanceId===src.instanceId))return setStatus('Этот экземпляр уже размещён');
 const bounds=$('plan').getBoundingClientRect();const center=pointerToRoomPoint({clientX:bounds.left+bounds.width/2,clientY:bounds.top+bounds.height/2});
 snapshot();const o={id:crypto.randomUUID(),name:src.name,w:src.w,d:src.d,x:Math.max(0,Math.min(room.w,Number.isFinite(center.x)?center.x:room.w/2)),y:Math.max(0,Math.min(room.h,Number.isFinite(center.y)?center.y:room.h/2)),rot:0,color:src.color||'#a7bdc9',work:src.work||0,kind:src.kind||'custom',gymId:src.gymId||null,gymMachineId:src.id||null,instanceId:src.instanceId||null,photoCount:src.photoCount||0};
 items.push(o);selected=o.id;selectedIds=new Set([o.id]);render();setStatus('Добавлен объект: '+o.name)
}
const gymPhotoUrl=(id,position=0)=>`./api/gym/photo?id=${encodeURIComponent(id)}&position=${position}`;
async function renderCatalog(){
 const host=$('catalog');host.innerHTML='<div class="hint">Загружаем оборудование выбранного клуба…</div>';
 try{
  const payload=await session.client.request({action:'catalog'});
  physicalCatalog=payload.catalog;
  catalog=physicalCatalog.map(m=>({roomId:m.roomId,id:m.equipmentId,instanceId:m.instanceId,gymId:session.client.gym,name:m.name+' · №'+m.inventoryNo,w:1.2,d:.8,work:0,color:'#a7bdc9',kind:'machine',photoCount:m.photoCount}));
  host.innerHTML='';
  if(!catalog.length){host.innerHTML='<div class="hint">В клубе пока нет доступных карточек тренажёров.</div>';return}
  catalog.forEach((c,index)=>{
   const d=document.createElement('div');d.className='gym-catalog-item';
   const img=document.createElement('img');img.className='gym-catalog-thumb'+(c.photoCount?'':' placeholder');img.alt=c.name;
   if(c.photoCount){img.loading='lazy';img.decoding='async';img.src=gymPhotoUrl(c.id,0);img.onerror=()=>{img.onerror=null;img.classList.add('placeholder');img.src='data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 64 64%22%3E%3Crect width=%2264%22 height=%2264%22 rx=%228%22 fill=%22%23e8edf0%22/%3E%3Cpath d=%22M12 46l12-14 9 9 8-11 12 16z%22 fill=%22%2399aab5%22/%3E%3Ccircle cx=%2244%22 cy=%2219%22 r=%226%22 fill=%22%2399aab5%22/%3E%3C/svg%3E'};}
   else img.src='data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 64 64%22%3E%3Crect width=%2264%22 height=%2264%22 rx=%228%22 fill=%22%23e8edf0%22/%3E%3Cpath d=%22M12 46l12-14 9 9 8-11 12 16z%22 fill=%22%2399aab5%22/%3E%3Ccircle cx=%2244%22 cy=%2219%22 r=%226%22 fill=%22%2399aab5%22/%3E%3C/svg%3E';
   const meta=document.createElement('div');meta.className='gym-catalog-meta';
   const title=document.createElement('strong');title.textContent=c.name;
   const details=document.createElement('small');details.textContent=`${c.w.toFixed(2)} × ${c.d.toFixed(2)} м${c.photoCount?' · фото':' · фото нет'}`;
   meta.append(title,details);
   const button=document.createElement('button');button.type='button';button.textContent='＋';button.title='Добавить на план';button.dataset.instanceId=c.instanceId;button.dataset.otherRoom=c.roomId&&c.roomId!==session.roomId?'true':'false';button.onclick=()=>addItem(c);
   d.append(img,meta,button);host.append(d);
  });
  updateCatalogButtons();
 }catch(error){
  catalog=[];host.textContent='Не удалось загрузить оборудование: '+String(error.message||'');
 }
}
function renderArchitectureCatalog(){$('architectureCatalog').innerHTML='';architecture.forEach(c=>{const d=document.createElement('div');d.className='item';const s=document.createElement('span');s.textContent=c.name+' · '+c.w+'×'+c.d+' м';const b=document.createElement('button');b.textContent='＋';b.onclick=()=>addItem(c);d.append(s,b);$('architectureCatalog').append(d)})}
function editWallLength(index){
 const poly=room.polygon||[];
 if(poly.length<3)return;
 const a=poly[index],b=poly[(index+1)%poly.length];
 const current=Math.hypot(b.x-a.x,b.y-a.y);
 const answer=window.prompt(
  `Длина стены ${index+1} (м).\n\nВажно: остальные длины и все углы контура будут сохранены. Если новая длина несовместима с этой геометрией, изменение будет отклонено.`,
  current.toFixed(2)
 );
 if(answer===null)return;
 const value=parseFlexibleNumber(answer.replace(',','.'));
 if(!Number.isFinite(value)||value<=0){
  setStatus('Введите положительную длину стены в метрах.');
  return;
 }
 if(Math.abs(value-current)<0.005){
  setStatus('Размер не изменился.');
  return;
 }
 // A closed rigid polygon cannot change exactly one edge while preserving
 // every other edge length and every interior angle. Do not silently distort it.
 window.alert(
  'Изменение не применено.\n\nДля замкнутого контура невозможно изменить длину только одной стены, одновременно сохранив длины всех остальных стен и все углы.\n\nПланировка оставлена без изменений.'
 );
 setStatus('Изменение отклонено: нужно ослабить хотя бы одно геометрическое ограничение.');
}
function editObjectDimensions(id){
 const o=items.find(item=>item.id===id);if(!o)return;
 const width=window.prompt(`Ширина объекта «${o.name}» (метры):`,parseFlexibleNumber(o.w).toFixed(2));
 if(width===null)return;
 const w=parseFlexibleNumber(width.replace(',','.'));
 if(!Number.isFinite(w)||w<=0){setStatus('Ширина должна быть положительным числом в метрах.');return}
 const depth=window.prompt(`Глубина объекта «${o.name}» (метры):`,parseFlexibleNumber(o.d).toFixed(2));
 if(depth===null)return;
 const d=parseFlexibleNumber(depth.replace(',','.'));
 if(!Number.isFinite(d)||d<=0){setStatus('Глубина должна быть положительным числом в метрах.');return}
 snapshot();o.w=w;o.d=d;render();setStatus(`Размеры «${o.name}»: ${w.toFixed(2)} × ${d.toFixed(2)} м`);
}
function wallScheduleData(){
 const poly=room.polygon||[];
 return poly.map((a,i)=>{
  const b=poly[(i+1)%poly.length];
  return {index:i,length:Math.hypot(b.x-a.x,b.y-a.y)};
 });
}
function drawWallHighlight(){
 const layer=$('wallHighlightLayer');if(!layer)return;
 layer.innerHTML='';
 const poly=room.polygon||[];
 if(highlightedWallIndex===null||highlightedWallIndex<0||highlightedWallIndex>=poly.length)return;
 const i=highlightedWallIndex,a=poly[i],b=poly[(i+1)%poly.length],k=scale(),origin=roomOrigin();
 const x1=origin.x+a.x*k,y1=origin.y+a.y*k,x2=origin.x+b.x*k,y2=origin.y+b.y*k;
 const glow=document.createElementNS('http://www.w3.org/2000/svg','line');
 glow.setAttribute('class','wall-highlight-glow');glow.setAttribute('x1',x1);glow.setAttribute('y1',y1);glow.setAttribute('x2',x2);glow.setAttribute('y2',y2);layer.append(glow);
 const line=document.createElementNS('http://www.w3.org/2000/svg','line');
 line.setAttribute('class','wall-highlight-line');line.setAttribute('x1',x1);line.setAttribute('y1',y1);line.setAttribute('x2',x2);line.setAttribute('y2',y2);layer.append(line);
}
function renderWallSchedule(){
 const host=$('wallSchedule');if(!host)return;
 const rows=wallScheduleData();host.innerHTML='';
 if(rows.length<3){host.innerHTML='<div class="wall-schedule-empty">Контур ещё не нарисован. Создайте стены на холсте — здесь появится список всех участков.</div>';return}
 rows.forEach(row=>{
  const wrap=document.createElement('div');wrap.className='wall-row'+(highlightedWallIndex===row.index?' active':'');
  const name=document.createElement('div');name.className='wall-name';name.textContent=`Стена ${row.index+1}`;
  const length=document.createElement('div');length.innerHTML=`<label>Длина, м</label><input type="text" inputmode="decimal" min="0.01" step="0.01" data-wall-length="${row.index}" value="${row.length.toFixed(2)}">`;
  wrap.style.gridTemplateColumns='minmax(70px,.7fr) 1fr';
  const activate=()=>{highlightedWallIndex=row.index;host.querySelectorAll('.wall-row').forEach((el,j)=>el.classList.toggle('active',j===row.index));drawWallHighlight()};
  const deactivate=()=>{if(document.activeElement!==wrap.querySelector('input')){highlightedWallIndex=null;wrap.classList.remove('active');drawWallHighlight()}};
  wrap.addEventListener('pointerenter',activate);
  wrap.addEventListener('pointerleave',deactivate);
  wrap.addEventListener('focusin',activate);
  wrap.addEventListener('focusout',()=>{setTimeout(()=>{if(!wrap.matches(':hover')&&!wrap.contains(document.activeElement)){highlightedWallIndex=null;wrap.classList.remove('active');drawWallHighlight()}},0)});
  const lengthInput=length.querySelector('input');lengthInput.addEventListener('input',()=>{const box=$('wallApplyMessage');if(box){box.hidden=true;box.textContent=''}});
  wrap.append(name,length);host.append(wrap);
 });
}
function showWallApplyMessage(message,type='error'){
 const box=$('wallApplyMessage');if(!box)return;
 box.hidden=false;box.className=`wall-apply-message ${type}`;box.textContent=message;
}
function applyWallSchedule(){
 const poly=room.polygon||[],rows=wallScheduleData();
 if(rows.length<3){showWallApplyMessage('Сначала нарисуйте замкнутый контур помещения.');setStatus('Сначала нарисуйте замкнутый контур помещения.');return}
 const newLengths=[];
 for(let i=0;i<rows.length;i++){
  const input=document.querySelector(`[data-wall-length="${i}"]`);const l=input?parseFlexibleNumber(input.value):NaN;
  if(!Number.isFinite(l)||l<=0){const msg=`Проверьте длину стены ${i+1}: поле не найдено или значение должно быть больше нуля.`;showWallApplyMessage(msg);setStatus(msg);return}
  newLengths.push(l);
 }
 // Preserve each wall's direction (all angles) and require the edited vector chain to close.
 let sx=0,sy=0;const vectors=[];
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],dx=b.x-a.x,dy=b.y-a.y,old=Math.hypot(dx,dy);
  if(old<1e-8){const msg=`Стена ${i+1} имеет нулевую длину. Исправьте контур перед применением.`;showWallApplyMessage(msg);setStatus(msg);return}
  let ux=dx/old,uy=dy/old;
  const axisTolerance=Math.sin(2*Math.PI/180);
  if(Math.abs(uy)<=axisTolerance)uy=0;
  else if(Math.abs(ux)<=axisTolerance)ux=0;
  const norm=Math.hypot(ux,uy)||1;ux/=norm;uy/=norm;
  const vx=ux*newLengths[i],vy=uy*newLengths[i];
  vectors.push({x:vx,y:vy});sx+=vx;sy+=vy;
 }
 const closureError=Math.hypot(sx,sy);
 if(closureError>0.02){
  const msg=`Изменения не применены: контур не замыкается.\nРасхождение концов стен: ${closureError.toFixed(2)} м (по X: ${sx.toFixed(2)} м, по Y: ${sy.toFixed(2)} м).\n\nПри сохранении всех углов длины стен должны геометрически сходиться в исходную точку. Скорректируйте длины нескольких стен и попробуйте снова.`;
  showWallApplyMessage(msg,'error');setStatus(`Контур не замкнулся: расхождение ${closureError.toFixed(2)} м. План не изменён.`);
  return;
 }
 snapshot();
 const rebuilt=[{x:poly[0].x,y:poly[0].y}];
 vectors.forEach(v=>{const prev=rebuilt[rebuilt.length-1];rebuilt.push({x:prev.x+v.x,y:prev.y+v.y})});
 rebuilt.pop(); // last point coincides with the first; avoid duplicate closing vertex
 const minX=Math.min(...rebuilt.map(p=>p.x)),minY=Math.min(...rebuilt.map(p=>p.y));
 const normalized=rebuilt.map(p=>({x:p.x-minX,y:p.y-minY}));
 items.forEach(o=>{o.x-=minX;o.y-=minY});
 room.polygon=normalized;room.w=Math.max(1,...normalized.map(p=>p.x));room.h=Math.max(1,...normalized.map(p=>p.y));
 $('roomW').value=room.w;$('roomH').value=room.h;
 render();renderWallSchedule();
 showWallApplyMessage('Готово: все длины применены, контур замкнут, углы сохранены.','success');
 setStatus('Параметры всех стен применены. Углы сохранены, контур замкнут.');
}
function updateCatalogButtons(){for(const b of document.querySelectorAll('#catalog button[data-instance-id]')){const placed=items.some(i=>i.instanceId===b.dataset.instanceId),other=b.dataset.otherRoom==='true';b.disabled=placed||other||!session.roomId;b.textContent=placed?'✓':other?'—':'＋';b.title=placed?'Уже размещён':other?'Размещён в другом помещении':'Добавить на план';}}
function render(){
 updateCatalogButtons();
 renderWallSchedule();
 selectedIds=new Set([...selectedIds].filter(id=>items.some(o=>o.id===id)));
 if(selected&&!items.some(o=>o.id===selected))selected=null;
 if(selected&&!selectedIds.has(selected))selectedIds.add(selected);
 const k=scale(),rw=room.w*k,rh=room.h*k,x=base.x+(base.w-rw)/2,y=base.y+(base.h-rh)/2;
 const poly=room.polygon||[{x:0,y:0},{x:room.w,y:0},{x:room.w,y:room.h},{x:0,y:room.h}];
 $('room').setAttribute('points',poly.map(p=>`${x+p.x*k},${y+p.y*k}`).join(' '));
 $('room').setAttribute('stroke-width',4);
 $('background').setAttribute('fill',showGrid?'url(#gridBig)':'#dce4e8');
 const previewPoints=wallCursor?[...draftPoints,wallCursor]:draftPoints;
 $('drawPreview').setAttribute('points',previewPoints.map(p=>`${x+p.x*k},${y+p.y*k}`).join(' '));
 $('drawPoints').innerHTML='';
 draftPoints.forEach((p,i)=>{const c=document.createElementNS('http://www.w3.org/2000/svg','circle');c.setAttribute('cx',x+p.x*k);c.setAttribute('cy',y+p.y*k);c.setAttribute('r',i===0?9:7);c.setAttribute('fill',i===0?'#16a36a':'#1678d5');c.setAttribute('stroke','#fff');c.setAttribute('stroke-width',2);if(i===0)c.setAttribute('class','start-snap-point');$('drawPoints').append(c)});
 $('alignmentGuides').innerHTML='';
 activeWallGuides.forEach(guide=>{
  const line=document.createElementNS('http://www.w3.org/2000/svg','line');
  line.setAttribute('class','alignment-guide');
  if(guide.axis==='x'){
   line.setAttribute('x1',x+guide.value*k);line.setAttribute('x2',x+guide.value*k);
   line.setAttribute('y1',y);line.setAttribute('y2',y+rh);
  }else{
   line.setAttribute('x1',x);line.setAttribute('x2',x+rw);
   line.setAttribute('y1',y+guide.value*k);line.setAttribute('y2',y+guide.value*k);
  }
  $('alignmentGuides').append(line);
 });
 $('drawWalls').classList.toggle('primary',drawingWalls);
 $('finishWalls').disabled=!drawingWalls||draftPoints.length<3;
 $('undoWallPoint').disabled=!drawingWalls||draftPoints.length===0;
 drawWallHighlight();
 $('labelsLayer').innerHTML='';
 if(poly.length>=2){
  poly.forEach((a,i)=>{
   const b=poly[(i+1)%poly.length],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
   const mx=x+(a.x+b.x)*k/2,my=y+(a.y+b.y)*k/2;
   const nx=len?dy/len:0,ny=len?-dx/len:0;
   const label=document.createElementNS('http://www.w3.org/2000/svg','text');
   label.setAttribute('class','dimension-label');label.setAttribute('x',mx+nx*15);label.setAttribute('y',my+ny*15);
   label.setAttribute('text-anchor','middle');label.setAttribute('dominant-baseline','middle');
   label.textContent=`${len.toFixed(2)} м`;
   label.setAttribute('title',`Двойной щелчок — изменить длину стены ${i+1}`);
   label.addEventListener('dblclick',e=>{e.preventDefault();e.stopPropagation();editWallLength(i)});
   $('labelsLayer').append(label);
  });
 }
 $('itemsLayer').innerHTML='';
 items.forEach(o=>{
  const g=document.createElementNS('http://www.w3.org/2000/svg','g');g.setAttribute('class','obj'+(o.id===selected?' selected':'')+(selectedIds.has(o.id)?' multi-selected':''));g.dataset.id=o.id;
  const cx=x+o.x*k,cy=y+o.y*k,ww=o.w*k,hh=o.d*k;
  g.setAttribute('transform',`translate(${cx} ${cy}) rotate(${o.rot})`);
  if(showZones&&o.work>0){const z=document.createElementNS(g.namespaceURI,'rect');z.setAttribute('class','workzone');z.setAttribute('x',-ww/2-o.work*k/2);z.setAttribute('y',-hh/2-o.work*k/2);z.setAttribute('width',ww+o.work*k);z.setAttribute('height',hh+o.work*k);g.append(z)}
  if(o.kind==='window'){
   const r=document.createElementNS(g.namespaceURI,'rect');r.setAttribute('class','body');r.setAttribute('x',-ww/2);r.setAttribute('y',-Math.max(5,hh/2));r.setAttribute('width',ww);r.setAttribute('height',Math.max(10,hh));r.setAttribute('fill','#bcecff');r.setAttribute('stroke','#1689b6');r.setAttribute('stroke-width',3);g.append(r);
   const line=document.createElementNS(g.namespaceURI,'path');line.setAttribute('d',`M ${-ww/2} 0 H ${ww/2} M 0 ${-hh/2} V ${hh/2}`);line.setAttribute('stroke','#167da6');line.setAttribute('stroke-width',2);g.append(line);
  } else if(o.kind==='stairs'){
   const r=document.createElementNS(g.namespaceURI,'rect');r.setAttribute('class','body');r.setAttribute('x',-ww/2);r.setAttribute('y',-hh/2);r.setAttribute('width',ww);r.setAttribute('height',hh);r.setAttribute('fill','#e7def5');r.setAttribute('stroke','#8063a8');g.append(r);
   const n=Math.max(3,Math.min(30,o.steps||12));for(let i=1;i<n;i++){const ln=document.createElementNS(g.namespaceURI,'path');const yy=-hh/2+hh*i/n;ln.setAttribute('d',`M ${-ww/2} ${yy} H ${ww/2}`);ln.setAttribute('stroke','#8063a8');ln.setAttribute('stroke-width',1.5);g.append(ln)}
   const ar=document.createElementNS(g.namespaceURI,'path');ar.setAttribute('d',`M 0 ${hh/2-8} V ${-hh/2+8} m -7 8 l 7 -8 l 7 8`);ar.setAttribute('fill','none');ar.setAttribute('stroke','#604887');ar.setAttribute('stroke-width',3);g.append(ar);
  } else if(o.kind==='exit'){
   const r=document.createElementNS(g.namespaceURI,'rect');r.setAttribute('class','body');r.setAttribute('x',-ww/2);r.setAttribute('y',-hh/2);r.setAttribute('width',ww);r.setAttribute('height',Math.max(12,hh));r.setAttribute('fill','#b8f1d2');r.setAttribute('stroke','#16865a');r.setAttribute('stroke-width',3);g.append(r);
   const ar=document.createElementNS(g.namespaceURI,'path');ar.setAttribute('d',`M 0 0 H ${ww/2-8} m -10 -8 l 10 8 l -10 8`);ar.setAttribute('fill','none');ar.setAttribute('stroke','#087447');ar.setAttribute('stroke-width',3);g.append(ar);
  } else {
   const r=document.createElementNS(g.namespaceURI,'rect');r.setAttribute('class','body');r.setAttribute('x',-ww/2);r.setAttribute('y',-hh/2);r.setAttribute('width',ww);r.setAttribute('height',hh);r.setAttribute('rx',5);r.setAttribute('fill',o.color);g.append(r);
  }
  const t=document.createElementNS(g.namespaceURI,'text');
   t.setAttribute('class','object-name-label');t.setAttribute('text-anchor','middle');t.setAttribute('dominant-baseline','middle');t.setAttribute('pointer-events','none');
   const labelText=String(o.name||'Объект').trim();
   const maxTextWidth=Math.max(12,ww-12),maxTextHeight=Math.max(10,hh-8);
   // Measure actual glyph widths. This avoids character-count guesses and works with Cyrillic.
   const measureCanvas=document.createElement('canvas');
   const measureCtx=measureCanvas.getContext('2d');
   const rawWords=labelText.split(/\s+/).filter(Boolean),words=[];
   for(let wi=0;wi<rawWords.length;wi++){
    const word=rawWords[wi];
    if(/^[а-яёА-ЯЁ]$/u.test(word)&&wi<rawWords.length-1)words.push(word+' '+rawWords[++wi]);
    else words.push(word);
   }
   function layoutLabel(font){
    measureCtx.font=`700 ${font}px system-ui, sans-serif`;
    const lines=[];let line='';
    for(const word of words){
     const candidate=line?line+' '+word:word;
     if(line&&measureCtx.measureText(candidate).width>maxTextWidth){lines.push(line);line=word}
     else line=candidate;
    }
    if(line)lines.push(line);
    const widest=Math.max(0,...lines.map(x=>measureCtx.measureText(x).width));
    const height=lines.length*font*1.18;
    return {lines,widest,height,fits:widest<=maxTextWidth+0.1&&height<=maxTextHeight+0.1};
   }
   // Find the largest font that fits both width and height; small objects get smaller type,
   // large objects get larger type, and long names trigger word wrapping before shrinking.
   let low=3,high=Math.max(4,Math.min(30,Math.min(ww,hh)*.42)),best=layoutLabel(low);
   for(let n=0;n<18;n++){
    const mid=(low+high)/2,trial=layoutLabel(mid);
    if(trial.fits){low=mid;best=trial}else high=mid;
   }
   const fontSize=Math.max(3,low);
   t.setAttribute('class','object-name-label');
   t.setAttribute('text-anchor','middle');
   t.setAttribute('dominant-baseline','middle');
   t.setAttribute('pointer-events','none');
   t.setAttribute('font-size',fontSize);
   const lineHeight=fontSize*1.18,startY=-(best.lines.length-1)*lineHeight/2;
   best.lines.forEach((line,index)=>{
    const span=document.createElementNS(g.namespaceURI,'tspan');
    span.setAttribute('x','0');span.setAttribute('y',startY+index*lineHeight);
    span.textContent=line;t.append(span);
   });
   g.append(t);

  if(o.showDimensions!==false){
   const dimWrap=document.createElementNS(g.namespaceURI,'g');dimWrap.setAttribute('class','object-dimension-wrap');
   const dim=document.createElementNS(g.namespaceURI,'text');dim.setAttribute('class','object-dimension');dim.setAttribute('text-anchor','middle');dim.setAttribute('dominant-baseline','middle');dim.setAttribute('y',hh/2+15);dim.textContent=`${o.w.toFixed(2)} × ${o.d.toFixed(2)} м`;dim.setAttribute('title','Двойной щелчок — изменить размеры');dim.addEventListener('dblclick',e=>{e.preventDefault();e.stopPropagation();editObjectDimensions(o.id)});
   const remove=document.createElementNS(g.namespaceURI,'g');remove.setAttribute('class','dimension-remove');remove.setAttribute('transform',`translate(${Math.max(24,(o.w*scale())*.31)} ${hh/2+5})`);remove.setAttribute('role','button');remove.setAttribute('tabindex','0');remove.setAttribute('aria-label','Скрыть размеры объекта');remove.style.cursor='pointer';
   const bg=document.createElementNS(g.namespaceURI,'circle');bg.setAttribute('class','dimension-remove-bg');bg.setAttribute('r',9);
   const cross=document.createElementNS(g.namespaceURI,'text');cross.setAttribute('class','dimension-remove-x');cross.setAttribute('y','0');cross.textContent='×';
   remove.append(bg,cross);
   const hideDimensions=e=>{e.preventDefault();e.stopPropagation();snapshot();o.showDimensions=false;render();setStatus(`Размеры объекта «${o.name}» скрыты. Вернуть их можно в настройках выбранного объекта.`)};
   remove.addEventListener('click',hideDimensions);remove.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){hideDimensions(e)}});
   dimWrap.append(dim,remove);g.append(dimWrap);
  }
  if(o.id===selected&&selectedIds.size<=1){
   const ns=g.namespaceURI;
   const addIcon=(kind,cx,cy,mode,title)=>{
    const icon=document.createElementNS(ns,'g');
    icon.setAttribute('class',`transform-icon ${kind}`);
    icon.setAttribute('transform',`translate(${cx} ${cy})`);
    icon.setAttribute('data-transform',mode);
    icon.setAttribute('role','button');
    icon.setAttribute('aria-label',title);
    icon.style.cursor=mode==='rotate'?'grab':(mode==='width'?'ew-resize':mode==='depth'?'ns-resize':'nwse-resize');
    const hit=document.createElementNS(ns,'circle');
    hit.setAttribute('r',13);hit.setAttribute('fill','transparent');hit.setAttribute('pointer-events','all');
    hit.setAttribute('data-transform',mode);
    hit.setAttribute('title',title);
    icon.append(hit);
    const path=document.createElementNS(ns,'path');
    path.setAttribute('class','transform-icon-shape');
    path.setAttribute('d',kind==='rotate'
      ?'M -7 2 A 8 8 0 1 1 4 7 M 4 7 L 3 2 M 4 7 L 9 5'
      :kind==='resize'
       ?'M -7 7 L 7 -7 M -7 7 L -7 1 M -7 7 L -1 7 M 7 -7 L 1 -7 M 7 -7 L 7 -1'
       :kind==='width'
        ?'M -9 0 L 9 0 M -9 0 L -5 -4 M -9 0 L -5 4 M 9 0 L 5 -4 M 9 0 L 5 4'
        :'M 0 -9 L 0 9 M 0 -9 L -4 -5 M 0 -9 L 4 -5 M 0 9 L -4 5 M 0 9 L 4 5');
    path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');
    path.setAttribute('stroke-width','2.2');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');
    path.setAttribute('pointer-events','none');icon.append(path);
    const bg=document.createElementNS(ns,'circle');bg.setAttribute('r',11);
    bg.setAttribute('class','transform-icon-bg');bg.setAttribute('pointer-events','none');
    icon.insertBefore(bg,path);
    hit.addEventListener('pointerdown',e=>startTransform(e,o.id,mode));
    g.append(icon);
   };
   const guide=document.createElementNS(ns,'path');
   guide.setAttribute('class','handle-line');
   guide.setAttribute('d',`M 0 ${-hh/2} V ${-hh/2-26}`);
   g.append(guide);
   addIcon('rotate',0,-hh/2-28,'rotate','Повернуть объект');
   addIcon('resize',ww/2,hh/2,'resize','Изменить ширину и глубину');
   addIcon('width',ww/2,0,'width','Изменить ширину');
   addIcon('depth',0,hh/2,'depth','Изменить глубину');
  }
  g.addEventListener('pointerdown',e=>{if(e.target.dataset&&e.target.dataset.transform)return;startDrag(e,o.id)});$('itemsLayer').append(g)
 });
 $('scaleLabel').textContent=`Масштаб: ${Math.round(k*1000)/1000} px/м · ${room.w} × ${room.h} м`;
 $('nothing').hidden=!!selected;$('props').hidden=!selected||selectedIds.size>1;
 if(selected){const o=items.find(a=>a.id===selected);if(o){$('pName').value=o.name;$('pW').value=o.w;$('pD').value=o.d;$('pX').value=Math.round(o.x);$('pY').value=Math.round(o.y);$('pRot').value=o.rot;$('pColor').value=o.color;if(document.activeElement!==$('pWork'))$('pWork').value=String(o.work??0);$('pSteps').value=o.steps||12;$('pShowDimensions').checked=o.showDimensions!==false}}
 checks()
}
let drag=null,transform=null;
function svgPoint(e){const pt=$('plan').createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;return pt.matrixTransform($('plan').getScreenCTM().inverse())}
function roomOrigin(){const k=scale(),rw=room.w*k,rh=room.h*k;return {x:base.x+(base.w-rw)/2,y:base.y+(base.h-rh)/2}}
function localPointFor(o,p){
 const origin=roomOrigin(),k=scale(),cx=origin.x+o.x*k,cy=origin.y+o.y*k,dx=p.x-cx,dy=p.y-cy,a=-o.rot*Math.PI/180;
 return {x:(dx*Math.cos(a)-dy*Math.sin(a))/k,y:(dx*Math.sin(a)+dy*Math.cos(a))/k};
}
function setSelection(ids,primary=null){
 liveEditSnapshotTaken=false;workZoneSnapshotTaken=false;clearTimeout(liveEditTimer);
 selectedIds=new Set(ids);
 selected=primary&&selectedIds.has(primary)?primary:(selectedIds.values().next().value||null);
 render();
}
function toggleSelection(id){
 const next=new Set(selectedIds);
 if(next.has(id))next.delete(id);else next.add(id);
 setSelection(next,id);
 setStatus(next.size?`Выбрано объектов: ${next.size}`:'Выделение снято');
}
function objectCenterOnPlan(o){
 const origin=roomOrigin(),k=scale();
 return {x:origin.x+o.x*k,y:origin.y+o.y*k};
}
$('itemsLayer').addEventListener('click',e=>{
 const node=e.target.closest('.obj');if(!node||drawingWalls)return;
 const id=node.dataset.id;if(!id)return;
 if(e.shiftKey){toggleSelection(id);return}
 if(selectedIds.size!==1||!selectedIds.has(id)){setSelection([id],id);setStatus('Объект выбран')}
});
function startDrag(e,id){
 if(drawingWalls)return;
 e.preventDefault();e.stopPropagation();
 if(e.shiftKey){toggleSelection(id);return}
 if(!selectedIds.has(id))selectedIds=new Set([id]);
 selected=id;
 const p=svgPoint(e),origin=roomOrigin(),k=scale();
 snapshot();
 drag={id,startX:(p.x-origin.x)/k,startY:(p.y-origin.y)/k,
  origins:items.filter(o=>selectedIds.has(o.id)).map(o=>({id:o.id,x:o.x,y:o.y}))};
 render();$('plan').setPointerCapture(e.pointerId);
}
function startTransform(e,id,mode){
 if(drawingWalls)return;e.preventDefault();e.stopPropagation();
 const o=items.find(a=>a.id===id);if(!o)return;snapshot();selected=id;
 const p=svgPoint(e),origin=roomOrigin(),cx=origin.x+o.x*scale(),cy=origin.y+o.y*scale();
 transform={id,mode,startRot:o.rot,startAngle:Math.atan2(p.y-cy,p.x-cx)*180/Math.PI};
 render();$('plan').setPointerCapture(e.pointerId);
}
let selectionMarquee=null;
function updateSelectionMarquee(){
 const layer=$('selectionLayer');layer.innerHTML='';
 if(!selectionMarquee)return;
 const rect=document.createElementNS('http://www.w3.org/2000/svg','rect');
 const x=Math.min(selectionMarquee.x1,selectionMarquee.x2),y=Math.min(selectionMarquee.y1,selectionMarquee.y2);
 rect.setAttribute('class','selection-marquee');rect.setAttribute('x',x);rect.setAttribute('y',y);
 rect.setAttribute('width',Math.abs(selectionMarquee.x2-selectionMarquee.x1));rect.setAttribute('height',Math.abs(selectionMarquee.y2-selectionMarquee.y1));
 layer.append(rect);
}
$('plan').addEventListener('pointerdown',e=>{
 if(drawingWalls||panMode||e.button!==0||e.target.closest('.obj')||e.target.closest('.map-zoom'))return;
 const p=svgPoint(e);
 selectionMarquee={pointerId:e.pointerId,x1:p.x,y1:p.y,x2:p.x,y2:p.y,additive:e.shiftKey,base:new Set(e.shiftKey?selectedIds:[])};
 $('plan').setPointerCapture(e.pointerId);e.preventDefault();
});
$('plan').addEventListener('pointermove',e=>{
 if(!selectionMarquee||selectionMarquee.pointerId!==e.pointerId)return;
 const p=svgPoint(e);selectionMarquee.x2=p.x;selectionMarquee.y2=p.y;updateSelectionMarquee();
});
function finishSelectionMarquee(e){
 if(!selectionMarquee||selectionMarquee.pointerId!==e.pointerId)return;
 const box=selectionMarquee,minX=Math.min(box.x1,box.x2),maxX=Math.max(box.x1,box.x2),minY=Math.min(box.y1,box.y2),maxY=Math.max(box.y1,box.y2);
 const isArea=Math.abs(maxX-minX)>5||Math.abs(maxY-minY)>5;
 if(isArea){
  const found=items.filter(o=>{const c=objectCenterOnPlan(o);return c.x>=minX&&c.x<=maxX&&c.y>=minY&&c.y<=maxY}).map(o=>o.id);
  const ids=box.additive?new Set([...box.base,...found]):new Set(found);
  setSelection(ids);
  setStatus(`Выделено объектов: ${ids.size}`);
 }else if(!box.additive){setSelection([]);setStatus('Выделение снято')}
 selectionMarquee=null;updateSelectionMarquee();
}
$('plan').addEventListener('pointerup',finishSelectionMarquee);
$('plan').addEventListener('pointercancel',e=>{if(selectionMarquee&&selectionMarquee.pointerId===e.pointerId){selectionMarquee=null;updateSelectionMarquee()}});
$('plan').addEventListener('pointermove',e=>{
 const p=svgPoint(e);
 if(transform){
  const o=items.find(a=>a.id===transform.id);if(!o)return;
  const lp=localPointFor(o,p);
  if(transform.mode==='rotate'){
   const origin=roomOrigin(),cx=origin.x+o.x*scale(),cy=origin.y+o.y*scale();
   const a=Math.atan2(p.y-cy,p.x-cx)*180/Math.PI;
   o.rot=((transform.startRot+a-transform.startAngle)%360+360)%360;
  }else if(transform.mode==='resize'){
   o.w=Math.max(.15,Math.round(Math.abs(lp.x)*2*20)/20);o.d=Math.max(.15,Math.round(Math.abs(lp.y)*2*20)/20);
  }else if(transform.mode==='width'){o.w=Math.max(.15,Math.round(Math.abs(lp.x)*2*20)/20)}
  else if(transform.mode==='depth'){o.d=Math.max(.15,Math.round(Math.abs(lp.y)*2*20)/20)}
  render();return;
 }
 if(!drag)return;
 const origin=roomOrigin(),k=scale(),px=(p.x-origin.x)/k,py=(p.y-origin.y)/k;
 const dx=px-drag.startX,dy=py-drag.startY;
 drag.origins.forEach(pos=>{const o=items.find(a=>a.id===pos.id);if(o){o.x=Math.max(0,Math.min(room.w,pos.x+dx));o.y=Math.max(0,Math.min(room.h,pos.y+dy))}});
 render();
});
function endPointer(){if(transform){const mode=transform.mode;transform=null;setStatus(mode==='rotate'?'Поворот объекта изменён':'Размер объекта изменён')}if(drag){drag=null;setStatus('Положение объекта изменено')}}
$('plan').addEventListener('pointerup',endPointer);
$('plan').addEventListener('pointercancel',()=>{drag=null;transform=null});
let liveEditTimer=null,liveEditSnapshotTaken=false;
function applyPropsLive(){
 const o=items.find(a=>a.id===selected);if(!o)return;
 const number=(id,fallback)=>{const v=parseFlexibleNumber($(id).value);return Number.isFinite(v)?v:fallback};
 if(!liveEditSnapshotTaken){snapshot();liveEditSnapshotTaken=true}
 o.name=$('pName').value||'Объект';
 o.w=Math.max(.1,number('pW',o.w));o.d=Math.max(.1,number('pD',o.d));
 o.x=number('pX',o.x);o.y=number('pY',o.y);
 o.rot=number('pRot',o.rot);o.work=Math.max(0,number('pWork',o.work));
 o.color=$('pColor').value;
 o.steps=Math.max(3,Math.min(30,number('pSteps',o.steps||12)));
 o.showDimensions=$('pShowDimensions').checked;
 render();setStatus('Изменения применены автоматически');
}
function scheduleLiveProps(){
 clearTimeout(liveEditTimer);
 liveEditTimer=setTimeout(()=>{applyPropsLive();liveEditSnapshotTaken=false},180);
}
['pName','pW','pD','pX','pY','pRot','pColor','pSteps'].forEach(id=>{
 $(id).addEventListener('input',scheduleLiveProps);
 $(id).addEventListener('change',()=>{clearTimeout(liveEditTimer);applyPropsLive();liveEditSnapshotTaken=false});
});
$('pShowDimensions').addEventListener('change',()=>{applyPropsLive();liveEditSnapshotTaken=false});
let workZoneSnapshotTaken=false;
function applyWorkZoneOnly(){
 const o=items.find(a=>a.id===selected);if(!o)return;
 const raw=$('pWork').value;
 const value=parseFlexibleNumber(raw);
 if(!Number.isFinite(value)||value<0)return;
 const normalizedValue=Object.is(value,-0)?0:value;
 if(!workZoneSnapshotTaken){snapshot();workZoneSnapshotTaken=true}
 o.work=normalizedValue;
 // Re-render only the plan; do not read or rewrite object position/size fields.
 render();
 setStatus('Рабочая зона обновлена автоматически. Положение и размеры объекта не изменены.');
}
$('pWork').addEventListener('input',applyWorkZoneOnly);
$('pWork').addEventListener('change',()=>{applyWorkZoneOnly();workZoneSnapshotTaken=false});
$('pWork').addEventListener('blur',()=>{workZoneSnapshotTaken=false});


$('rotate').onclick=()=>{const o=items.find(a=>a.id===selected);if(o){snapshot();o.rot=(o.rot+90)%360;render()}};
$('addCustom').onclick=()=>addItem({name:$('customName').value||'Объект помещения',w:Math.max(.1,parseFlexibleNumber($('customW').value)||1),d:Math.max(.1,parseFlexibleNumber($('customD').value)||.7),work:0,color:'#aab8c2',kind:'custom'});
$('roomW').onchange=$('roomH').onchange=()=>{snapshot();const oldW=room.w,oldH=room.h;room.w=Math.max(1,parseFlexibleNumber($('roomW').value)||12);room.h=Math.max(1,parseFlexibleNumber($('roomH').value)||18);const poly=room.polygon||[{x:0,y:0},{x:oldW,y:0},{x:oldW,y:oldH},{x:0,y:oldH}];room.polygon=poly.map(p=>({x:p.x*room.w/oldW,y:p.y*room.h/oldH}));render();setStatus('Габаритный размер помещения изменён; контур масштабирован')};
function applyMapZoom(){
 const plan=$('plan');
 plan.style.width=`${zoom*100}%`;
 plan.style.height=`${zoom*100}%`;
 $('zoomValue').textContent=`${Math.round(zoom*100)}%`;
}
function setMapZoom(next){
 zoom=Math.max(0.5,Math.min(2.5,Math.round(next*20)/20));
 applyMapZoom();
}
$('zoomIn').onclick=()=>setMapZoom(zoom+0.1);
$('zoomOut').onclick=()=>setMapZoom(zoom-0.1);
$('zoomReset').onclick=()=>setMapZoom(1);
$('canvas').addEventListener('wheel',e=>{
 if(!e.ctrlKey)return;
 e.preventDefault();
 setMapZoom(zoom+(e.deltaY<0?0.1:-0.1));
},{passive:false});

// Explicit hand tool. Capture-phase handlers take priority over SVG object handlers.
let viewportPan=null,panX=0,panY=0,panMode=false;
const canvas=$('canvas'),plan=$('plan');
function applyPanTransform(){
 plan.style.transform=`translate(${panX}px,${panY}px)`;
 plan.style.transformOrigin='0 0';
}
function refreshPanCursor(){
 canvas.classList.toggle('pan-ready',zoom>1&&!panMode);
 canvas.classList.toggle('pan-mode',panMode);
 $('panMode').setAttribute('aria-pressed',panMode?'true':'false');
 $('panMode').textContent=panMode?'✋ Рука включена':'✋ Рука';
}
function setPanMode(enabled){
 panMode=!!enabled;
 if(!panMode&&viewportPan){viewportPan=null;canvas.classList.remove('is-panning')}
 refreshPanCursor();
 setStatus(panMode?'Режим перемещения карты включён: зажмите ЛКМ и двигайте карту.':'Режим перемещения карты выключен.');
}
$('panMode').addEventListener('click',()=>setPanMode(!panMode));
canvas.addEventListener('pointerdown',e=>{
 if(!panMode)return;
 if(e.target.closest('.map-zoom'))return;
 if(e.pointerType==='mouse'&&e.button!==0)return;
 viewportPan={pointerId:e.pointerId,startX:e.clientX,startY:e.clientY,originX:panX,originY:panY};
 canvas.classList.add('is-panning');
 try{canvas.setPointerCapture(e.pointerId)}catch(_){}
 e.preventDefault();
 e.stopPropagation();
 e.stopImmediatePropagation();
},true);
canvas.addEventListener('pointermove',e=>{
 if(!viewportPan||e.pointerId!==viewportPan.pointerId)return;
 panX=viewportPan.originX+(e.clientX-viewportPan.startX);
 panY=viewportPan.originY+(e.clientY-viewportPan.startY);
 applyPanTransform();
},true);
function endViewportPan(e){
 if(!viewportPan||e.pointerId!==viewportPan.pointerId)return;
 viewportPan=null;canvas.classList.remove('is-panning');
}
canvas.addEventListener('pointerup',endViewportPan,true);
canvas.addEventListener('pointercancel',endViewportPan,true);
canvas.addEventListener('lostpointercapture',()=>{viewportPan=null;canvas.classList.remove('is-panning')});
const previousSetMapZoom=setMapZoom;
setMapZoom=function(next){
 previousSetMapZoom(next);
 if(zoom<=1){panX=0;panY=0}
 applyPanTransform();refreshPanCursor();
};
applyPanTransform();refreshPanCursor();applyMapZoom();refreshPanCursor();
$('applyWallSchedule').onclick=applyWallSchedule;
$('gridToggle').onclick=()=>{showGrid=!showGrid;render()};$('zonesToggle').onclick=()=>{showZones=!showZones;render()};
function pointerToRoomPoint(e){
 const p=svgPoint(e),k=scale(),origin=roomOrigin();
 return {x:(p.x-origin.x)/k,y:(p.y-origin.y)/k};
}
function snapWallPoint(raw){
 if(!draftPoints.length)return {x:raw.x,y:raw.y};
 const last=draftPoints[draftPoints.length-1],mode=wallAngleMode;
 let dx=raw.x-last.x,dy=raw.y-last.y;
 if(mode==='90'){
  if(Math.abs(dx)>=Math.abs(dy))dy=0;else dx=0;
 }else if(mode==='45'){
  const len=Math.hypot(dx,dy);if(!len)return {x:last.x,y:last.y};
  const angle=Math.atan2(dy,dx),step=Math.PI/4,snapped=Math.round(angle/step)*step;
  dx=len*Math.cos(snapped);dy=len*Math.sin(snapped);
 }
 return {x:Math.round((last.x+dx)*100)/100,y:Math.round((last.y+dy)*100)/100};
}
function alignWallPoint(raw){
 const candidate=snapWallPoint(raw),tol=0.18;
 let bestX=null,bestY=null,dx=tol,dy=tol;
 draftPoints.forEach((p,i)=>{
  // Ignore the immediately preceding point: its alignment is already defined by the active wall angle mode.
  if(i===draftPoints.length-1)return;
  const ex=Math.abs(candidate.x-p.x),ey=Math.abs(candidate.y-p.y);
  if(ex<dx){dx=ex;bestX=p.x}
  if(ey<dy){dy=ey;bestY=p.y}
 });
 const guides=[];
 if(bestX!==null){candidate.x=bestX;guides.push({axis:'x',value:bestX})}
 if(bestY!==null){candidate.y=bestY;guides.push({axis:'y',value:bestY})}
 activeWallGuides=guides;
 return {point:{x:Math.round(candidate.x*100)/100,y:Math.round(candidate.y*100)/100},guides};
}
$('selectMode').onclick=()=>{drawingWalls=false;draftPoints=[];wallCursor=null;activeWallGuides=[];render();setStatus('Режим выбора и перемещения активен')};
document.querySelectorAll('.angle-option').forEach(button=>{
 button.addEventListener('click',()=>{
  wallAngleMode=button.dataset.angle;
  document.querySelectorAll('.angle-option').forEach(option=>{
   const active=option===button;
   option.classList.toggle('primary',active);
   option.setAttribute('aria-pressed',active?'true':'false');
  });
  setStatus(`Выбран режим построения стен: ${wallAngleMode==='free'?'свободные углы':wallAngleMode+'°'}. Новое правило применяется к следующему участку.`);
  if(drawingWalls){const last=draftPoints[draftPoints.length-1];wallCursor=last?{...last}:null;activeWallGuides=[];render()}
 });
});
$('drawWalls').onclick=()=>{drawingWalls=true;draftPoints=[];wallCursor=null;selected=null;render();setStatus('Рисование стен: выберите точку старта, затем ставьте углы. Режим 90° автоматически выравнивает каждый следующий участок по горизонтали или вертикали.')};
$('undoWallPoint').onclick=()=>{if(drawingWalls&&draftPoints.length){draftPoints.pop();wallCursor=null;activeWallGuides=[];render()}};
function commitWallContour(){
 if(!drawingWalls||draftPoints.length<3){setStatus('Для замыкания контура необходимо минимум три точки.');return false}
 snapshot();
 // Do not append the first vertex again: polygon geometry closes the final segment to point zero.
 room.polygon=draftPoints.map(p=>({...p}));
 const minX=Math.min(...room.polygon.map(p=>p.x)),minY=Math.min(...room.polygon.map(p=>p.y)),maxX=Math.max(...room.polygon.map(p=>p.x)),maxY=Math.max(...room.polygon.map(p=>p.y));
 room.polygon=room.polygon.map(p=>({x:p.x-minX,y:p.y-minY}));highlightedWallIndex=null;
 room.w=Math.max(1,maxX-minX);room.h=Math.max(1,maxY-minY);
 $('roomW').value=room.w.toFixed(2);$('roomH').value=room.h.toFixed(2);
 drawingWalls=false;draftPoints=[];wallCursor=null;activeWallGuides=[];render();
 setStatus('Контур замкнут: последняя стена точно соединена с первой точкой.');
 return true;
}
function nearFirstWallPoint(e){
 if(!drawingWalls||draftPoints.length<3)return false;
 const first=draftPoints[0],k=scale(),origin=roomOrigin();
 const svg=$('plan'),pt=svg.createSVGPoint();
 pt.x=origin.x+first.x*k;pt.y=origin.y+first.y*k;
 const screen=pt.matrixTransform(svg.getScreenCTM());
 return Math.hypot(e.clientX-screen.x,e.clientY-screen.y)<=16;
}
$('finishWalls').onclick=commitWallContour;
$('plan').addEventListener('pointermove',e=>{
 if(!drawingWalls)return;
 if(nearFirstWallPoint(e)){wallCursor={...draftPoints[0]};activeWallGuides=[];render();setStatus('Точка замыкания найдена — нажмите, чтобы соединить последнюю стену с началом.');return}
 const raw=pointerToRoomPoint(e);
 if(raw.x<0||raw.y<0||raw.x>room.w||raw.y>room.h){wallCursor=null;activeWallGuides=[];render();return}
 const aligned=alignWallPoint(raw);wallCursor=aligned.point;render();
 if(aligned.guides.length)setStatus('Линии привязки показаны пунктиром: точка выровнена по существующей вершине.');
});
$('plan').addEventListener('pointerdown',e=>{
 if(!drawingWalls)return;
 if(e.target.closest('.obj'))return;
 if(nearFirstWallPoint(e)){commitWallContour();return}
 const raw=pointerToRoomPoint(e);
 if(raw.x<0||raw.y<0||raw.x>room.w||raw.y>room.h)return;
 const aligned=alignWallPoint(raw),pt=aligned.point;draftPoints.push(pt);wallCursor=pt;activeWallGuides=[];render();
 setStatus(`Точка ${draftPoints.length}: ${pt.x.toFixed(2)} м, ${pt.y.toFixed(2)} м · ${aligned.guides.length?'привязка к существующим точкам · ':''}угол ${wallAngleMode==='free'?'свободный':wallAngleMode+'°'}`);
});

$('undo').onclick=()=>{const s=history.pop();if(!s)return;const d=JSON.parse(s);room=d.room;if(!Array.isArray(room.polygon))room.polygon=[{x:0,y:0},{x:room.w,y:0},{x:room.w,y:room.h},{x:0,y:room.h}];items=d.items;selected=null;$('roomW').value=room.w;$('roomH').value=room.h;render();setStatus('Последнее действие отменено')};
$('duplicate').onclick=()=>{const o=items.find(a=>a.id===selected);if(!o)return;if(o.kind==='machine')return setStatus('Физический экземпляр нельзя дублировать');snapshot();const n={...o,id:crypto.randomUUID(),x:o.x+o.w+.2,y:o.y+o.d+.2};items.push(n);selected=n.id;render()};
function deleteSelected(){
 const ids=selectedIds.size?new Set(selectedIds):(selected?new Set([selected]):new Set());
 if(!ids.size){setStatus('Сначала выберите объект или группу объектов на плане.');return false}
 const removed=items.filter(o=>ids.has(o.id));
 snapshot();
 items=items.filter(o=>!ids.has(o.id));
 selected=null;selectedIds.clear();drag=null;
 render();
 setStatus(`Удалено объектов: ${removed.length}`);
 return true;
}
$('deleteTrainer').addEventListener('click',e=>{
 e.preventDefault();e.stopPropagation();
 const chosen=items.filter(item=>selectedIds.has(item.id));
 const trainers=chosen.filter(item=>item.kind==='machine');
 if(!trainers.length){
  setStatus('В выделении нет тренажёров. Выберите один или несколько тренажёров.');
  return;
 }
 snapshot();const ids=new Set(trainers.map(o=>o.id));items=items.filter(o=>!ids.has(o.id));
 selectedIds=new Set([...selectedIds].filter(id=>!ids.has(id)));selected=selectedIds.values().next().value||null;
 render();setStatus(`Удалено тренажёров: ${trainers.length}`);
});
$('deleteAll').addEventListener('click',e=>{
 e.preventDefault();e.stopPropagation();
 if(!items.length&&!(room.polygon&&room.polygon.length)){
  setStatus('Планировка уже пустая.');
  return;
 }
 if(!window.confirm('Удалить все тренажёры, архитектурные объекты и контур помещения? Сохранённые варианты не будут затронуты.'))return;
 snapshot();
 items=[];
 room.polygon=[];highlightedWallIndex=null;
 selected=null;selectedIds.clear();drag=null;transform=null;
 drawingWalls=false;draftPoints=[];wallCursor=null;
 render();
 setStatus('Текущая планировка полностью очищена. Размеры помещения сохранены; можно нарисовать новый контур.');
});
document.addEventListener('keydown',e=>{
 if(document.body.inert)return;
 const tag=(e.target&&e.target.tagName||'').toLowerCase();
 if((e.key==='Delete'||e.key==='Backspace')&&!['input','textarea','select'].includes(tag)){
  if(selectedIds.size||selected){e.preventDefault();deleteSelected()}
 }
});
function checks(){let collisions=[];for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++){const a=items[i],b=items[j];if(Math.abs(a.x-b.x)<(a.w+b.w)/2&&Math.abs(a.y-b.y)<(a.d+b.d)/2)collisions.push([a.name,b.name])}
 $('checks').innerHTML=collisions.length?`<span class="danger-text">Обнаружено возможных пересечений: ${collisions.length}</span><br>`+collisions.slice(0,5).map(p=>p.join(' ↔ ').replace(/[&<>]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[ch]))).join('<br>'):`<span class="good">Явных пересечений по прямоугольным габаритам не найдено.</span><br><span class="muted">Проверка предварительная: рабочие зоны и повёрнутые контуры требуют отдельной инженерной проверки.</span>`}
function data(){return {version:8.5,club:session.client.gym,roomId:session.roomId,room,items,updatedAt:new Date().toISOString(),note:'Прототип. Размеры помещения необходимо подтвердить фактическими замерами.'}}
const signature=()=>JSON.stringify({room,items});
const changed=()=>signature()!==baseline;
window.addEventListener('beforeunload',e=>{if(changed()||session.dirty){e.preventDefault();e.returnValue='';}});
$('save').onclick=async()=>{if(!session.roomId||document.body.inert)return;document.body.inert=true;try{session.markDirty();await session.save(room,items);baseline=signature();setStatus('Черновик сохранён на сервере');await renderCatalog();}catch(e){setStatus(e.message);}finally{document.body.inert=false;}};
$('export').onclick=()=>{const blob=new Blob([JSON.stringify(data(),null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='club-floor-plan.json';a.click();URL.revokeObjectURL(a.href);setStatus('JSON-файл подготовлен')};
$('import').onclick=()=>$('file').click();$('file').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const d=JSON.parse(await f.text());if(!Array.isArray(d.items)||!d.room)throw Error();snapshot();room=d.room;if(!Array.isArray(room.polygon))room.polygon=[{x:0,y:0},{x:room.w,y:0},{x:room.w,y:room.h},{x:0,y:room.h}];items=d.items;selected=null;$('roomW').value=room.w;$('roomH').value=room.h;render();setStatus('Планировка импортирована')}catch{setStatus('Не удалось прочитать файл планировки')}e.target.value=''};
$('print').onclick=()=>window.print();
const controls=document.createElement('div');controls.className='floor-map-setup';
const floorSelect=document.createElement('select'),roomSelect=document.createElement('select');
floorSelect.setAttribute('aria-label','Этаж');roomSelect.setAttribute('aria-label','Помещение');
const button=(name,fn)=>{const b=document.createElement('button');b.textContent=name;b.onclick=async()=>{if(document.body.inert)return;document.body.inert=true;try{await fn()}catch(e){setStatus(e.message)}finally{document.body.inert=false}};controls.append(b);return b;};
const setupHint=document.createElement('p');setupHint.setAttribute('role','status');
const setupToggle=document.createElement('button');setupToggle.type='button';setupToggle.textContent='Свернуть −';setupToggle.setAttribute('aria-expanded','true');
const setupHeading=document.createElement('strong');setupHeading.textContent='Этажи и помещения';
controls.prepend(setupHeading,setupToggle,setupHint,floorSelect,roomSelect);
let setupCollapsed=false;
function applySetupCollapse(){const collapsed=setupCollapsed&&!!session.roomId;for(const el of controls.children)if(![setupHeading,setupToggle,setupHint].includes(el))el.hidden=collapsed;setupToggle.textContent=collapsed?'Развернуть +':'Свернуть −';setupToggle.setAttribute('aria-expanded',String(!collapsed));setupToggle.disabled=!session.roomId;}
setupToggle.onclick=()=>{setupCollapsed=!setupCollapsed;applySetupCollapse();};
document.querySelector('.top').after(controls);
function updateSetup(){
 const ready=!!session.roomId;
 applySetupCollapse();
 document.querySelector('.app').hidden=!ready;
 for(const id of ['save','export','print','saveVariant','variants','planName'])$(id).disabled=!ready;$('loadVariant').disabled=!ready||!selectedVariantId;$('deleteVariant').disabled=!ready||!selectedVariantId;
 setupHint.textContent=ready?'Редактируется: '+roomSelect.selectedOptions[0]?.textContent:!session.draft?.map.floors.length?'Шаг 1. Создайте первый этаж':!floorSelect.value?'Выберите этаж':roomSelect.options.length===1?'Шаг 2. Добавьте помещение':'Выберите помещение для начала работы';
}
function selectFloor(id){floorSelect.value=id;session.roomId=null;const rooms=session.draft.map.rooms.filter(r=>r.floor_id===id);options(roomSelect,rooms);if(rooms.length===1){roomSelect.value=rooms[0].id;openRoom(rooms[0].id);}updateSetup();}
function options(el,rows,selectedId){el.replaceChildren(new Option('Выберите…',''));for(const r of rows)el.add(new Option(r.name,r.id));el.value=selectedId||'';}
function sync(){options(floorSelect,session.draft.map.floors,floorSelect.value);options(roomSelect,session.draft.map.rooms.filter(r=>r.floor_id===floorSelect.value),session.roomId);}
const roomStorageKey='lift.floor-map.last-room:'+session.client.gym;
let selectedVariantId=null,selectedVariantLoaded=false;
async function refreshVariants(selectId=null){
 const select=$('variants');if(!select||!session.roomId)return;
 const data=await session.listVariants();select.replaceChildren(new Option(data.variants.length?'Выберите вариант…':'Нет сохранённых вариантов',''));
 for(const v of data.variants)select.add(new Option(v.name,v.id));
 if(selectId&&data.variants.some(v=>v.id===selectId))select.value=selectId;
 else if(selectedVariantId&&data.variants.some(v=>v.id===selectedVariantId))select.value=selectedVariantId;
 else {select.value='';selectedVariantId=null;selectedVariantLoaded=false;}
 $('loadVariant').disabled=!select.value;$('deleteVariant').disabled=!select.value;
}
$('variants').onchange=()=>{
 selectedVariantId=$('variants').value||null;selectedVariantLoaded=false;
 const option=$('variants').selectedOptions[0];
 if(selectedVariantId)$('planName').value=option.textContent;else $('planName').value='Основной вариант';
 $('loadVariant').disabled=!selectedVariantId;$('deleteVariant').disabled=!selectedVariantId;
};
function openRoom(id){const state=session.selectRoom(id,physicalCatalog);selectedVariantId=null;selectedVariantLoaded=false;$('planName').value='Основной вариант';$('variants').replaceChildren(new Option('Загрузка…',''));$('loadVariant').disabled=true;$('deleteVariant').disabled=true;room={wallHeight:3,wallHeights:[],...state.room};if(!room.polygon.length){room.w=12;room.h=18;room.polygon=[{x:0,y:0},{x:12,y:0},{x:12,y:18},{x:0,y:18}];}items=state.items;selected=null;selectedIds.clear();history=[];$('roomW').value=room.w;$('roomH').value=room.h;baseline=signature();render();updateSetup();try{localStorage.setItem(roomStorageKey,id)}catch{}void renderCatalog();void refreshVariants().catch(e=>setStatus(e.message));}
function allowSwitch(){if(!changed()&&!session.dirty)return true;setStatus('Сначала сохраните изменения или перезагрузите страницу для отмены');return false;}
floorSelect.onchange=()=>{if(!allowSwitch()){floorSelect.value=session.draft.map.rooms.find(r=>r.id===session.roomId)?.floor_id||'';sync();return;}selectFloor(floorSelect.value);};
roomSelect.onchange=()=>{if(!allowSwitch()){roomSelect.value=session.roomId||'';return;}if(roomSelect.value)try{openRoom(roomSelect.value)}catch(e){roomSelect.value=session.roomId||'';setStatus(e.message)}else session.roomId=null;updateSetup();};
button('Добавить этаж',async()=>{if(!allowSwitch())return;const name=prompt('Название этажа');if(!name)return;const r=await session.client.write('createFloor',{name});await session.load();floorSelect.value='';sync();selectFloor(r.result.id);});
button('Добавить помещение',async()=>{if(!allowSwitch()||!floorSelect.value)return;const name=prompt('Название помещения');if(!name)return;const r=await session.client.write('createRoom',{floorId:floorSelect.value,name});await session.load();sync();roomSelect.value=r.result.id;openRoom(r.result.id);});
button('Опубликовать карту',async()=>{if(!allowSwitch()||!confirm('Опубликовать карту всего клуба?'))return;await session.publish();setStatus('Карта опубликована');});
$('saveVariant').onclick=async()=>{
 try{
  if(!session.roomId)return setStatus('Выберите помещение');
  const name=$('planName').value.trim();if(!name)return setStatus('Введите название варианта');
  const renameOnly=Boolean(selectedVariantId&&!selectedVariantLoaded);
  const result=await session.saveVariant(name,selectedVariantId,room,items,renameOnly);
  if(!renameOnly)selectedVariantLoaded=true;
  selectedVariantId=result.variantId;$('planName').value=result.name;await refreshVariants(selectedVariantId);
  setStatus(result.created?'Вариант сохранён':result.renamed?'Вариант переименован':'Вариант обновлён');
 }catch(e){setStatus(e.message||'Не удалось сохранить вариант');}
};
$('loadVariant').onclick=async()=>{
 try{
  if(!selectedVariantId||!session.roomId)return;
  if(!allowSwitch())return;
  const state=await session.loadVariant(selectedVariantId,physicalCatalog);
  selectedVariantLoaded=true;room={wallHeight:3,wallHeights:[],...state.room};items=state.items;selected=null;selectedIds.clear();history=[];
  $('roomW').value=room.w;$('roomH').value=room.h;render();updateSetup();
  setStatus('Вариант загружен в редактор. Сохраните черновик, чтобы применить его к текущей планировке.');
 }catch(e){setStatus(e.message||'Не удалось загрузить вариант');}
};
$('deleteVariant').onclick=async()=>{
 try{
  if(!selectedVariantId||!session.roomId)return;
  if(!confirm('Удалить выбранный вариант планировки?'))return;
  await session.deleteVariant(selectedVariantId);selectedVariantId=null;selectedVariantLoaded=false;$('planName').value='Основной вариант';await refreshVariants();setStatus('Вариант удалён');
 }catch(e){setStatus(e.message||'Не удалось удалить вариант');}
};
for(const id of ['saveVariant','variants','planName'])$(id).disabled=true;
$('loadVariant').disabled=true;$('deleteVariant').disabled=true;
updateSetup();try{await session.load();await renderCatalog();sync();renderArchitectureCatalog();baseline=signature();render();const floors=session.draft.map.floors;let remembered=null;try{remembered=session.draft.map.rooms.find(r=>r.id===localStorage.getItem(roomStorageKey))}catch{}if(remembered){floorSelect.value=remembered.floor_id;sync();roomSelect.value=remembered.id;openRoom(remembered.id);}else if(floors.length===1)selectFloor(floors[0].id);else updateSetup();setStatus(session.roomId?'Помещение открыто':'Выберите этаж и помещение');}catch(e){setStatus(e.message);}
})();
