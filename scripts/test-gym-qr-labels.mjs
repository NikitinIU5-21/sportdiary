import assert from 'node:assert/strict';
import {qrMatrix,labelLayout,labelSvg,labelPages,normalizeSize} from '../www/mysportdairy.ru/gym-qr-labels.js';
const item={token:'a'.repeat(32),code:'MSD-000001',name:'Жим ногами <script>',gymName:'Бумеранг'};
const matrix=qrMatrix(item.token);
assert(matrix.length>=21&&matrix.every(row=>row.length===matrix.length));
assert.deepEqual(qrMatrix(item.token),matrix);
assert.notDeepEqual(qrMatrix('b'.repeat(32)),matrix);
const svg=labelSvg(item,'50x70','brand','Бумеранг');
assert(svg.includes('width="50mm"')&&svg.includes('height="70mm"'));
assert(!svg.includes('<script>')&&svg.includes('&lt;script&gt;'));
assert(svg.includes('MySportDiary')&&svg.includes('Бумеранг'));
assert(!svg.includes('MSD-000001'),'Internal inventory code must not be printed on the sticker');
for(const size of ['50x70','40x60','60x80','70x100',{w:55,h:75}]){
 const l=labelLayout(item,size,'brand','Бумеранг');
 assert(l.step>0&&l.x>=4*l.step&&l.y>=4*l.step);
 assert(l.x+l.matrix.length*l.step+4*l.step<=l.cfg.w);
 assert(l.y+l.matrix.length*l.step+4*l.step<=l.cfg.h);
 const pages=labelPages(Array(17).fill(item),size);
 assert.equal(pages.pages.flat().length,17);
 assert(pages.perPage>=1&&pages.columns>=1&&pages.rows>=1);
}
assert.equal(normalizeSize('50x70').w,50);
assert.deepEqual(normalizeSize({w:55,h:75}),{w:55,h:75});
assert.throws(()=>normalizeSize({w:10,h:20}));
assert.throws(()=>qrMatrix('https://evil.test'));
console.log('GYM_QR_LABEL_BRAND_CLUB_NAME_NO_INTERNAL_CODE_CUSTOM_SIZES_AND_MATRIX_OK');
