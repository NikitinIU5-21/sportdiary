import {motions,samplePose} from './motions.js?v=1';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
const rad=x=>x*Math.PI/180;
function rotate(x,y,px,py,a){const c=Math.cos(a),s=Math.sin(a),dx=x-px,dy=y-py;return [px+dx*c-dy*s,py+dx*s+dy*c];}
// Follow the inner anatomical edge, rather than fading across the visible outer
// silhouette. Exterior pixels belong to the same limb as the hand or foot.
function section(poly,y){
 const lo=Math.min(...poly.map(p=>p[1])),hi=Math.max(...poly.map(p=>p[1]));
 y=clamp(y,lo+.01,hi-.01);
 const hits=[];for(let i=0,j=poly.length-1;i<poly.length;j=i++){const [a,b]=poly[i],[c,d]=poly[j];if((b>y)!==(d>y))hits.push(a+(c-a)*(y-b)/(d-b));}
 return hits.length?[Math.min(...hits),Math.max(...hits)]:null;
}
export function createMesh(r,cols=28,rows=52){
 const verts=[],indices=[],uv=[],joints=r.pivots.map(([x,y],i)=>{
  const poly=r.limbs[i],bottom=Math.max(...poly.map(p=>p[1])),ey=y+(bottom-y)*(i<2?.53:.52);
  const hits=[];for(let j=0,k=poly.length-1;j<poly.length;k=j++){const [a,b]=poly[j],[c,d]=poly[k];if((b>ey)!==(d>ey))hits.push(a+(c-a)*(ey-b)/(d-b));}
  const ex=hits.length?(Math.min(...hits)+Math.max(...hits))/2:x;
  return {x,y,ex,ey,bottom,handX:ex+(ex-x)*.55,handY:bottom-(bottom-y)*.06};
 });
 const feather=Math.max(22,r.w*.115);
 function makeVertex(x,y){
  const weights=joints.map((j,i)=>{
   const edge=section(r.limbs[i],y);
   const inner=edge?(i%2===0?edge[1]-x:x-edge[0]):-feather;
   const side=smooth((inner+feather*.35)/(feather*1.35));
   const attach=smooth((y-j.y+feather*.35)/(feather*2.0));
   const end=i<2?1-smooth((y-j.bottom+feather*.4)/(feather*1.8)):1;
   const lower=smooth((y-j.ey+feather)/(feather*2));
   return {w:side*attach*end,lower};
  });
  // Prevent a wrist from dragging the edge of the shorts with it.
  for(let i=2;i<4;i++)weights[i].w*=1-Math.max(weights[0].w,weights[1].w);
  const sum=weights.reduce((a,b)=>a+b.w,0);
  if(sum>1)for(const w of weights)w.w/=sum;
  return {x,y,weights,head:smooth((r.head[1]+feather-y)/(feather*2))};
 }
 for(let y=0;y<=rows;y++)for(let x=0;x<=cols;x++){
  const px=x*r.w/cols,py=y*r.h/rows;verts.push(makeVertex(px,py));uv.push(x/cols,y/rows);
 }
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const a=y*(cols+1)+x,b=a+1,c=a+cols+1,d=c+1;indices.push(a,b,c,b,d,c);}
 return {r,verts,uv:new Float32Array(uv),indices:new Uint16Array(indices),joints,makeVertex};
}
export function deformVertex(mesh,v,p){
 const {r,joints}=mesh;const {x,y}=v;
 const upper=[p[0],p[1],p[4],p[5]],lower=[p[2],p[3],p[6],p[7]];
 let dx=0,dy=0;
 for(let i=0;i<4;i++){const w=v.weights[i],j=joints[i];if(!w.w)continue;
  const bent=rotate(x,y,j.ex,j.ey,rad(lower[i]));
  const b=[x+(bent[0]-x)*w.lower,y+(bent[1]-y)*w.lower];
  const a=rotate(b[0],b[1],j.x,j.y,rad(upper[i]));
  dx+=(a[0]-x)*w.w;dy+=(a[1]-y)*w.w;
 }
 let h=rotate(x+dx,y+dy,r.head[0],r.head[1],rad(p[11])*v.head);
 const hipY=(joints[2].y+joints[3].y)/2;
 h=rotate(h[0],h[1],r.w/2,hipY,rad(p[8]));
 h[1]=r.h+(h[1]-r.h)*(1+p[10]/100)-p[9]*r.h/530;
 return h;
}
export function poseVertices(mesh,pose){const out=new Float32Array(mesh.verts.length*2);for(let i=0;i<mesh.verts.length;i++)out.set(deformVertex(mesh,mesh.verts[i],pose),i*2);return out;}
// Guard against flipped / highly stretched triangles. Keep body translation and
// rotation; attenuate local articulation only. The same transform is used for props.
export function boundedPose(mesh,p){
 const rigid=p.map((v,i)=>i>=8&&i<=10?v:0);
 const base=poseVertices(mesh,rigid),target=poseVertices(mesh,p),out=new Float32Array(base.length);
 const {indices,r}=mesh,area0=r.w*r.h/28/52;
 const measure=scale=>{
  for(let i=0;i<out.length;i++)out[i]=base[i]+(target[i]-base[i])*scale;
  let min=Infinity,max=0,stretch=0;
  for(let i=0;i<indices.length;i+=3){
   const a=indices[i]*2,b=indices[i+1]*2,d=indices[i+2]*2;
   const ux=out[b]-out[a],uy=out[b+1]-out[a+1],vx=out[d]-out[a],vy=out[d+1]-out[a+1];
   const bx=base[b]-base[a],by=base[b+1]-base[a+1],cx=base[d]-base[a],cy=base[d+1]-base[a+1];
   const ratio=(ux*vy-uy*vx)/(bx*cy-by*cx||area0);
   min=Math.min(min,ratio);max=Math.max(max,ratio);
   stretch=Math.max(stretch,Math.hypot(ux,uy)/(Math.hypot(bx,by)||1),Math.hypot(vx,vy)/(Math.hypot(cx,cy)||1),Math.hypot(ux-vx,uy-vy)/(Math.hypot(bx-cx,by-cy)||1));
  }
  return {min,max,stretch,ok:min>=.30&&max<=2.4&&stretch<=1.85};
 };
 let scale=1,stats=measure(scale);
 if(!stats.ok){let lo=0,hi=1;for(let i=0;i<8;i++){const m=(lo+hi)/2;if(measure(m).ok)lo=m;else hi=m;}scale=lo;stats=measure(scale);}
 return {positions:out,scale,stats,point(v){const a=deformVertex(mesh,v,rigid),b=deformVertex(mesh,v,p);return a.map((x,i)=>x+(b[i]-x)*scale);}};
}
export function fitFrame(points,W,H,pad,top){
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
 for(let i=0;i<points.length;i+=2){x0=Math.min(x0,points[i]+pad);x1=Math.max(x1,points[i]+pad);y0=Math.min(y0,points[i+1]+top);y1=Math.max(y1,points[i+1]+top);}
 const margin=9,k=Math.min(1,(W-2*margin)/(x1-x0||1),(H-2*margin)/(y1-y0||1));
 const cx=(x0+x1)/2,cy=(y0+y1)/2;
 const dx=clamp(cx,margin+(x1-x0)*k/2,W-margin-(x1-x0)*k/2)-cx*k;
 const dy=clamp(cy,margin+(y1-y0)*k/2,H-margin-(y1-y0)*k/2)-cy*k;
 return ([x,y])=>[(x+pad)*k+dx,(y+top)*k+dy];
}
const props={
 bottle:'<rect x="-7" y="-35" width="14" height="35" rx="5" fill="#418bb7" stroke="#d3edf5"/><rect x="-5" y="-41" width="10" height="7" rx="2" fill="#d3edf5"/>',
 towel:'<path d="M-18 -9Q0 -17 19 -8L13 34Q0 27 -12 35Z" fill="#e7e5df" stroke="#b6b5b4"/>',
 watch:'<rect x="-9" y="-10" width="18" height="17" rx="4" fill="#272b34" stroke="#d7dce5"/><path d="M0 -6V-2L5 0" fill="none" stroke="#fff"/>',
 dumbbell:'<path d="M-24 0H24" stroke="#7b8390" stroke-width="6"/><rect x="-26" y="-12" width="10" height="24" rx="3" fill="#303744"/><rect x="16" y="-12" width="10" height="24" rx="3" fill="#303744"/>',
 barbell:'<path d="M-68 0H68" stroke="#818894" stroke-width="5"/><path d="M-60 -15V15M60 -15V15M-50 -19V19M50 -19V19" stroke="#313946" stroke-width="9"/>',
 kettlebell:'<path d="M-9 5V-2Q-9 -13 0 -13Q9 -13 9 -2V5" fill="none" stroke="#303744" stroke-width="5"/><circle cy="17" r="13" fill="#353c49"/>',
 trophy:'<path d="M-15 -28H15L12 -10Q0 2 -12 -10ZM0 -5V11M-12 11H12" fill="#f3c55b" stroke="#ac7e25" stroke-width="4"/><path d="M-15 -24Q-30 -25 -19 -12M15 -24Q30 -25 19 -12" fill="none" stroke="#f3c55b" stroke-width="4"/>',
 medal:'<path d="M-7 -26L0 -4L7 -26" stroke="#b83543" stroke-width="5" fill="none"/><circle r="9" fill="#efc653" stroke="#9e7327"/>'
};
export function mountMesh(canvas,asset,src,rig,propLayer,{pad=90,top=65}={}){
 let gl,program,texture,pos,tex,idx,frame=0,alive=true,loaded=false,motion="idle",start=0,last=0,oldProp="";
 const mesh=createMesh(asset.rig),r=mesh.r,W=r.w+2*pad,H=r.h+2*top;
 const stop=()=>{cancelAnimationFrame(frame);frame=0;};
 const fallback=()=>{stop();loaded=false;canvas.hidden=true;canvas.dataset.renderer="fallback";rig.classList.remove("char-mesh-active");propLayer.replaceChildren();};
 try{
  gl=canvas.getContext("webgl",{alpha:true,antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:false,powerPreference:"low-power"});
  if(!gl){fallback();return null;}
  const shader=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){gl.deleteShader(s);throw Error("2D shader");}return s;};
  const vs=shader(gl.VERTEX_SHADER,"attribute vec2 p;attribute vec2 uv;varying vec2 v;uniform vec2 size;void main(){v=uv;gl_Position=vec4((p/size*2.0-1.0)*vec2(1.0,-1.0),0.,1.);}");
  const fs=shader(gl.FRAGMENT_SHADER,"precision mediump float;varying vec2 v;uniform sampler2D image;void main(){gl_FragColor=texture2D(image,v);}");
  program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error("2D link");
  gl.useProgram(program);gl.uniform2f(gl.getUniformLocation(program,"size"),W,H);
  pos=gl.createBuffer();tex=gl.createBuffer();idx=gl.createBuffer();
  const attr=(name,buffer,values,usage)=>{gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,values,usage);const a=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);};
  attr("p",pos,new Float32Array(mesh.verts.length*2),gl.DYNAMIC_DRAW);attr("uv",tex,mesh.uv,gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,idx);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STATIC_DRAW);
  texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  canvas.width=W;canvas.height=H;gl.viewport(0,0,W,H);gl.clearColor(0,0,0,0);gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
 }catch{fallback();return null;}
 const image=new Image();
 function draw(t){
  if(!alive||!loaded)return;
  const p=samplePose(motion,t-start),bounded=boundedPose(mesh,p),out=bounded.positions;
  const fit=fitFrame(out,W,H,pad,top);
  for(let i=0;i<out.length;i+=2){const q=fit([out[i],out[i+1]]);out[i]=q[0];out[i+1]=q[1];}
  canvas.dataset.poseScale=String(bounded.scale.toFixed(3));
  gl.bindBuffer(gl.ARRAY_BUFFER,pos);gl.bufferSubData(gl.ARRAY_BUFFER,0,out);gl.clear(gl.COLOR_BUFFER_BIT);gl.drawElements(gl.TRIANGLES,mesh.indices.length,gl.UNSIGNED_SHORT,0);
  const prop=motions[motion]?.prop||"";
  if(prop!==oldProp){propLayer.innerHTML=props[prop]||"";oldProp=prop;}
  if(prop){const j=mesh.joints[prop==="watch"?0:1],hand=fit(bounded.point(mesh.makeVertex(j.handX,j.handY)));propLayer.setAttribute("transform","translate("+hand[0]+" "+hand[1]+")");}
 }
 function loop(t){frame=0;if(!alive||!loaded||motion==="idle"||document.hidden)return;if(t-last>=32){last=t;draw(t);}frame=requestAnimationFrame(loop);}
 function play(name){motion=motions[name]?name:"idle";start=performance.now();last=0;stop();if(!loaded)return;draw(start);if(motion!=="idle"&&!document.hidden)frame=requestAnimationFrame(loop);}
 function visibility(){if(document.hidden)stop();else play(motion);}
 image.onload=()=>{if(!alive)return;try{gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);loaded=true;canvas.hidden=false;canvas.dataset.renderer="mesh";rig.classList.add("char-mesh-active");play(motion);}catch{fallback();}};
 image.onerror=fallback;image.src=src;canvas.addEventListener("webglcontextlost",fallback);document.addEventListener("visibilitychange",visibility);
 return {play,seek(name,ms){if(!alive||!loaded)return null;stop();motion=motions[name]?name:"idle";start=0;draw(ms);const pixels=new Uint8Array(W*H*4);gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,pixels);let visible=0,hash=2166136261;for(let i=0;i<pixels.length;i+=4){if(pixels[i+3]>16)visible++;for(let k=0;k<4;k++)hash=Math.imul(hash^pixels[i+k],16777619);}return {visible,hash:hash>>>0,width:W,height:H,scale:Number(canvas.dataset.poseScale),png:canvas.toDataURL("image/png")};},destroy(){alive=false;stop();document.removeEventListener("visibilitychange",visibility);image.onload=image.onerror=null;canvas.removeEventListener("webglcontextlost",fallback);for(const b of [pos,tex,idx])gl.deleteBuffer(b);gl.deleteTexture(texture);gl.deleteProgram(program);gl.getExtension("WEBGL_lose_context")?.loseContext();}};
}
