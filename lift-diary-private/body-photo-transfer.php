<?php
declare(strict_types=1);
// Non-destructive, owner-only copy. Original and destination are never overwritten.
function photoTransfer(PDO $db,array $u,stdClass $b): array {
    $owner=$u['login'];$fields=get_object_vars($b);$keys=array_keys($fields);sort($keys);
    $action=$b->action??null;$day=$b->day??null;$pose=$b->pose??null;
    if(in_array($action,['move-local','resume-server'],true))return photoStorageTransition($db,$u,$b);
    $expected=$action==='upload'?['action','data','day','owner','pose']:['action','day','owner','pose'];
    if(!in_array($action,['download','upload'],true)||$keys!==$expected||($b->owner??null)!==$owner||!draftDay($day)||!in_array($pose,['front','side','back'],true))throw new DomainException('Некорректный запрос переноса фото.');
    return transaction($db,function()use($db,$owner,$action,$day,$pose,$b){
        $policy=photoPolicy($db,$owner,false,true);
        if($policy['mode']==='none')throw new DomainException('Фотодневник закрыт.');
        $old=query($db,'SELECT content FROM body_photos WHERE owner=? AND day=? AND pose=? FOR UPDATE',$owner,$day,$pose)->fetchColumn();
        if($action==='download'){
            if($old===false)throw new DomainException('Фото больше не найдено.');
            return ['owner'=>$owner,'day'=>$day,'pose'=>$pose,'data'=>base64_encode($old),'sha256'=>hash('sha256',$old)];
        }
        if($policy['mode']!=='full')throw new DomainException('Нет разрешения на серверное хранение.');
        // For this new transfer path only scoped, affirmative registration evidence is accepted.
        if(!query($db,"SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='external_registration_consents' AND TABLE_TYPE='BASE TABLE'")->fetchColumn())throw new DomainException('Разрешение на перенос не подтверждено.');
        $proof=json_decode((string)query($db,'SELECT documents FROM external_registration_consents WHERE owner=?',$owner)->fetchColumn(),true);
        if(($proof['consentMode']??null)!=='optional-photo'||($proof['photoConsent']??null)!==true||($proof['consent']??null)!==true)throw new DomainException('Разрешение на серверное хранение не подтверждено.');
        $raw=photoDecode($b->data);
        if($old!==false){
            if(!hash_equals(hash('sha256',$old),hash('sha256',$raw)))throw new DomainException('На сервере уже есть другое фото за эту дату и ракурс. Ничего не заменено.');
            return ['owner'=>$owner,'day'=>$day,'pose'=>$pose,'sha256'=>hash('sha256',$old),'existing'=>true];
        }
        // Never replace a measurement, draft, or any of their metadata.
        $before=photoUsage($db)['usedBytes'];
        query($db,'INSERT IGNORE INTO body_measurements(owner,day,data) VALUES(?,?,?)',$owner,$day,'{}');
        query($db,'INSERT INTO body_photos(owner,day,pose,content,bytes) VALUES(?,?,?,?,?)',$owner,$day,$pose,$raw,strlen($raw));
        query($db,'UPDATE body_measurements SET revision=revision+1 WHERE owner=? AND day=?',$owner,$day);
        photoCheckQuota($db,$before,$policy['limitBytes']);
        return ['owner'=>$owner,'day'=>$day,'pose'=>$pose,'sha256'=>hash('sha256',$raw),'existing'=>false];
    });
}
// Finalization is all-or-nothing. The authenticated client explicitly confirms a complete local copy.
function photoStorageTransition(PDO $db,array $u,stdClass $b): array {
    $owner=$u['login'];$action=$b->action??null;$keys=array_keys(get_object_vars($b));sort($keys);
    $expected=$action==='move-local'?['action','confirmed','manifest','owner']:['action','confirmed','owner'];
    if(!in_array($action,['move-local','resume-server'],true)||$keys!==$expected||($b->owner??null)!==$owner||($b->confirmed??null)!==true)throw new DomainException('Подтверди изменение места хранения.');
    $manifest=[];
    if($action==='move-local'){
        if(!is_array($b->manifest)||count($b->manifest)>10000)throw new DomainException('Некорректный список копий.');
        foreach($b->manifest as $row){
            if(!$row instanceof stdClass||!draftDay($row->day??null)||!in_array($row->pose??null,['front','side','back'],true)||!is_string($row->sha256??null)||!preg_match('/^[a-f0-9]{64}$/D',$row->sha256))throw new DomainException('Некорректная контрольная сумма.');
            $key=$row->day.':'.$row->pose;
            if(isset($manifest[$key]))throw new DomainException('Повтор фотографии.');
            $manifest[$key]=$row->sha256;
        }
        ksort($manifest);
    }
    return transaction($db,function()use($db,$owner,$action,$manifest){
        $policy=photoPolicy($db,$owner,false,true);
        if($policy['mode']==='none')throw new DomainException('Фотодневник закрыт.');
        if(!query($db,"SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='external_registration_consents' AND TABLE_TYPE='BASE TABLE'")->fetchColumn())throw new DomainException('Нет подтверждённого разрешения.');
        $proof=json_decode((string)query($db,'SELECT documents FROM external_registration_consents WHERE owner=? FOR UPDATE',$owner)->fetchColumn(),true);
        if(($proof['consentMode']??null)!=='optional-photo'||($proof['photoConsent']??null)!==true||($proof['consent']??null)!==true)throw new DomainException('Перенос доступен после подтверждения условий серверного хранения.');
        if($action==='resume-server'){
            if(($proof['photoStorageMode']??'server')!=='local')throw new DomainException('Серверный режим уже выбран.');
            $acl=query($db,'SELECT mode FROM body_photo_access WHERE owner=?',$owner)->fetchColumn();
            if($acl!=='full')throw new DomainException('Загрузка на сервер недоступна по настройкам администратора.');
            $proof['photoStorageMode']='server';
            query($db,'UPDATE external_registration_consents SET documents=? WHERE owner=?',encodeJson($proof),$owner);
            query($db,'UPDATE body_photo_access SET share_coach=0,epoch=epoch+1 WHERE owner=?',$owner);
            query($db,'INSERT INTO body_photo_audit(actor,owner,action,reason) VALUES(?,?,?,?)',$owner,$owner,'resume-server','owner confirmed');
            return ['ok'=>true,'storageMode'=>'server'];
        }
        if($policy['mode']!=='full')throw new DomainException('Полный перенос недоступен.');
        // Any saved draft photo or pending removal marker blocks deletion; drafts must be resolved separately.
        if(query($db,'SELECT 1 FROM body_drafts WHERE owner=? AND photo_data IS NOT NULL LIMIT 1 FOR UPDATE',$owner)->fetchColumn())throw new DomainException('Есть серверные черновики с фотографиями. Сначала сохрани или удали их.');
        $current=[];$days=[];
        foreach(query($db,'SELECT day,pose,content FROM body_photos WHERE owner=? FOR UPDATE',$owner)->fetchAll() as $row){
            $current[$row['day'].':'.$row['pose']]=hash('sha256',$row['content']);$days[$row['day']]=true;
        }
        ksort($current);
        if($current!==$manifest)throw new DomainException('Серверные фотографии изменились или не все копии проверены. Ничего не удалено.');
        query($db,'DELETE FROM body_photos WHERE owner=?',$owner);
        foreach(array_keys($days) as $day)query($db,'UPDATE body_measurements SET revision=revision+1 WHERE owner=? AND day=?',$owner,$day);
        // Keep historical acceptance fields; store the current processing choice separately in the evidence object.
        $proof['photoStorageMode']='local';
        query($db,'UPDATE external_registration_consents SET documents=? WHERE owner=?',encodeJson($proof),$owner);
        query($db,'UPDATE body_photo_access SET share_coach=0,epoch=epoch+1 WHERE owner=?',$owner);
        query($db,'INSERT INTO body_photo_audit(actor,owner,action,reason) VALUES(?,?,?,?)',$owner,$owner,'move-local','verified client manifest');
        return ['ok'=>true,'storageMode'=>'local','removed'=>count($current)];
    });
}
function photoTransferEndpoint(PDO $db,array $u,stdClass $b): void {
    header('Cache-Control: private, no-store, max-age=0');
    try{respond(photoTransfer($db,$u,$b));}catch(DomainException $e){fail($e->getMessage());}
}
