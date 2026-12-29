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
   case 'bench_angle_deg':
    // Verified inclusive adjustment range, requested exact angle.
    if(!equipmentFiniteAngle($expected)||!is_array($actual)||!equipmentFiniteAngle($actual['min']??null)||!equipmentFiniteAngle($actual['max']??null)||$actual['min']>$actual['max']||$expected<$actual['min']||$expected>$actual['max'])return false;
    break;
   case 'simultaneous_cable_outlets':
    if(!is_int($actual)||!is_int($expected)||$expected<1||$actual<$expected)return false;
    break;
   case 'cable_outlet_position':
    if(!is_string($expected)||!in_array($expected,['upper','lower','adjustable'],true)||!is_array($actual)||!array_is_list($actual)||!in_array($expected,$actual,true))return false;
    foreach($actual as $position)if(!in_array($position,['upper','lower','adjustable'],true))return false;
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

/** Known bench angles in degrees, including decline and flat. */
function equipmentFiniteAngle(mixed $value):bool {
 return (is_int($value)||is_float($value))&&is_finite((float)$value)&&$value>=-90&&$value<=90;
}
