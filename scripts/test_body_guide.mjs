import assert from 'node:assert/strict';
import fs from 'node:fs';
const root='www/mysportdairy.ru/';
const anatomy=await import("../www/mysportdairy.ru/anatomy.js");
const {illustration,previousValue}=await import("../www/mysportdairy.ru/body-guide.js");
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
