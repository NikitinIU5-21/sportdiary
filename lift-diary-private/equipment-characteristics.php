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
   case 'bench_angle_deg':
    if(!is_array($actual)||!is_int($expected)&&!is_float($expected)||!is_finite((float)$expected)||$expected < -90||$expected > 90)return false;
    $found=false;
    foreach($actual as $angle){if((is_int($angle)||is_float($angle))&&(float)$angle===(float)$expected)$found=true;}
    if(!$found)return false;
    break;
   case 'sleeve_diameter_mm':
   case 'hole_diameter_mm':
   case 'cable_outputs':
    if(!equipmentPositiveNumber($actual)||!equipmentPositiveNumber($expected)||(float)$actual!==(float)$expected)return false;
    break;
   case 'connector_type':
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
