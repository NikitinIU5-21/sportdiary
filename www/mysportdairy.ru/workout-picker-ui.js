/* Shared pure exercise picker UI and filtering. Actions are supplied by each host. */
import {matchesExercise,equipment} from './catalog-enhance.js?v=20261209-media1';
import {matchesAnatomyFilter,areaLabels} from './muscle-classification.js?v=20261220-anatomy2';
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
export function filterPicker(items,filters={},recent=new Map()){
 return items.filter(item=>
  (!filters.group||item.group===filters.group)&&matchesAnatomyFilter(item,filters)&&
  (!filters.scope||(filters.scope==="personal"?item.personal:!item.personal))&&
  (!filters.equipment||equipment(item)===filters.equipment)&&matchesExercise(item,filters.search)
 ).sort((a,b)=>(filters.sort==="recent"?(recent.get(a.id)??Infinity)-(recent.get(b.id)??Infinity):0)||a.name.localeCompare(b.name,"ru"));
}
// Only callers' own trusted markup may be passed as details/action.
export function pickerRow(item,{details="",action=""}={}){
 return '<div><div><strong>'+esc(item.name)+'</strong><small>'+esc(areaLabels(item)||item.group)+' · '+(item.personal?"Личное":"Общий каталог")+'</small>'+details+'</div>'+action+'</div>';
}
export function pickerSearch(name,value=""){
 return '<label>Поиск по названию<input name="'+esc(name)+'" type="search" value="'+esc(value)+'" placeholder="Например, жим"></label>';
}
export function tutorialPickerAction(item){
 return '<button type="button" class="button quiet" data-tutorial-choice="'+esc(item.id)+'" aria-label="Добавить: '+esc(item.name)+'">Добавить</button>';
}
