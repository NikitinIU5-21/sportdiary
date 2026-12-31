<?php
declare(strict_types=1);

/** Typed matching only. Unknown or absent evidence never satisfies a condition. */
function equipmentCharacteristicMatches(array $characteristics,array $condition): bool {
 foreach($condition as $key=>$expected){
  if(!array_key_exists($key,$characteristics))return false;
  $actual=$characteristics[$key];
  switch($key){
   case 'weight_kg':
    if(!equipmentPositiveNumber($actual)||!equipmentPositiveNumber($expected)||(float)$actual!==(float)$expected)return false;
    break;
   case 'handle_type':
   case 'bar_shape':
    if(!is_string($actual)||!is_string($expected)||$expected===''||$actual!==$expected)return false;
    break;
   case 'has_safety_stops':
   case 'has_back_support':
   case 'has_forearm_support':
    if(!is_bool($expected)||$actual!==$expected)return false;
    break;
   default:return false;
  }
 }
 return true;
}
function equipmentPositiveNumber(mixed $value): bool {
 return (is_int($value)||is_float($value))&&is_finite((float)$value)&&$value>0;
}

/** All selected items must have a known identical positive weight. */
function equipmentEqualWeight(array $items): bool {
 if(count($items)<2)return false;
 $weight=null;
 foreach($items as $item){
  $value=$item['weight_kg']??null;
  if(!equipmentPositiveNumber($value))return false;
  if($weight!==null&&$weight!==(float)$value)return false;
  $weight=(float)$value;
 }
 return true;
}

/** Validate typed factual edits; null means unknown, not false. Preserve unedited keys. */
function equipmentMergeCharacteristicEdits(array $existing,stdClass $edits,array $allowedTypes): ?array {
 foreach(get_object_vars($edits) as $key=>$value){
  switch($key){
   case 'weight_kg':
    if($value!==null&&!equipmentPositiveNumber($value))return null;
    break;
   case 'bar_shape':
   case 'handle_type':
    if($value!==null&&(!is_string($value)||!in_array($value,$allowedTypes[$key]??[],true)))return null;
    break;
   case 'has_safety_stops':
   case 'has_back_support':
   case 'has_forearm_support':
    if($value!==null&&!is_bool($value))return null;
    break;
   default:return null;
  }
  if($value===null)unset($existing[$key]);else $existing[$key]=$value;
 }
 return $existing;
}

/** Minimal profile-specific fields; approved typed conditions can expose another existing key.
 * Values are explicit factual vocabulary, not inferred capability or automatic approval.
 */
function equipmentEditableFields(string $class,array $conditions=[]): array {
 $fields=[];
 if(in_array($class,['dumbbell','kettlebell','standard_loadable_plate'],true))$fields['weight_kg']=[];
 if(in_array($class,['standard_straight_bar','standard_loadable_ez_bar','standard_loadable_bar','standard_trap_bar','fixed_barbell'],true)){
  $fields['weight_kg']=[];$fields['bar_shape']=['straight','ez','trap','v','w'];
 }
 if(str_starts_with($class,'cable_handle')||$class==='cable_ankle_cuff')$fields['handle_type']=['single','straight','rope','wide','v','neutral','ankle_cuff'];
 if(in_array($class,['adjustable_bench','flat_barbell_bench_station','incline_leg_press','hack_squat','multi_press','seated_chest_press','plate_loaded_horizontal_chest_press','plate_loaded_incline_chest_press','plate_loaded_decline_chest_press'],true))$fields['has_back_support']=[];
 if(in_array($class,['smith_machine','incline_leg_press','hack_squat','flat_barbell_bench_station'],true))$fields['has_safety_stops']=[];
 if(in_array($class,['preacher_curl_bench','lever_preacher_curl','power_tower'],true))$fields['has_forearm_support']=[];
 foreach($conditions as $condition)foreach($condition as $key=>$value){
  if(in_array($key,['weight_kg','has_back_support','has_safety_stops','has_forearm_support'],true))$fields[$key]=[];
  elseif(in_array($key,['bar_shape','handle_type'],true)&&is_string($value)&&$value!==''){
   $fields[$key]=array_values(array_unique(array_merge($fields[$key]??[],[$value])));
  }
 }
 return $fields;
}
