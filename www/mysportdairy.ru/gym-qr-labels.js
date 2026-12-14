import qrcode from "./vendor/qrcode-generator.js?v=2.0.4-pinned1";
import {qrUrl} from "./gym-qr.js?v=1";
export const sizes=Object.freeze({"50x70":{w:50,h:70,qr:34,y:19,columns:3,rows:3},"40x60":{w:40,h:60,qr:30,y:16,columns:4,rows:4}});
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
export function qrMatrix(token){
 const url=qrUrl(token);if(!url)throw Error("Некорректная ссылка QR.");
 const q=qrcode(0,"Q");q.addData(url,"Byte");q.make();
 return Array.from({length:q.getModuleCount()},(_,r)=>Array.from({length:q.getModuleCount()},(_,c)=>q.isDark(r,c)));
}
function wrapName(value,max){
 const words=String(value??"").trim().split(/\s+/).flatMap(w=>Array.from(w).length>max?Array.from({length:Math.ceil(Array.from(w).length/max)},(_,i)=>Array.from(w).slice(i*max,(i+1)*max).join("")):[w]);
 const lines=[];let current="";
 for(const word of words){if(!current)current=word;else if(Array.from(current+" "+word).length<=max)current+=" "+word;else{lines.push(current);current=word;}}
 if(current)lines.push(current);
 if(lines.length>2){lines[1]=Array.from(lines[1]).slice(0,max-1).join("")+"…";lines.length=2;}
 return lines;
}
export function labelLayout(item,size="50x70",style="brand"){
 const cfg=sizes[size];if(!cfg||!["brand","mono"].includes(style)||!/^MSD-[0-9]{6,20}$/.test(item.code??""))throw Error("Некорректная наклейка.");
 const matrix=qrMatrix(item.token),n=matrix.length,step=cfg.qr/(n+8),x=(cfg.w-cfg.qr)/2+4*step,y=cfg.y+4*step;
 const text=[{value:"MySportDiary",y:5,size:3.3,bold:true,color:style==="brand"?"#a51f3b":"#111111"}];
 wrapName(item.name,size==="50x70"?25:20).forEach((value,i)=>text.push({value,y:9.5+3.1*i,size:2.9,bold:true,color:"#111111"}));
 text.push({value:item.code,y:cfg.y-1.6,size:2.5,bold:false,color:"#111111"},
  {value:"Сканируй — тренируйся",y:cfg.y+cfg.qr+4.4,size:2.7,bold:true,color:"#111111"},
  {value:"mysportdiary.ru",y:cfg.y+cfg.qr+8,size:2.3,bold:false,color:"#111111"});
 return {cfg,matrix,step,x,y,text,style};
}
export function labelSvg(item,size="50x70",style="brand"){
 const l=labelLayout(item,size,style),{cfg,matrix,step,x,y,text}=l;
 // Integer module coordinates in a scaled group avoid cumulative rounding errors.
 const path=matrix.flatMap((row,r)=>row.map((dark,c)=>dark?"M"+c+" "+r+"h1v1h-1z":"")).join("");
 return '<svg xmlns="http://www.w3.org/2000/svg" width="'+cfg.w+'mm" height="'+cfg.h+'mm" viewBox="0 0 '+cfg.w+' '+cfg.h+'" role="img" aria-label="'+esc(item.code)+'">'+
  '<rect width="'+cfg.w+'" height="'+cfg.h+'" fill="#fff"/><rect x=".2" y=".2" width="'+(cfg.w-.4)+'" height="'+(cfg.h-.4)+'" rx="1" fill="none" stroke="#ccc" stroke-width=".2"/>'+
  '<g transform="translate('+x+' '+y+') scale('+step+')" fill="#000" shape-rendering="crispEdges"><path d="'+path+'"/></g>'+
  text.map(t=>'<text x="'+cfg.w/2+'" y="'+t.y+'" text-anchor="middle" font-family="Arial, sans-serif" font-size="'+t.size+'" font-weight="'+(t.bold?"700":"400")+'" fill="'+t.color+'">'+esc(t.value)+'</text>').join("")+'</svg>';
}
export function labelCanvas(item,size="50x70",style="brand",density=12){
 const {cfg,matrix,text}=labelLayout(item,size,style);const c=document.createElement("canvas");c.width=cfg.w*density;c.height=cfg.h*density;
 const ctx=c.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,c.width,c.height);ctx.strokeStyle="#ccc";ctx.lineWidth=1;ctx.strokeRect(1,1,c.width-2,c.height-2);
 const module=Math.floor(cfg.qr*density/(matrix.length+8)),left=Math.floor((c.width-module*(matrix.length+8))/2)+4*module,top=Math.round(cfg.y*density)+4*module;
 ctx.fillStyle="#000";matrix.forEach((row,r)=>row.forEach((dark,col)=>{if(dark)ctx.fillRect(left+col*module,top+r*module,module,module);}));
 ctx.textAlign="center";ctx.textBaseline="alphabetic";
 for(const t of text){ctx.fillStyle=t.color;ctx.font=(t.bold?"bold ":"")+t.size*density+"px Arial, sans-serif";ctx.fillText(t.value,c.width/2,t.y*density,c.width-4*density);}
 return c;
}
export function labelPages(items,size="50x70"){
 const cfg=sizes[size];if(!cfg)throw Error("Некорректный формат.");const perPage=cfg.columns*cfg.rows;
 return Array.from({length:Math.ceil(items.length/perPage)},(_,i)=>items.slice(i*perPage,(i+1)*perPage));
}
function downloadLabel(item,size,style,format){
 const a=document.createElement("a");a.download=item.code+"-"+size+"."+format;
 let objectUrl;
 if(format==="svg"){objectUrl=URL.createObjectURL(new Blob([labelSvg(item,size,style)],{type:"image/svg+xml;charset=utf-8"}));a.href=objectUrl;}else a.href=labelCanvas(item,size,style).toDataURL("image/png");
 document.body.append(a);a.click();a.remove();if(objectUrl)setTimeout(()=>URL.revokeObjectURL(objectUrl),30000);
}
export function printLabels(items,size,style){
 if(!items.length)return;
 document.querySelector("#gym-qr-print")?.remove();
 const root=document.createElement("div");root.id="gym-qr-print";root.className="qr-print "+(size==="50x70"?"qr-large":"qr-small");
 root.innerHTML=labelPages(items,size).map(page=>'<section class="qr-print-sheet">'+page.map(item=>labelSvg(item,size,style)).join("")+'</section>').join("");
 document.body.append(root);document.body.classList.add("qr-printing");
 const clean=()=>{root.remove();document.body.classList.remove("qr-printing");};
 window.addEventListener("afterprint",clean,{once:true});try{window.print();}catch(e){clean();throw e;}
}
export {downloadLabel};
