import assert from 'node:assert/strict';
import {qrMatrix,labelLayout,labelSvg,labelPages,sizes,customLabelSize} from '../www/mysportdairy.ru/gym-qr-labels.js';
const item={token:'a'.repeat(32),code:'MSD-000001',gymName:'Бумеранг',name:'Жим ногами <script>'};
const matrix=qrMatrix(item.token);
assert(matrix.length>=21&&matrix.every(row=>row.length===matrix.length));
assert.deepEqual(qrMatrix(item.token),matrix);
assert.notDeepEqual(qrMatrix('b'.repeat(32)),matrix);
const svg=labelSvg(item);
assert(svg.includes('width="50mm"')&&svg.includes('height="70mm"'));
assert(!svg.includes('MSD-000001'),'Internal inventory ID must not be printed');
assert(svg.includes('Бумеранг'));
assert(!svg.includes('<script>')&&svg.includes('&lt;script&gt;'));
for(const [size,w,h] of [['50x70',50,70],['40x60',40,60],['60x80',60,80],['70x100',70,100]]){
 const cfg=sizes[size],l=labelLayout(item,size);
 assert.equal(cfg.w,w);assert.equal(cfg.h,h);
 assert(l.step>0&&l.x>=4*l.step&&l.y>=4*l.step);
 assert(l.x+l.matrix.length*l.step+4*l.step<=l.cfg.w);
 assert(l.y+l.matrix.length*l.step+4*l.step<=l.cfg.h);
 assert(labelPages(Array(17).fill(item),size).flat().length===17);
}
assert.equal(labelPages(Array(10).fill(item),'50x70').length,2);
assert.equal(labelPages(Array(17).fill(item),'40x60').length,2);
for(const [w,h] of [[30,45],[150,200],[50,70]]){const cfg=customLabelSize(w,h);assert.equal(cfg.w,w);assert.equal(cfg.h,h);assert(cfg.columns>=1&&cfg.rows>=1);}
assert.throws(()=>customLabelSize(29,70));
assert.throws(()=>customLabelSize(151,70));
assert.throws(()=>customLabelSize(50,44));
assert.throws(()=>customLabelSize(50,201));
assert.throws(()=>customLabelSize(50.5,70));
assert.throws(()=>labelLayout({...item,token:'invalid'},'50x70'));
assert.throws(()=>qrMatrix('https://evil.test'));
console.log('GYM_QR_LABEL_PRESETS_CUSTOM_SIZES_AND_PRINT_LAYOUT_OK');
