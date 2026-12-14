<?php
declare(strict_types=1);
const BODY_FIELDS = ['weight','neck','shoulderWidth','shoulders','chest','waist','abdomen','hips','bicepsL','bicepsR','forearmL','forearmR','thighL','thighR','calfL','calfR','fat','muscle'];
function bodyNumber(mixed $v,float $min,float $max): bool {
    return (is_int($v)||is_float($v)) && is_finite((float)$v) && $v >= $min && $v <= $max;
}
function bodyProfile(mixed $b): ?array {
    if (!$b instanceof stdClass) return null;
    $sex=$b->sex??''; $age=$b->age??null; $height=$b->height??null; $activity=$b->activity??null;
    $goal=$b->goal??'maintain'; $reminder=$b->reminder??0; $fields=$b->fields??BODY_FIELDS;
    if (!in_array($sex,['','male','female'],true) || ($age!==null&&(!is_int($age)||$age<18||$age>120)) ||
        ($height!==null&&!bodyNumber($height,80,250)) || !in_array($activity,[null,1.2,1.375,1.55,1.725,1.9],true) ||
        !in_array($goal,['maintain','gain','lose'],true)||!is_int($reminder)||$reminder<0||$reminder>365||
        !is_array($fields)||array_diff($fields,BODY_FIELDS)||count($fields)!==count(array_unique($fields))) return null;
    return compact('sex','age','height','activity','goal','reminder','fields');
}
function bodyValues(mixed $b): ?array {
    if (!$b instanceof stdClass) return null;
    $out=[];
    foreach (get_object_vars($b) as $k=>$v) {
        if (!in_array($k,BODY_FIELDS,true)) return null;
        if ($v===null) continue;
        [$min,$max]=match($k){'weight'=>[15,450],'fat'=>[1,90],'muscle'=>[1,250],default=>[5,300]};
        if (!bodyNumber($v,$min,$max)) return null;
        $out[$k]=$v;
    }
    return $out?:null;
}
function bodyState(PDO $db,array $u,bool $coach=false): void {
    $raw=query($db,'SELECT data FROM body_profiles WHERE owner=?',$u['login'])->fetchColumn();
    $rows=query($db,'SELECT day,data,revision FROM body_measurements WHERE owner=? ORDER BY day DESC',$u['login'])->fetchAll();
    $policy=photoPolicy($db,$u['login'],$coach);
    $profile=$raw?json_decode($raw,true):null;
    // The chosen nickname belongs to account settings, not body data.
    if(is_array($profile))unset($profile['firstName']);
    if($coach && is_array($profile))unset($profile['wardrobe']);
    respond(['photoPolicy'=>$policy,'photos'=>photoMetadata($db,$u['login'],$policy),'profile'=>$profile,'measurements'=>array_map(fn($r)=>['day'=>$r['day'],'values'=>array_diff_key(json_decode($r['data'],true),['_comment'=>true]),'comment'=>json_decode($r['data'],true)['_comment']??'','revision'=>(int)$r['revision']],$rows)]);
}
function bodySaveProfile(PDO $db,array $u,stdClass $b): void {
    $p=bodyProfile($b);
    if ($p===null){fail('Проверь параметры профиля.');return;}
    // Cleared optional attributes are deleted, not retained as empty profile keys.
    // Preserve independent account settings, avatar/wardrobe and all measurements.
    $remove=[];
    foreach(['sex','age','height','activity'] as $key){
        if($p[$key]===null||$p[$key]===''){unset($p[$key]);$remove[]='$.'.$key;}
    }
    $json=encodeJson($p);
    $parts=[];$args=[];
    foreach($p as $key=>$value){$parts[]='?,CAST(? AS JSON)';$args[]='$.'.$key;$args[]=encodeJson($value);}
    $expr='JSON_SET(data,'.implode(',',$parts).')';
    if($remove)$expr='JSON_REMOVE('.$expr.','.implode(',',array_fill(0,count($remove),'?')).')';
    query($db,'INSERT INTO body_profiles(owner,data) VALUES (?,?) ON DUPLICATE KEY UPDATE data='.$expr,$u['login'],$json,...$args,...$remove);
    respond(['ok'=>true]);
}
function bodyAvatar(mixed $value): ?array {
    if (!$value instanceof stdClass) return null;
    $choices = [
        'model'=>['female','male'], 'hair'=>['none','buzz','crop','swept','bob','bun'],
        'outfit'=>['shirt','tank','long'], 'accessory'=>['none','glasses','watch','band'],
        'fit'=>['auto','manual'],
    ];
    $result = [];
    foreach ($choices as $key=>$allowed) {
        $item = $value->$key ?? null;
        if (!in_array($item,$allowed,true)) return null;
        $result[$key] = $item;
    }
    foreach (['skin','hairColor','clothingColor'] as $key) {
        $item = $value->$key ?? null;
        if (!is_string($item) || !preg_match('/^#[0-9a-f]{6}$/iD',$item)) return null;
        $result[$key] = strtolower($item);
    }
    foreach (['mass','muscle','shoulders','chest','waist','hips'] as $key) {
        $item = $value->$key ?? null;
        if (!bodyNumber($item,-1,1)) return null;
        $result[$key] = $item;
    }
    return $result;
}
function bodySaveAvatar(PDO $db,array $u,stdClass $body): void {
    $avatar = bodyAvatar($body->avatar ?? null);
    if ($avatar === null) {
        fail('Проверь настройки 3D-аватара.');
        return;
    }
    query($db,'INSERT INTO body_profiles(owner,data) VALUES (?,?) ON DUPLICATE KEY UPDATE data=JSON_SET(data,?,CAST(? AS JSON))',
        $u['login'],encodeJson(['avatar'=>$avatar]),'$.avatar',encodeJson($avatar));
    respond(['ok'=>true,'avatar'=>$avatar]);
}
function bodySaveMeasurement(PDO $db,array $u,stdClass $b): void {
    $day=$b->day??null; $rev=$b->revision??null; $remove=$b->remove??false;
    if (!is_string($day)||!preg_match('/^\d{4}-\d{2}-\d{2}$/D',$day)||!checkdate((int)substr($day,5,2),(int)substr($day,8,2),(int)substr($day,0,4))||
        $day<'1900-01-01'||$day>(new DateTimeImmutable('today',new DateTimeZone('Europe/Moscow')))->format('Y-m-d')||!is_int($rev)||$rev<0||!is_bool($remove)){
        fail('Некорректная дата или версия.');return;
    }
    $v=$remove?null:bodyValues($b->values??null);
    if (!$remove&&$v===null&&(!($b->values??null) instanceof stdClass||count(get_object_vars($b->values))!==0||($rev===0&&!isset($b->photos)))){fail('Заполни хотя бы один корректный замер.');return;}
    $comment=$b->comment??'';if(!is_string($comment)||mb_strlen($comment)>2000){fail('Комментарий слишком длинный.');return;}
    try { transaction($db,function()use($db,$u,$b,$day,$rev,$remove,$v,$comment){
    $policy=photoPolicy($db,$u['login'],false,true);
    $before=isset($b->photos)?photoUsage($db)['usedBytes']:null;
    if($v===null&&!$remove)$v=(object)[];
    if($remove&&$policy['mode']!=='full'&&query($db,'SELECT 1 FROM body_photos WHERE owner=? AND day=? LIMIT 1',$u['login'],$day)->fetchColumn())throw new DomainException('Удаление фото доступно только с полными правами.');
    if ($remove) $n=query($db,'DELETE FROM body_measurements WHERE owner=? AND day=? AND revision=?',$u['login'],$day,$rev)->rowCount();
    elseif ($rev===0) {
        try{$n=query($db,'INSERT INTO body_measurements(owner,day,data) VALUES (?,?,?)',$u['login'],$day,encodeJson($comment!==""?array_merge((array)$v,["_comment"=>$comment]):$v))->rowCount();}
        catch(PDOException $e){if(($e->errorInfo[1]??0)!==1062)throw $e;$n=0;}
    } else $n=query($db,'UPDATE body_measurements SET data=?,revision=revision+1 WHERE owner=? AND day=? AND revision=?',encodeJson($comment!==""?array_merge((array)$v,["_comment"=>$comment]):$v),$u['login'],$day,$rev)->rowCount();
    if (!$n)throw new RuntimeException('revision');
    if(isset($b->draftRevision)){ $d=query($db,'SELECT revision FROM body_drafts WHERE owner=? AND day=? FOR UPDATE',$u['login'],$day)->fetchColumn(); if((int)$d!==$b->draftRevision)throw new RuntimeException('revision'); query($db,'DELETE FROM body_drafts WHERE owner=? AND day=?',$u['login'],$day); }
    if(!$remove){photoChange($db,$u['login'],$day,$b,$policy);if($v instanceof stdClass&&!query($db,'SELECT 1 FROM body_photos WHERE owner=? AND day=? LIMIT 1',$u['login'],$day)->fetchColumn())throw new DomainException('Добавь замеры или фото.');}
    if($before!==null)photoCheckQuota($db,$before,$policy['limitBytes']);
    }); } catch(DomainException $ex){fail($ex->getMessage());return;} catch(RuntimeException $ex){if($ex->getMessage()!=='revision')throw $ex;fail('Запись уже изменена или существует. Обнови раздел.',409);return;}
    respond(['ok'=>true]);
}
