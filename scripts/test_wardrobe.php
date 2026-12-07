<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/body.php';
require __DIR__.'/../lift-diary-private/wardrobe.php';
function checkWardrobe(bool $ok,string $label): void {if(!$ok)throw new RuntimeException($label);}
$contract=wardrobeContract();
checkWardrobe(count($contract['items'])===117,'Catalogue count');
checkWardrobe(count($contract['morphs'])===75,'Morph count');
$items=array_fill_keys(WARDROBE_SLOTS,null);
foreach(WARDROBE_ORIGINAL as $s)$items[$s]='@original';
$state=['gender'=>'male','quality'=>'lite','shape'=>'base','skin'=>'#ffffff','eyes'=>'#ffffff','rootScale'=>1,'underVisible'=>true,'composition'=>false,'skinMap'=>'','hairMap'=>'','items'=>(object)$items,'tints'=>(object)[],'gaps'=>(object)[],'morphs'=>(object)[]];
$obj=fn($value)=>json_decode(json_encode($value,JSON_THROW_ON_ERROR),flags:JSON_THROW_ON_ERROR);
$payload=['revision'=>0,'active'=>$state,'sets'=>[['name'=>'Спорт','outfit'=>$state]]];
$r=wardrobePayload($obj($payload),$contract);
checkWardrobe($r!==null&&$r['revision']===1&&count($r['sets'])===1,'Valid state rejected');
$withMeasures=$payload;$withMeasures['active']['measurements']=['weight'=>99];
checkWardrobe(!array_key_exists('measurements',wardrobePayload($obj($withMeasures),$contract)['active']),'Measurements leaked into saved wardrobe');
$bad=$payload;$bad['active']['items']=(object)array_replace($items,['top'=>'unknown-id']);
checkWardrobe(wardrobePayload($obj($bad),$contract)===null,'Unknown asset accepted');
$bad=$payload;$bad['active']['morphs']=(object)['unknown'=>1];
checkWardrobe(wardrobePayload($obj($bad),$contract)===null,'Unknown morph accepted');
$bad=$payload;$bad['sets'][0]['name']='__proto__';
checkWardrobe(wardrobePayload($obj($bad),$contract)===null,'Unsafe set name accepted');
$bad=$payload;$bad['revision']=-1;
checkWardrobe(wardrobePayload($obj($bad),$contract)===null,'Invalid revision accepted');
echo "WARDROBE_VALIDATION_OK\n";
