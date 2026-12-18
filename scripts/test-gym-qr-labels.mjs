import assert from 'node:assert/strict';
import {qrMatrix,labelLayout,labelSvg,labelPages,sizes,customLabelSize} from '../www/mysportdairy.ru/gym-qr-labels.js';
const item={token:'a'.repeat(32),gymName:'Бумеранг',name:'Жим ногами <script>'};
const matrix=qrMatrix(item.token);
assert(matrix.length>=21&&matrix.every(row=>row.length===matrix.length));
assert.deepEqual(qrMatrix(item.token),matrix);
assert.notDeepEqual(qrMatrix('b'.repeat(32)),matrix);
const svg=labelSvg(item);
assert(svg.includes('width="50mm"')&&svg.includes('height="70mm"')&&!svg.includes('<script>')&&svg.includes('&lt;script&gt;'));
assert(svg.includes('MySportDiary')&&svg.includes('Бумеранг')&&svg.includes('Жим ногами'));
assert(!svg.includes('MSD-')&&!svg.includes('mysportdiary.ru')&&!svg.includes('Сканируй'));
for(const size of Object.keys(sizes)){
 const l=labelLayout(item,size);
 assert(l.step>0&&l.x>=4*l.step&&l.y>=4*l.step);
 assert(l.x+l.matrix.length*l.step+4*l.step<=l.cfg.w);
 assert(l.y+l.matrix.length*l.step+4*l.step<=l.cfg.h);
 assert(labelPages(Array(17).fill(item),size).flat().length===17);
}
assert.equal(labelPages(Array(10).fill(item),'50x70').length,2);
assert.equal(labelPages(Array(17).fill(item),'40x60').length,2);
const custom=customLabelSize(45,65),customSvg=labelSvg(item,custom);
assert.equal(custom.w,45);assert.equal(custom.h,65);
assert(customSvg.includes('width="45mm"')&&customSvg.includes('height="65mm"'));
assert.throws(()=>customLabelSize(25,35));
assert.throws(()=>customLabelSize(151,70));
assert.throws(()=>qrMatrix('https://evil.test'));
console.log('GYM_QR_LABEL_BRANDING_PRIVACY_PRESETS_CUSTOM_SIZE_AND_MATRIX_OK');
