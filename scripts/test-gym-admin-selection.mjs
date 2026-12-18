import assert from "node:assert/strict";
import {resolveAdminGymSelection} from "../www/mysportdairy.ru/gym-admin-selection.js";

const club=[{id:"boomerang",name:"Бумеранг"}];
assert.equal(resolveAdminGymSelection({admin:true,platformAdmin:false,gymId:"",gyms:club}),"boomerang");
assert.equal(resolveAdminGymSelection({admin:true,platformAdmin:false,gymId:"chosen",gyms:club}),"chosen");
assert.equal(resolveAdminGymSelection({admin:true,platformAdmin:false,gymId:"",gyms:[...club,{id:"second"}]}),"");
assert.equal(resolveAdminGymSelection({admin:true,platformAdmin:true,gymId:"",gyms:club}),"");
assert.equal(resolveAdminGymSelection({admin:false,platformAdmin:false,gymId:"",gyms:club}),"");
assert.equal(resolveAdminGymSelection({admin:true,platformAdmin:false,gymId:"",gyms:[]}),"");
console.log("CLUB_ADMIN_DEFAULT_GYM_SELECTION_OK");
