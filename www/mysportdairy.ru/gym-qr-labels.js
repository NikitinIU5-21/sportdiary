import qrcode from "./vendor/qrcode-generator.js?v=2.0.4-pinned1";
import {qrUrl} from "./gym-qr.js?v=1";

export const sizes=Object.freeze({
 "50x70":{w:50,h:70},
 "40x60":{w:40,h:60},
 "60x80":{w:60,h:80},
 "70x100":{w:70,h:100}
});
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function normalizeSize(size="50x70"){
 const cfg=typeof size==="string"?sizes[size]:size;
 if(!cfg||!Number.isInteger(Number(cfg.w))||!Number.isInteger(Number(cfg.h)))throw Error("Некорректный формат наклейки.");
 const w=Number(cfg.w),h=Number(cfg.h);
 if(w<25||w>150||h<35||h>200)throw Error("Размер наклейки: ширина 25–150 мм, высота 35–200 мм.");
 return {w,h};
}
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
export function labelLayout(item,size="50x70",style="brand",clubName){
 const cfg=normalizeSize(size);
 if(!item||typeof item.token!=="string"||!item.name||!["brand","mono"].includes(style))throw Error("Некорректная наклейка.");
 const gym=String(clubName??item.gymName??item.clubName??"Бумеранг").trim()||"Бумеранг";
 const matrix=qrMatrix(item.token),n=matrix.length;
 const qr=Math.min(cfg.w-8,cfg.h*.62),qrTop=cfg.h*.20,step=qr/(n+8);
 const x=(cfg.w-qr)/2+4*step,y=qrTop+4*step;
 const maxChars=Math.max(12,Math.floor((cfg.w-8)*.58));
 const nameLines=wrapName(item.name,maxChars);
 const font=Math.max(1.8,Math.min(3.1,cfg.w*.062));
 const text=[
  {value:"MySportDiary",y:cfg.h*.075,size:Math.min(3.8,cfg.w*.078),bold:true,color:style==="brand"?"#a51f3b":"#111111"},
  {value:gym,y:cfg.h*.15,size:Math.min(4.6,cfg.w*.09),bold:true,color:"#111111"}
 ];
 nameLines.forEach((value,i)=>text.push({value,y:cfg.h-(nameLines.length-i-1)*font*1.25-cfg.h*.045,size:font,bold:true,color:"#111111"}));
 return {cfg,matrix,step,x,y,text,style,qr,gym,nameLines};
}
export function labelSvg(item,size="50x70",style="brand",clubName){
 const l=labelLayout(item,size,style,clubName),{cfg,matrix,step,x,y,text,gym}=l;
 const path=matrix.flatMap((row,r)=>row.map((dark,c)=>dark?"M"+c+" "+r+"h1v1h-1z":"")).join("");
 return '<svg xmlns="http://www.w3.org/2000/svg" width="'+cfg.w+'mm" height="'+cfg.h+'mm" viewBox="0 0 '+cfg.w+' '+cfg.h+'" role="img" aria-label="'+esc("MySportDiary · "+gym+" · "+item.name)+'">'+
  '<rect width="'+cfg.w+'" height="'+cfg.h+'" fill="#fff"/><rect x=".2" y=".2" width="'+(cfg.w-.4)+'" height="'+(cfg.h-.4)+'" rx="1" fill="none" stroke="#ccc" stroke-width=".2"/>'+
  '<g transform="translate('+x+" "+y+') scale('+step+')" fill="#000" shape-rendering="crispEdges"><path d="'+path+'"/></g>'+
  text.map(t=>'<text x="'+cfg.w/2+'" y="'+t.y+'" text-anchor="middle" font-family="Arial, sans-serif" font-size="'+t.size+'" font-weight="'+(t.bold?"700":"400")+'" fill="'+t.color+'">'+esc(t.value)+'</text>').join("")+'</svg>';
}
export function labelCanvas(item,size="50x70",style="brand",density=12,clubName){
 const {cfg,matrix,text}=labelLayout(item,size,style,clubName);
 const c=document.createElement("canvas");c.width=cfg.w*density;c.height=cfg.h*density;
 const ctx=c.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,c.width,c.height);ctx.strokeStyle="#ccc";ctx.lineWidth=1;ctx.strokeRect(1,1,c.width-2,c.height-2);
 const module=Math.floor(Math.min(cfg.w-8,cfg.h*.62)*density/(matrix.length+8));
 const left=Math.floor((c.width-module*(matrix.length+8))/2)+4*module;
 const top=Math.round(cfg.h*.20*density)+4*module;
 ctx.fillStyle="#000";matrix.forEach((row,r)=>row.forEach((dark,col)=>{if(dark)ctx.fillRect(left+col*module,top+r*module,module,module);}));
 ctx.textAlign="center";ctx.textBaseline="alphabetic";
 for(const t of text){ctx.fillStyle=t.color;ctx.font=(t.bold?"bold ":"")+t.size*density+"px Arial, sans-serif";ctx.fillText(t.value,c.width/2,t.y*density,c.width-4*density);}
 return c;
}
export function labelPages(items,size="50x70"){
 const cfg=normalizeSize(size),gap=3,columns=Math.max(1,Math.floor((194+gap)/(cfg.w+gap))),rows=Math.max(1,Math.floor((281+gap)/(cfg.h+gap))),perPage=columns*rows;
 return {pages:Array.from({length:Math.ceil(items.length/perPage)},(_,i)=>items.slice(i*perPage,(i+1)*perPage)),columns,rows,perPage};
}
function safeFileName(value){return String(value??"qr").normalize("NFKC").toLowerCase().replace(/[^a-z0-9а-яё]+/giu,"-").replace(/^-+|-+$/g,"").slice(0,48)||"qr";}
function downloadLabel(item,size,style,format,clubName){
 const cfg=normalizeSize(size),a=document.createElement("a");a.download="qr-"+safeFileName(item.name)+"-"+cfg.w+"x"+cfg.h+"."+format;
 let objectUrl;
 if(format==="svg"){objectUrl=URL.createObjectURL(new Blob([labelSvg(item,size,style,clubName)],{type:"image/svg+xml;charset=utf-8"}));a.href=objectUrl;}
 else a.href=labelCanvas(item,size,style,12,clubName).toDataURL("image/png");
 document.body.append(a);a.click();a.remove();if(objectUrl)setTimeout(()=>URL.revokeObjectURL(objectUrl),30000);
}
export function printLabels(items,size="50x70",style="brand",clubName){
 if(!items.length)return;
 document.querySelector("#gym-qr-print")?.remove();
 const cfg=normalizeSize(size),root=document.createElement("div"),styleNode=document.createElement("style");
 root.id="gym-qr-print";
 if(items.length===1){
  root.className="qr-print qr-print-one";
  root.innerHTML=labelSvg(items[0],size,style,clubName);
  styleNode.textContent="@page{size:"+cfg.w+"mm "+cfg.h+"mm;margin:0}#gym-qr-print{width:"+cfg.w+"mm;height:"+cfg.h+"mm}#gym-qr-print svg{display:block;width:"+cfg.w+"mm;height:"+cfg.h+"mm;max-width:none;print-color-adjust:exact;-webkit-print-color-adjust:exact}";
 }else{
  const {pages,columns}=labelPages(items,size);
  root.className="qr-print qr-print-multi";
  root.innerHTML=pages.map(page=>'<section class="qr-print-sheet" style="grid-template-columns:repeat('+columns+','+cfg.w+'mm)">'+page.map(item=>labelSvg(item,size,style,clubName)).join("")+'</section>').join("");
  styleNode.textContent="@page{size:A4 portrait;margin:8mm}.qr-print-sheet{width:194mm;min-height:281mm;display:grid;justify-content:start;align-content:start;grid-auto-rows:"+cfg.h+"mm;gap:3mm;break-after:page;page-break-after:always;break-inside:avoid}.qr-print-sheet:last-child{break-after:auto;page-break-after:auto}.qr-print-sheet svg{display:block;width:"+cfg.w+"mm;height:"+cfg.h+"mm;max-width:none;break-inside:avoid;print-color-adjust:exact;-webkit-print-color-adjust:exact}";
 }
 root.append(styleNode);document.body.append(root);document.body.classList.add("qr-printing");
 const clean=()=>{root.remove();document.body.classList.remove("qr-printing");};
 window.addEventListener("afterprint",clean,{once:true});
 try{window.print();}catch(e){clean();throw e;}
}
export {downloadLabel};
