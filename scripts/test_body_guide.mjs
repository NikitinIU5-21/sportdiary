import assert from 'node:assert/strict';
import fs from 'node:fs';
const root='www/mysportdairy.ru/';
const anatomy=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync(root+'anatomy.js')).toString('base64'));
const source=fs.readFileSync(root+'body-guide.js','utf8').replace(/^import .*;$/m,'const {silhouette,hints}=globalThis.__bodyAnatomy;');
globalThis.__bodyAnatomy=anatomy;
const {illustration,previousValue}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
assert.equal(Object.keys(anatomy.hints).length,18);
for(const sex of ['male','female',''])for(const key of Object.keys(anatomy.hints)){
 const svg=illustration(key,sex);
 assert.match(svg,/<svg .*viewBox=/);assert.match(svg,/<\/svg>$/);
 assert(!svg.includes('data-anatomy='));
 if(!['weight','fat','muscle'].includes(key))assert.match(svg,/#fbbf24/);
}
const rows=[{day:'2026-12-11',values:{waist:81}},{day:'2026-12-12',values:{weight:80}},{day:'2026-12-10',values:{waist:82}}];
assert.equal(previousValue(rows,'waist','2026-12-12').values.waist,81);
assert.equal(previousValue(rows,'waist','2026-12-11').values.waist,82);
assert.equal(previousValue(rows,'weight','2026-12-12'),undefined);
console.log('PASS: 54 illustrations and prior dated measurement selection');
