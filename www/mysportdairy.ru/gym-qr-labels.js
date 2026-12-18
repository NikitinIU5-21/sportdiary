import qrcode from "./vendor/qrcode-generator.js?v=2.0.4-pinned1";
import {qrUrl} from "./gym-qr.js?v=3";
const page={w:190,h:277,gap:3};
function configFor(w,h){
 const qr=Math.max(20,Math.min(w-10,h-22));
 const y=12+(h-22-qr)/2;
 return {w,h,qr,y,columns:Math.max(1,Math.floor((page.w+page.gap)/(w+page.gap))),rows:Math.max(1,Math.floor((page.h+page.gap)/(h+page.gap)))};
}
export const sizes=Object.freeze({
 "40x60":configFor(40,60),
 "50x70":configFor(50,70),
 "60x80":configFor(60,80),
 "70x100":configFor(70,100)
});
export function customLabelSize(width,height){
 const w=Number(width),h=Number(height);
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<30||w>150||h<45||h>200)throw Error("Допустимый размер наклейки: ширина 30–150 мм, высота 45–200 мм.");
 return configFor(w,h);
}
function resolveSize(size){
 if(typeof size==="string"&&sizes[size])return sizes[size];
 if(size&&typeof size==="object"&&Number.isInteger(size.w)&&Number.isInteger(size.h))return customLabelSize(size.w,size.h);
 throw Error("Выбери корректный размер наклейки.");
}
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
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
 const cfg=resolveSize(size);
 if(!item||!qrUrl(item.token)||typeof item.name!=="string"||!item.name.trim()||!["brand","mono"].includes(style))throw Error("Некорректная наклейка.");
 const matrix=qrMatrix(item.token),n=matrix.length,step=cfg.qr/(n+8),x=(cfg.w-cfg.qr)/2+4*step,y=cfg.y+4*step;
 const rawClub=String(item.gymName||"Бумеранг").trim(),club=Array.from(rawClub).length>Math.max(12,Math.floor(cfg.w/2))?Array.from(rawClub).slice(0,Math.max(11,Math.floor(cfg.w/2)-1)).join("")+"…":rawClub;
 const text=[
  {value:"MySportDiary",y:5,size:Math.min(3.3,cfg.w*.09),bold:true,color:style==="brand"?"#a51f3b":"#111111"},
  {value:club,y:10,size:Math.min(3,cfg.w*.08),bold:true,color:"#111111"}
 ];
 wrapName(item.name,Math.max(10,Math.floor(cfg.w/2.2))).forEach((value,i)=>text.push({value,y:cfg.y+cfg.qr+4.5+i*3,size:Math.min(2.8,cfg.w*.075),bold:true,color:"#111111"}));
 return {cfg,matrix,step,x,y,text,style};
}
export function labelSvg(item,size="50x70",style="brand"){
 const l=labelLayout(item,size,style),{cfg,matrix,step,x,y,text}=l;
 const path=matrix.flatMap((row,r)=>row.map((dark,c)=>dark?"M"+c+" "+r+"h1v1h-1z":"")).join("");
 return '<svg xmlns="http://www.w3.org/2000/svg" width="'+cfg.w+'mm" height="'+cfg.h+'mm" viewBox="0 0 '+cfg.w+' '+cfg.h+'" role="img" aria-label="QR-код: '+esc(item.name)+'">'+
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
 const cfg=resolveSize(size),perPage=cfg.columns*cfg.rows;
 return Array.from({length:Math.ceil(items.length/perPage)},(_,i)=>items.slice(i*perPage,(i+1)*perPage));
}
function downloadLabel(item,size,style,format){
 const a=document.createElement("a"),cfg=resolveSize(size),name=String(item.name||"equipment").normalize("NFKC").replace(/[^\p{L}\p{N}-]+/gu,"-").replace(/^-|-$/g,"").slice(0,50)||"equipment";
 a.download="qr-"+name+"-"+cfg.w+"x"+cfg.h+"."+format;
 let objectUrl;
 if(format==="svg"){objectUrl=URL.createObjectURL(new Blob([labelSvg(item,size,style)],{type:"image/svg+xml;charset=utf-8"}));a.href=objectUrl;}else a.href=labelCanvas(item,size,style).toDataURL("image/png");
 document.body.append(a);a.click();a.remove();if(objectUrl)setTimeout(()=>URL.revokeObjectURL(objectUrl),30000);
}
export function printLabels(items,size,style){
 if(!items.length)return;
 const cfg=resolveSize(size),single=items.length===1;
 document.querySelector("#gym-qr-print")?.remove();document.querySelector("#gym-qr-print-size")?.remove();
 const root=document.createElement("div");root.id="gym-qr-print";root.className="qr-print"+(single?" qr-print-single":"");
 root.style.setProperty("--qr-width",cfg.w+"mm");root.style.setProperty("--qr-height",cfg.h+"mm");root.style.setProperty("--qr-columns",String(cfg.columns));
 root.innerHTML=single?'<section class="qr-print-sheet">'+labelSvg(items[0],size,style)+'</section>':labelPages(items,size).map(page=>'<section class="qr-print-sheet">'+page.map(item=>labelSvg(item,size,style)).join("")+'</section>').join("");
 let pageStyle=null;
 if(single){pageStyle=document.createElement("style");pageStyle.id="gym-qr-print-size";pageStyle.textContent="@media print{@page{size:"+cfg.w+"mm "+cfg.h+"mm;margin:0}}";document.head.append(pageStyle);}
 document.body.append(root);document.body.classList.add("qr-printing");
 const clean=()=>{root.remove();pageStyle?.remove();document.body.classList.remove("qr-printing");};
 window.addEventListener("afterprint",clean,{once:true});try{window.print();}catch(e){clean();throw e;}
}
export {downloadLabel};
