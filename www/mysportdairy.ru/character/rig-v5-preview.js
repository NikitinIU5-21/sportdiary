// Isolated 5.0 proof of concept; not used by the normal workout renderer.
import {solveRig} from './rig-v5.js?v=3';
export function createRigPreview(canvas,binding){
 const {rig,layers}=binding,W=rig.width+180,H=rig.height+130;canvas.width=W;canvas.height=H;
 const gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:true,powerPreference:'low-power'});
 if(!gl)throw Error('WebGL unavailable for rig experiment');
 const shader=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const error=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(error);}return s;};
 const program=gl.createProgram(),vs=shader(gl.VERTEX_SHADER,'attribute vec2 p;attribute vec2 uv;varying vec2 v;uniform vec2 size;void main(){v=uv;gl_Position=vec4((p/size*2.0-1.0)*vec2(1.0,-1.0),0.,1.);}'),fs=shader(gl.FRAGMENT_SHADER,'precision mediump float;varying vec2 v;uniform sampler2D image;void main(){gl_FragColor=texture2D(image,v);}');
 gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Rig shader link failed');
 gl.useProgram(program);gl.uniform2f(gl.getUniformLocation(program,'size'),W,H);gl.uniform1i(gl.getUniformLocation(program,'image'),0);
 const attr=(name,data,usage)=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,data,usage);const loc=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);return b;};
 const pos=attr('p',new Float32Array(rig.mesh.verts.length*2),gl.DYNAMIC_DRAW),uv=attr('uv',rig.mesh.uv,gl.STATIC_DRAW);
 const entries=layers.map(layer=>{
  const idx=gl.createBuffer(),texture=gl.createTexture(),indices=Uint16Array.from(Array.from(layer.faces).flatMap(i=>Array.from(rig.mesh.indices.subarray(i*3,i*3+3))));
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,idx);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
  gl.bindTexture(gl.TEXTURE_2D,texture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,layer.width,layer.height,0,gl.RGBA,gl.UNSIGNED_BYTE,layer.rgba);return {idx,texture,count:indices.length};
 });
 gl.viewport(0,0,W,H);gl.clearColor(0,0,0,0);gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
 return {seek(name,ms){
  const frame=solveRig(binding,name,ms);gl.bindBuffer(gl.ARRAY_BUFFER,pos);gl.bufferSubData(gl.ARRAY_BUFFER,0,frame.positions);gl.clear(gl.COLOR_BUFFER_BIT);
  for(const entry of entries){gl.bindTexture(gl.TEXTURE_2D,entry.texture);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,entry.idx);gl.drawElements(gl.TRIANGLES,entry.count,gl.UNSIGNED_SHORT,0);}
  const pixels=new Uint8Array(W*H*4);gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,pixels);let visible=0,hash=2166136261;
  for(let i=0;i<pixels.length;i+=4){if(pixels[i+3]>16)visible++;for(let k=0;k<4;k++)hash=Math.imul(hash^pixels[i+k],16777619);}
  return {scale:frame.scale,legacyScale:frame.legacyScale,weightedScale:frame.weightedScale,legacyWeighted:frame.legacyWeighted,groupScales:frame.groupScales,mode:frame.mode,stats:frame.stats,visible,hash:hash>>>0,png:canvas.toDataURL('image/png')};
 },destroy(){for(const e of entries){gl.deleteBuffer(e.idx);gl.deleteTexture(e.texture);}gl.deleteBuffer(pos);gl.deleteBuffer(uv);gl.deleteProgram(program);gl.getExtension('WEBGL_lose_context')?.loseContext();}};
}
