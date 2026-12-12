/* Lift Diary onboarding engine: isolated UI, no workout persistence. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports) module.exports=api;
  else root.LiftOnboarding=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  function validate(steps){
    if(!Array.isArray(steps)||!steps.length) throw new TypeError('At least one step is required');
    const ids=new Set();
    return steps.map(s=>{
      if(!s||typeof s.id!=='string'||!s.id||ids.has(s.id)||!['action','manual'].includes(s.advance)||typeof s.title!=='string'||typeof s.text!=='string') throw new TypeError('Invalid or duplicate onboarding step');
      if(s.target!=null&&(typeof s.target!=='string'||!s.target)) throw new TypeError('Invalid target');
      if(s.advance==='action'&&!s.target) throw new TypeError('Action step requires a target');
      ids.add(s.id);
      return Object.freeze({...s});
    });
  }
  function createState(steps,resumeId){
    const list=validate(steps);
    let index=list.findIndex(s=>s.id===resumeId);
    if(index<0) index=0;
    let status='in_progress';
    function snapshot(){return {status,index,total:list.length,step:list[index]};}
    function forward(id,mode){
      if(status!=='in_progress'||list[index].id!==id||list[index].advance!==mode) return false;
      if(index===list.length-1) status='completed'; else index++;
      return true;
    }
    return Object.freeze({
      snapshot,
      complete:id=>forward(id,'action'),
      next:id=>forward(id,'manual'),
      back(){if(status!=='in_progress'||index===0)return false;index--;return true;},
      exit(reason){if(status!=='in_progress'||!['paused','skipped'].includes(reason))return false;status=reason;return true;}
    });
  }
  function clippedHole(rect,viewport,padding=8){
    if(!rect||rect.width<=0||rect.height<=0||rect.right<=viewport.left||rect.left>=viewport.right||rect.bottom<=viewport.top||rect.top>=viewport.bottom)return null;
    const left=Math.max(viewport.left,rect.left-padding),top=Math.max(viewport.top,rect.top-padding);
    const right=Math.min(viewport.right,rect.right+padding),bottom=Math.min(viewport.bottom,rect.bottom+padding);
    return right>left&&bottom>top?{left,top,right,bottom,width:right-left,height:bottom-top}:null;
  }
  function masks(v,h){
    const rect=(left,top,right,bottom)=>({left,top,width:Math.max(0,right-left),height:Math.max(0,bottom-top)});
    return h?[rect(v.left,v.top,v.right,h.top),rect(v.left,h.bottom,v.right,v.bottom),rect(v.left,h.top,h.left,h.bottom),rect(h.right,h.top,v.right,h.bottom)]:[rect(v.left,v.top,v.right,v.bottom),rect(0,0,0,0),rect(0,0,0,0),rect(0,0,0,0)];
  }
  function placement(v,h,desiredHeight,mobile){
    const gap=12,margin=12;
    const width=Math.max(1,Math.min(mobile?v.right-v.left-2*margin:360,v.right-v.left-2*margin));
    const maxHeight=Math.max(1,v.bottom-v.top-2*margin);
    const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
    if(!h)return {left:v.left+(v.right-v.left-width)/2,top:v.top+margin,maxHeight,width};
    const below=v.bottom-h.bottom-gap-margin,above=h.top-v.top-gap-margin;
    const sideRight=v.right-h.right-gap-margin,sideLeft=h.left-v.left-gap-margin;
    const horizontal=!mobile&&(sideRight>=width||sideLeft>=width);
    if(horizontal)return {left:sideRight>=width?h.right+gap:h.left-gap-width,top:clamp(h.top,v.top+margin,v.bottom-margin-Math.min(maxHeight,desiredHeight)),maxHeight,width};
    const useBelow=below>=desiredHeight||below>=above;
    const available=Math.max(1,useBelow?below:above);
    const height=Math.min(desiredHeight,available);
    return {left:mobile?v.left+margin:clamp(h.left,v.left+margin,v.right-margin-width),top:useBelow?h.bottom+gap:h.top-gap-height,maxHeight:available,width};
  }
  function createEngine(options={}){
    const doc=options.document||document, win=doc.defaultView;
    let state,layer,panels,outline,card,title,description,progress,next,back,pause,skip,notice,observer,frame,previousFocus,lastTarget,lastStep,focusPending;
    let viewedAt=0;
    const clock=()=>win.performance.now();
    const notify=(type,extra={})=>{
      if(type==='step_view')viewedAt=clock();
      if(typeof options.onEvent==='function')options.onEvent({type,...state.snapshot(),...extra});
    };
    function viewport(){
      const vv=win.visualViewport;
      const left=vv?vv.offsetLeft:0,top=vv?vv.offsetTop:0;
      return {left,top,right:left+(vv?vv.width:win.innerWidth),bottom:top+(vv?vv.height:win.innerHeight)};
    }
    function findTarget(id){
      if(!id)return null;
      const resolved=typeof options.resolveTarget==='function'?options.resolveTarget(id):null;
      const nodes=typeof options.resolveTarget==='function'?(resolved?[resolved]:[]):doc.querySelectorAll('[data-tour-id]');
      for(const node of nodes){
        if((!resolved&&node.getAttribute('data-tour-id')!==id)||!node.isConnected)continue;
        const style=win.getComputedStyle(node),r=node.getBoundingClientRect();
        if(style.visibility!=='hidden'&&style.display!=='none'&&r.width>0&&r.height>0)return node;
      }
      return null;
    }
    function applyRect(node,r){for(const k of ['left','top','width','height'])node.style[k]=r[k]+'px';}
    function schedule(){if(layer&&!frame)frame=win.requestAnimationFrame(()=>{frame=0;render();});}
    function render(){
      if(!layer)return;
      const snap=state.snapshot(),s=snap.step,v=viewport();
      const changed=lastStep!==s.id;
      if(changed){
        lastStep=s.id;lastTarget=null;focusPending=true;
        title.textContent=s.title;description.textContent=s.text;
        progress.textContent='Шаг '+(snap.index+1)+' из '+snap.total;
        next.hidden=s.advance!=='manual';back.disabled=snap.index===0;
      }
      const target=findTarget(s.target);
      if(target&&lastTarget!==target){
        lastTarget=target;
        const r=target.getBoundingClientRect();
        if(r.top<v.top+16||r.bottom>v.bottom-16)target.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
      }
      const hole=clippedHole(target&&target.getBoundingClientRect(),v);
      notice.hidden=!s.target||!!hole;
      notice.textContent=hole?'':'Элемент пока недоступен. Можно вернуться назад или продолжить обучение позже.';
      masks(v,hole).forEach((r,i)=>applyRect(panels[i],r));
      outline.hidden=!hole;
      if(hole)applyRect(outline,hole);
      const measured=card.scrollHeight||220;
      const p=placement(v,hole,measured,v.right-v.left<=600);
      // If the target fills nearly the whole visible viewport, keep exit controls reachable.
      const fit=p.maxHeight>=Math.min(140,measured);
      const pos=fit?p:placement(v,null,measured,true);
      if(!fit&&hole){notice.hidden=false;notice.textContent='Недостаточно места для подсказки. Прокрутите экран или измените его ориентацию.';}
      card.style.width=pos.width+'px';card.style.left=pos.left+'px';card.style.top=pos.top+'px';card.style.maxHeight=pos.maxHeight+'px';
      if(focusPending&&(!s.target||target)){
        focusPending=false;
        title.focus({preventScroll:true});
      }
    }
    function el(tag,cls,text){const n=doc.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;}
    function btn(text,handler){const n=el('button','ld-tour-button',text);n.type='button';n.addEventListener('click',handler);return n;}
    function transition(method,id){
      if(!state||!layer)return false;
      const before=state.snapshot();
      if(!state[method](id))return false;
      if(method==='back')notify('back',{fromStepId:before.step.id});
      else notify('step_complete',{completedStepId:before.step.id,elapsedMs:Math.min(1800000,Math.max(0,Math.round(clock()-viewedAt)))});
      if(state.snapshot().status==='completed'){notify('complete');cleanup();}else{notify('step_view');render();}
      return true;
    }
    function exit(reason){
      if(!state||!layer||!state.exit(reason))return false;
      notify(reason);cleanup();return true;
    }
    function keydown(e){
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();exit('paused');return;}
      if(e.key!=='Tab')return;
      const target=findTarget(state.snapshot().step.target);
      const selector='button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
      const allowed=[...(!options.readOnly&&target?[target,...target.querySelectorAll(selector)]:[]),...card.querySelectorAll(selector)].filter(n=>n.matches(selector)&&!n.hidden&&n.getClientRects().length);
      if(!allowed.length){e.preventDefault();title.focus();return;}
      const i=allowed.indexOf(doc.activeElement);
      const nextIndex=i<0?(e.shiftKey?allowed.length-1:0):(i+(e.shiftKey?-1:1)+allowed.length)%allowed.length;
      e.preventDefault();allowed[nextIndex].focus();
    }
    function cleanup(){
      if(frame)win.cancelAnimationFrame(frame);frame=0;
      if(observer)observer.disconnect();observer=null;
      win.removeEventListener('resize',schedule);win.removeEventListener('scroll',schedule,true);
      if(win.visualViewport){win.visualViewport.removeEventListener('resize',schedule);win.visualViewport.removeEventListener('scroll',schedule);}
      doc.removeEventListener('keydown',keydown,true);
      if(layer)layer.remove();layer=null;
      if(previousFocus&&previousFocus.isConnected&&typeof previousFocus.focus==='function')previousFocus.focus({preventScroll:true});
      previousFocus=null;lastStep=null;lastTarget=null;
    }
    function start(steps,{stepId}={}){
      if(layer)throw new Error('Onboarding already active');
      state=createState(steps,stepId);previousFocus=doc.activeElement;
      layer=el('div','ld-tour-layer');
      panels=Array.from({length:4},()=>el('div','ld-tour-mask'));
      outline=el('div','ld-tour-outline');outline.setAttribute('aria-hidden','true');
      card=el('section','ld-tour-card');card.setAttribute('role','region');card.setAttribute('aria-label','Интерактивное обучение');
      progress=el('p','ld-tour-progress');progress.setAttribute('aria-live','polite');
      title=el('h2','ld-tour-title');title.tabIndex=-1;
      description=el('p','ld-tour-description');
      notice=el('p','ld-tour-notice');notice.setAttribute('role','status');
      const actions=el('div','ld-tour-actions');
      back=btn('Назад',()=>transition('back'));
      next=btn('Далее',()=>transition('next',state.snapshot().step.id));next.classList.add('ld-tour-primary');
      pause=btn('Позже',()=>exit('paused'));skip=btn('Пропустить',()=>exit('skipped'));
      actions.append(back,next,pause,skip);card.append(progress,title,description,notice,actions);
      if(options.readOnly)layer.classList.add('ld-tour-readonly');
      layer.append(...panels,outline,card);doc.body.append(layer);
      if(typeof options.decorateCard==='function')options.decorateCard(card);
      win.addEventListener('resize',schedule);win.addEventListener('scroll',schedule,true);
      if(win.visualViewport){win.visualViewport.addEventListener('resize',schedule);win.visualViewport.addEventListener('scroll',schedule);}
      doc.addEventListener('keydown',keydown,true);
      observer=new win.MutationObserver(records=>{if(records.some(r=>!layer||!layer.contains(r.target)||(r.attributeName==='hidden'&&r.target.classList?.contains('ld-tour-guide'))))schedule();});
      observer.observe(doc.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','style','hidden','data-tour-id']});
      render();notify(stepId?'resume':'start');notify('step_view');return state.snapshot();
    }
    return Object.freeze({start,complete:id=>transition('complete',id),pause:()=>exit('paused'),skip:()=>exit('skipped'),snapshot:()=>state?state.snapshot():null,destroy:cleanup});
  }
  return Object.freeze({createState,clippedHole,masks,placement,createEngine});
});
