import assert from 'node:assert/strict';
import jsQR from 'jsqr';
import {qrMatrix,labelLayout,sizes,customLabelSize} from '../www/mysportdairy.ru/gym-qr-labels.js';
import {qrUrl} from '../www/mysportdairy.ru/gym-qr.js';
const item={token:'0123456789abcdef'.repeat(2),name:'Жим ногами',gymName:'Бумеранг'};
const configs=[...Object.values(sizes),customLabelSize(30,45),customLabelSize(57,83),customLabelSize(150,200)];
for(const token of [item.token,'f'.repeat(32),'0'.repeat(32)]){
 const matrix=qrMatrix(token);
 for(const cfg of configs){
  const layout=labelLayout({...item,token},cfg);
  assert.equal(layout.matrix.length,matrix.length);
  assert.deepEqual(layout.matrix,matrix);
  assert(layout.x>=4*layout.step&&layout.y>=4*layout.step);
  assert(layout.x+matrix.length*layout.step+4*layout.step<=cfg.w);
  assert(layout.y+matrix.length*layout.step+4*layout.step<=cfg.h);
  const modules=matrix.length+8,scale=Math.max(3,Math.floor(cfg.qr*12/modules)),w=modules*scale;
  const bytes=new Uint8ClampedArray(w*w*4).fill(255);
  matrix.forEach((row,y)=>row.forEach((dark,x)=>{if(dark)for(let dy=0;dy<scale;dy++)for(let dx=0;dx<scale;dx++){const i=(((y+4)*scale+dy)*w+(x+4)*scale+dx)*4;bytes[i]=bytes[i+1]=bytes[i+2]=0;}}));
  assert.equal(jsQR(bytes,w,w)?.data,qrUrl(token),`QR decode failed for ${cfg.w}x${cfg.h}`);
 }
}
console.log('GYM_QR_DECODE_OK_FOR_ALL_LABEL_PRESETS_AND_CUSTOM_BOUNDS');
