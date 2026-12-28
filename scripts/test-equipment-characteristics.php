<?php
declare(strict_types=1);
require_once __DIR__.'/../lift-diary-private/equipment-requirements-matcher.php';
function check(bool $ok,string $label):void {if(!$ok)throw new RuntimeException($label);}
check(equipmentCharacteristicMatches(['weight_kg'=>10],['weight_kg'=>10.0]),'numeric weight');
check(!equipmentCharacteristicMatches(['weight_kg'=>'10'],['weight_kg'=>10]),'reject text weight');
check(!equipmentCharacteristicMatches([],['has_safety_stops'=>true]),'missing evidence');
check(!equipmentCharacteristicMatches(['has_safety_stops'=>1],['has_safety_stops'=>true]),'strict boolean');
check(!equipmentCharacteristicMatches(['unknown'=>true],['unknown'=>true]),'unknown condition');
$items=['a'=>['characteristics'=>['weight_kg'=>8]],'b'=>['characteristics'=>['weight_kg'=>10]],'c'=>['characteristics'=>['weight_kg'=>10]]];
$groups=[['alternatives'=>[['candidates'=>['a','b','c'],'quantity'=>2,'equal_weight'=>true]]]];
check(equipmentRequirementsAllocateInstances($groups,$items)===['b','c'],'backtrack to equal pair');
unset($items['c']);
$groups[0]['alternatives'][0]['candidates']=['a','b'];
check(equipmentRequirementsAllocateInstances($groups,$items)===null,'unequal pair rejected');
echo "Equipment characteristics OK\n";
