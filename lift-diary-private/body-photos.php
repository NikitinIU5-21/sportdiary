<?php
declare(strict_types=1);
// Product policy: photos remain until manual deletion. The legacy max_days setting is intentionally ignored.
// Called exactly once inside the transaction that creates an ordinary account.
// Do not use for login, linking an existing account or backfilling legacy accounts.
function photoInitializeNewAthlete(PDO $db,string $owner,?array $proof=null): void {
    if(!$db->inTransaction())throw new LogicException('New photo access must be atomic with account creation');
    // Access to the block is not permission to upload. A manually created account starts read-only.
    $upload=($proof['consentMode']??null)==='optional-photo'&&($proof['photoConsent']??null)===true&&($proof['consent']??null)===true;
    query($db,"INSERT INTO body_photo_access(owner,mode,share_coach) VALUES(?,?,0)",$owner,$upload?'full':'view');
}
function photoPolicy(PDO $db,string $owner,bool $coach=false,bool $lock=false): array {
    $s=query($db,'SELECT * FROM body_photo_settings WHERE id=1'.($lock?' FOR UPDATE':''))->fetch();
    $a=query($db,'SELECT * FROM body_photo_access WHERE owner=?'.($lock?' FOR UPDATE':''),$owner)->fetch();
    $mode=($s['enabled']??0)?($a['mode']??'none'):'none';$storageMode='server';
    // New public registration proofs explicitly carry the photo choice. An admin ACL cannot override a refusal.
    // Older accounts without a scoped proof retain their existing rights pending separate migration.
    if($mode!=='none'&&query($db,"SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='external_registration_consents' AND TABLE_TYPE='BASE TABLE'")->fetchColumn()){
        $raw=query($db,'SELECT documents FROM external_registration_consents WHERE owner=?',$owner)->fetchColumn();
        if($raw!==false){
            $proof=json_decode($raw,true);
            if(($proof['photoStorageMode']??null)==='local'){$storageMode='local';$mode=$coach?'none':'view';}
            if(!is_array($proof)||(array_key_exists('photoConsent',$proof)&&($proof['photoConsent']!==true||($proof['consentMode']??null)!=='optional-photo'||($proof['consent']??null)!==true))){
                $mode='view';
                if($coach)$mode='none';
            }
        }
    }
    if($coach) $mode=($a['share_coach']??0)&&$mode!=='none'?'view':'none';
    return ['mode'=>$mode,'epoch'=>(int)($a['epoch']??0),'limitBytes'=>(int)($s['total_max_bytes']??1073741824),'shareCoach'=>$storageMode==='server'&&(bool)($a['share_coach']??false),'storageMode'=>$storageMode];
}
// All writers acquire the singleton settings row before reading usage.
function photoUsage(PDO $db): array {
    $photos=(int)query($db,'SELECT COALESCE(SUM(bytes),0) FROM body_photos')->fetchColumn();
    $drafts=(int)query($db,'SELECT COALESCE(SUM(OCTET_LENGTH(photo_data)),0) FROM body_drafts')->fetchColumn();
    return ['photoBytes'=>$photos,'draftBytes'=>$drafts,'usedBytes'=>$photos+$drafts];
}
function photoCheckQuota(PDO $db,int $before,int $limit): void {
    $after=photoUsage($db)['usedBytes'];
    if($after>$limit&&$after>$before)throw new DomainException('Общее хранилище фотографий заполнено. Удали ненужные фото или обратись к администратору.');
}
function photoMetadata(PDO $db,string $owner,array $policy): array {
    if($policy['mode']==='none')return [];
    $rows=query($db,'SELECT day,pose FROM body_photos WHERE owner=? ORDER BY day DESC,pose',$owner)->fetchAll();
    $out=[];foreach($rows as $r)$out[$r['day']][]=$r['pose'];return $out;
}
function photoDecode(mixed $value): string {
    if(!is_string($value)||strlen($value)>4194304)throw new DomainException('Фото превышает технический предел обработки.');
    $raw=base64_decode($value,true);
    if(is_string($raw)&&strlen($raw)<=3145728&&str_starts_with($raw,"\xFF\xD8")){
        $info=@getimagesizefromstring($raw);
        if(!$info||$info[2]!==IMAGETYPE_JPEG||$info[0]<1||$info[1]<1||max($info[0],$info[1])>1200)throw new DomainException('Некорректное JPEG или размер больше 1200 пикселей.');
        if(!function_exists('imagecreatefromstring')||!function_exists('imagewebp'))throw new DomainException('Преобразование JPEG временно недоступно.');
        $img=@imagecreatefromstring($raw);
        if(!$img)throw new DomainException('Не удалось декодировать JPEG.');
        ob_start();
        try{$ok=imagewebp($img,null,85);$encoded=ob_get_contents();}finally{ob_end_clean();imagedestroy($img);}
        if(!$ok||!is_string($encoded)||strlen($encoded)>3145728)throw new DomainException('Не удалось преобразовать JPEG.');
        $raw=$encoded;
    }
    if($raw===false||strlen($raw)>3145728||strlen($raw)<20||substr($raw,0,4)!=='RIFF'||substr($raw,8,4)!=='WEBP')throw new DomainException('Нужен WebP.');
    $size=unpack('V',substr($raw,4,4))[1];
    $chunk=substr($raw,12,4);$len=unpack('V',substr($raw,16,4))[1];
    // Accept only a single simple image chunk; no EXIF, XMP, ICC, animation, or appended content.
    if($size!==strlen($raw)-8||!in_array($chunk,['VP8 ','VP8L'],true)||20+$len+($len%2)!==strlen($raw))throw new DomainException('Фото содержит лишние данные.');
    $info=@getimagesizefromstring($raw);
    if(!$info||$info[2]!==IMAGETYPE_WEBP||$info[0]<1||$info[1]<1||max($info[0],$info[1])>1200)throw new DomainException('Размер фото до 1200 пикселей.');
    return $raw;
}
function photoChange(PDO $db,string $owner,string $day,stdClass $b,array $policy): void {
    if(!property_exists($b,'photos'))return;
    if($policy['mode']!=='full'||($b->photoEpoch??null)!==$policy['epoch'])throw new DomainException('Права фотодневника изменились. Обнови страницу.');
    if(!$b->photos instanceof stdClass)throw new DomainException('Некорректные фото.');
    foreach(get_object_vars($b->photos) as $pose=>$value){
        if(!in_array($pose,['front','side','back'],true))throw new DomainException('Неизвестный ракурс.');
        if($value===null){query($db,'DELETE FROM body_photos WHERE owner=? AND day=? AND pose=?',$owner,$day,$pose);continue;}
        $raw=photoDecode($value);
        query($db,'INSERT INTO body_photos(owner,day,pose,content,bytes) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE content=VALUES(content),bytes=VALUES(bytes)',$owner,$day,$pose,$raw,strlen($raw));
    }

}
function photoRead(PDO $db,array $u,bool $coach=false): void {
    header('Cache-Control: private, no-store, max-age=0');
    $p=photoPolicy($db,$u['login'],$coach);
    if($p['mode']==='none'){fail('Фотодневник закрыт.',403);return;}
    $day=$_GET['day']??'';$pose=$_GET['pose']??'';
    if(!is_string($day)||!preg_match('/^\d{4}-\d{2}-\d{2}$/D',$day)||!in_array($pose,['front','side','back'],true)){fail('Некорректный запрос.');return;}
    $raw=query($db,'SELECT content FROM body_photos WHERE owner=? AND day=? AND pose=?',$u['login'],$day,$pose)->fetchColumn();
    if($raw===false){fail('Фото не найдено.',404);return;}
    header('Content-Type: image/webp');header('Cache-Control: private, no-store, max-age=0');header('X-Content-Type-Options: nosniff');echo $raw;
}
function photoConsent(PDO $db,array $u,stdClass $b): void {
    if(!is_bool($b->shareCoach??null)){fail('Некорректное разрешение.');return;}
    try{transaction($db,function()use($db,$u,$b){
        $p=photoPolicy($db,$u['login'],false,true);
        if($b->shareCoach&&$p['storageMode']==='local')throw new DomainException('При локальном хранении фотографии тренеру недоступны.');
        query($db,'INSERT INTO body_photo_access(owner,share_coach) VALUES(?,?) ON DUPLICATE KEY UPDATE share_coach=VALUES(share_coach)',$u['login'],(int)$b->shareCoach);
    });}catch(DomainException $e){fail($e->getMessage());return;}
    respond(['ok'=>true]);
}
function photoAdmin(PDO $db,array $actor,bool $post,stdClass $b): void {
    if(!$post){
        $s=query($db,'SELECT * FROM body_photo_settings WHERE id=1')->fetch();
        $users=query($db,"SELECT a.login,a.display_login,COALESCE(p.mode,'none') AS mode,COUNT(f.pose) AS photos,COALESCE(SUM(f.bytes),0) AS bytes FROM accounts a LEFT JOIN body_photo_access p ON p.owner=a.login LEFT JOIN body_photos f ON f.owner=a.login GROUP BY a.login,a.display_login,p.mode ORDER BY a.display_login")->fetchAll();
        respond(['settings'=>$s,'users'=>$users,'usage'=>photoUsage($db)]);return;
    }
    $action=$b->action??'';
    if($action==='settings'){
        if(!is_bool($b->enabled??null)||!is_int($b->totalMaxBytes??null)||$b->totalMaxBytes<1048576||$b->totalMaxBytes>1099511627776){fail('Некорректный общий лимит.');return;}
        transaction($db,function()use($db,$b){
            $old=query($db,'SELECT enabled FROM body_photo_settings WHERE id=1 FOR UPDATE')->fetchColumn();
            query($db,'UPDATE body_photo_settings SET enabled=?,total_max_bytes=? WHERE id=1',(int)$b->enabled,$b->totalMaxBytes);
            if((bool)$old!==$b->enabled){query($db,'UPDATE body_photo_access SET epoch=epoch+1');query($db,'UPDATE body_drafts SET photo_data=NULL,photo_epoch=NULL');}
        });respond(['ok'=>true]);return;
    }
    $owner=$b->owner??null;
    if(!is_string($owner)||!query($db,'SELECT login FROM accounts WHERE login=?',$owner)->fetchColumn()){fail('Пользователь не найден.',404);return;}
    if($action==='access'&&!in_array($b->mode??null,['none','view','full'],true)){fail('Некорректный режим.');return;}
    if($action==='purge'&&(!is_string($b->reason??null)||trim($b->reason)===''||mb_strlen($b->reason)>255||($b->confirm??null)!==$owner)){fail('Подтверди удаление и укажи причину.');return;}
    if(!in_array($action,['access','purge'],true)){fail('Неизвестное действие.');return;}
    transaction($db,function()use($db,$actor,$owner,$action,$b){
        photoPolicy($db,$owner,false,true);
        query($db,'INSERT IGNORE INTO body_photo_access(owner) VALUES(?)',$owner);
        query($db,'UPDATE body_drafts SET photo_data=NULL,photo_epoch=NULL WHERE owner=?',$owner);
        if($action==='access')query($db,'UPDATE body_photo_access SET mode=?,epoch=epoch+1 WHERE owner=?',$b->mode,$owner);
        else {query($db,'DELETE FROM body_photos WHERE owner=?',$owner);query($db,'UPDATE body_photo_access SET epoch=epoch+1 WHERE owner=?',$owner);}
        query($db,'INSERT INTO body_photo_audit(actor,owner,action,reason) VALUES(?,?,?,?)',$actor['login'],$owner,$action,$action==='purge'?$b->reason:$b->mode);
    });respond(['ok'=>true]);
}
