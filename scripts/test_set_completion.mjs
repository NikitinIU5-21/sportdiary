import assert from 'node:assert/strict';
import {setCompletionRow,firstPendingSet} from '../www/mysportdairy.ru/set-completion.js';
const markup=setCompletionRow('0-2',true,4,'Жим <x>',3);
assert(markup.includes('colspan="4"'));assert(markup.includes('name="done-0-2"'));assert(markup.includes('checked'));assert(markup.includes('Жим &lt;x&gt;'));assert(!markup.includes('Жим <x>'));
assert.equal(firstPendingSet({sets:[{completed:true},{},{completed:false}]}),1);
assert.equal(firstPendingSet({sets:[{completed:true}]}),-1);
assert.equal(firstPendingSet(undefined),-1);
console.log('SET_COMPLETION_MARKUP_AND_NEXT_PENDING_OK');
