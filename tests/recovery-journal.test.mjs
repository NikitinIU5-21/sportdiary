import test from 'node:test';
import assert from 'node:assert/strict';
import {validateRecoveryJournal} from '../www/mysportdairy.ru/recovery-journal.mjs';
test('missing observations remain null',()=>assert.deepEqual(validateRecoveryJournal({}),{sleepMinutes:null,sleepQuality:null,fatigue:null,soreness:null,stress:null,energy:null}));
test('valid observations are copied without unknown fields',()=>{const input={sleepMinutes:450,sleepQuality:4,fatigue:2,soreness:3,stress:1,energy:5,userId:'other'};const {userId,...expected}=input;assert.deepEqual(validateRecoveryJournal(input),expected);});
test('reject invalid observations',()=>{for(const input of [{sleepMinutes:-1},{sleepMinutes:1441},{sleepQuality:0},{fatigue:6},{stress:'3'},{energy:2.5},{soreness:NaN}])assert.throws(()=>validateRecoveryJournal(input),RangeError);for(const input of [null,[],42])assert.throws(()=>validateRecoveryJournal(input),TypeError);});
