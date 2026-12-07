<?php
declare(strict_types=1);
// Only appearance and outfits; never writes measurements, history, photographs or old avatar.
const WARDROBE_SLOTS=['top','bottom','underTop','underBottom','underOutfit','outfit','shoes','socks','arms','hair','brows','lashes','beard','glasses'];
const WARDROBE_ORIGINAL=['top','bottom','shoes','hair','brows','lashes'];
function wardrobeContract(): array {
    $data=file_get_contents(__DIR__.'/wardrobe-contract.json');
    if($data===false)throw new RuntimeException('Wardrobe catalogue unavailable');
    return json_decode($data,true,flags:JSON_THROW_ON_ERROR);
}
function wardrobeHex(mixed $v): bool {return is_string($v)&&preg_match('/^#[a-f0-9]{6}$/iD',$v)===1;}
function wardrobeAppearance(mixed $raw,array $catalog): ?array {
    if(!$raw instanceof stdClass)return null;
    $gender=$raw->gender??null;$quality=$raw->quality??null;$shape=$raw->shape??null;
    if(!in_array($gender,['male','female'],true)||!in_array($quality,['lite','mobile','full'],true)||!in_array($shape,['base','slim','athletic','massive'],true))return null;
    if(!wardrobeHex($raw->skin??null)||!wardrobeHex($raw->eyes??null)||!bodyNumber($raw->rootScale??null,.8,1.2)||!is_bool($raw->underVisible??null)||!is_bool($raw->composition??null))return null;
    foreach(['items','tints','gaps','morphs'] as $map)if(!($raw->$map??null) instanceof stdClass)return null;
    $items=get_object_vars($raw->items);if(count($items)!==count(WARDROBE_SLOTS)||array_diff(array_keys($items),WARDROBE_SLOTS))return null;
    foreach($items as $slot=>$id){
        if($id===null)continue;
        if(!is_string($id))return null;
        if($id==='@original'){if(!in_array($slot,WARDROBE_ORIGINAL,true))return null;continue;}
        $it=$catalog['items'][$id]??null;
        if(!$it||$it['slot']!==$slot||!in_array($gender,$it['fit'],true)||!in_array($it['gender'],['both',$gender],true))return null;
    }
    if($items['underOutfit']!==null&&($items['underTop']!==null||$items['underBottom']!==null))return null;
    $tints=get_object_vars($raw->tints);foreach($tints as $slot=>$value)if(!in_array($slot,WARDROBE_SLOTS,true)||!wardrobeHex($value))return null;
    $gaps=get_object_vars($raw->gaps);foreach($gaps as $slot=>$value)if(!in_array($slot,WARDROBE_SLOTS,true)||!bodyNumber($value,-3,25))return null;
    $morphs=get_object_vars($raw->morphs);foreach($morphs as $name=>$value)if(!in_array($name,$catalog['morphs'],true)||!bodyNumber($value,-.85,1))return null;
    $skinMap=$raw->skinMap??null;$hairMap=$raw->hairMap??null;
    foreach(['skin'=>$skinMap,'hair'=>$hairMap] as $slot=>$id){
        if(!is_string($id))return null;
        if($id==='')continue;
        $mat=$catalog['materials'][$id]??null;if(!$mat||$mat['slot']!==$slot)return null;
        if($slot==='skin'&&!in_array($mat['gender']??null,['both',$gender],true))return null;
        $hair=$items['hair']==='@original'?($gender==='male'?'hair-short01':'hair-ponytail01'):$items['hair'];
        if($slot==='hair'&&!in_array($hair,$mat['compatible']??[],true))return null;
    }
    return ['gender'=>$gender,'quality'=>$quality,'shape'=>$shape,'skin'=>strtolower($raw->skin),'eyes'=>strtolower($raw->eyes),
        'rootScale'=>$raw->rootScale,'underVisible'=>$raw->underVisible,'composition'=>$raw->composition,'skinMap'=>$skinMap,'hairMap'=>$hairMap,
        'items'=>(object)$items,'tints'=>(object)$tints,'gaps'=>(object)$gaps,'morphs'=>(object)$morphs];
}
function wardrobePayload(stdClass $body,array $catalog): ?array {
    $revision=$body->revision??null;
    if(!is_int($revision)||$revision<0||$revision>=2147483647)return null;
    $active=wardrobeAppearance($body->active??null,$catalog);
    $sets=$body->sets??null;if(!$active||!is_array($sets)||count($sets)>10)return null;
    $out=[];$names=[];
    foreach($sets as $set){
        if(!$set instanceof stdClass)return null;
        $name=$set->name??null;
        if(!is_string($name)||trim($name)!==$name||mb_strlen($name)<1||mb_strlen($name)>50||preg_match('/[\x00-\x1f\x7f]/',$name)||in_array($name,['__proto__','constructor','prototype'],true)||in_array($name,$names,true))return null;
        $outfit=wardrobeAppearance($set->outfit??null,$catalog);if(!$outfit)return null;
        $names[]=$name;$out[]=['name'=>$name,'outfit'=>$outfit];
    }
    return ['revision'=>$revision+1,'active'=>$active,'sets'=>$out];
}
function bodySaveWardrobe(PDO $db,array $u,stdClass $body): void {
    $wardrobe=wardrobePayload($body,wardrobeContract());
    if($wardrobe===null){fail('Проверь настройки внешности и комплектов.');return;}
    try{
        transaction($db,function()use($db,$u,$body,$wardrobe){
            query($db,'INSERT INTO body_profiles(owner,data) VALUES (?,JSON_OBJECT()) ON DUPLICATE KEY UPDATE data=data',$u['login']);
            $raw=query($db,'SELECT data FROM body_profiles WHERE owner=? FOR UPDATE',$u['login'])->fetchColumn();
            $existing=json_decode($raw,true,flags:JSON_THROW_ON_ERROR);
            $current=$existing['wardrobe']['revision']??0;
            if($current!==$body->revision)throw new DomainException('wardrobe_revision');
            query($db,'UPDATE body_profiles SET data=JSON_SET(data,?,CAST(? AS JSON)) WHERE owner=?','$.wardrobe',encodeJson($wardrobe),$u['login']);
        });
    }catch(DomainException $ex){if($ex->getMessage()!=='wardrobe_revision')throw $ex;fail('Аватар уже изменён. Обнови раздел.',409);return;}
    respond(['ok'=>true,'wardrobe'=>$wardrobe]);
}
