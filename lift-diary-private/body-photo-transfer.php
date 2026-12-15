<?php
declare(strict_types=1);
// Non-destructive, owner-only copy. Original and destination are never overwritten.
function photoTransfer(PDO $db,array $u,stdClass $b): array {
    $owner=$u['login'];$fields=get_object_vars($b);$keys=array_keys($fields);sort($keys);
    $action=$b->action??null;$day=$b->day??null;$pose=$b->pose??null;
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
function photoTransferEndpoint(PDO $db,array $u,stdClass $b): void {
    header('Cache-Control: private, no-store, max-age=0');
    try{respond(photoTransfer($db,$u,$b));}catch(DomainException $e){fail($e->getMessage());}
}
