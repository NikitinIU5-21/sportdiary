<?php
declare(strict_types=1);
function validateMuscleDetail(mixed $value, string $group): string {
 $known=json_decode(file_get_contents(__DIR__.'/muscle-classification.json'),true,flags:JSON_THROW_ON_ERROR);
 if(!is_array($value)||count($value)>count($known))throw new InvalidArgumentException('Некорректная классификация мышц.');
 $seen=[]; $out=[];
 foreach($value as $item){
  if(!($item instanceof stdClass)||!is_string($item->key??null)||!isset($known[$item->key])||!in_array($item->role??null,['primary','secondary','stabilizer'],true)||isset($seen[$item->key]))throw new InvalidArgumentException('Выберите мышцы из списка без повторений.');
  $seen[$item->key]=true;$out[]=['key'=>$item->key,'role'=>$item->role];
 }
 return json_encode($out,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
}
