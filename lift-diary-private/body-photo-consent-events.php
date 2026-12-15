<?php
declare(strict_types=1);
require_once __DIR__.'/external-registration.php';
function photoConsentTable(PDO $db): bool {
    return (bool)query($db,"SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='body_photo_consent_events' AND TABLE_TYPE='BASE TABLE'")->fetchColumn();
}
// Only a server-approved document can establish a grant. Never trust a client hash.
function photoConsentAppend(PDO $db,string $owner,string $event,string $source,?array $document=null): void {
    if(!$db->inTransaction())throw new LogicException('Consent event requires transaction');
    query($db,'INSERT INTO body_photo_consent_events(owner,event,source,document_version,document_revision,document_hash) VALUES(?,?,?,?,?,?)',
        $owner,$event,$source,$document['version']??null,$document['revision']??null,$document['hashes']['consent']??null);
}
function photoConsentState(PDO $db,string $owner): array {
    $proof=null;
    if(query($db,"SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='external_registration_consents' AND TABLE_TYPE='BASE TABLE'")->fetchColumn()){
        $raw=query($db,'SELECT documents FROM external_registration_consents WHERE owner=?',$owner)->fetchColumn();
        if($raw!==false){$decoded=json_decode($raw,true);$proof=is_array($decoded)?$decoded:['photoConsent'=>false];}
    }
    $status=$proof===null||!array_key_exists('photoConsent',$proof)?'legacy':(($proof['photoConsent']??null)===true&&($proof['consentMode']??null)==='optional-photo'&&($proof['consent']??null)===true?'granted':'pending');
    $mode=($proof['photoStorageMode']??null)==='local'?'local':'server';
    if(photoConsentTable($db)){
        $row=query($db,"SELECT event FROM body_photo_consent_events WHERE owner=? AND event IN ('pending','grant','withdraw') ORDER BY id DESC LIMIT 1",$owner)->fetch();
        if($row)$status=['pending'=>'pending','grant'=>'granted','withdraw'=>'withdrawn'][$row['event']];
        $last=query($db,'SELECT event FROM body_photo_consent_events WHERE owner=? ORDER BY id DESC LIMIT 1',$owner)->fetchColumn();
        if($last!==false)$mode=in_array($last,['withdraw','move-local'],true)?'local':'server';
    }
    return ['status'=>$status,'storageMode'=>$mode];
}
function photoConsentDocuments(PDO $db,array $config,?string $webRoot=null): ?array {
    if(($config['photo_consent_management_enabled']??false)!==true||!photoConsentTable($db))return null;
    $docs=externalRegistrationDocuments($config,$webRoot);
    return ($docs['consentMode']??null)==='optional-photo'?$docs:null;
}
function photoConsentSettingsState(PDO $db,array $u,array $config=[],?string $webRoot=null): array {
    $owner=$u['login'];$state=photoConsentState($db,$owner);$table=photoConsentTable($db);
    $docs=photoConsentDocuments($db,$config,$webRoot);
    $events=$table?query($db,'SELECT event,source,document_version,created_at FROM body_photo_consent_events WHERE owner=? ORDER BY id DESC LIMIT 50',$owner)->fetchAll():[];
    return $state+['canGrant'=>$docs!==null&&!($u['admin']??false)&&!($u['temporary']??false)&&$state['status']!=='granted',
        'canWithdraw'=>$table&&!($u['admin']??false)&&!($u['temporary']??false)&&$state['status']!=='withdrawn',
        'documents'=>$docs?['version'=>$docs['version'],'revision'=>$docs['revision'],'path'=>$docs['paths']['consent']]:null,'history'=>$events];
}
function photoConsentSettingsChange(PDO $db,array $u,stdClass $b,array $config=[],?string $webRoot=null): void {
    $owner=$u['login'];$keys=array_keys(get_object_vars($b));sort($keys);
    $action=$b->action??null;$grant=$action==='grant-photo-consent';
    if(!in_array($action,['grant-photo-consent','withdraw-photo-consent'],true)||$keys!==($grant?['action','confirmed','revision','version']:['action','confirmed'])||($b->confirmed??null)!==true||!photoConsentTable($db))throw new DomainException('Не удалось подтвердить действие.');
    $docs=$grant?photoConsentDocuments($db,$config,$webRoot):null;
    if($grant&&(!$docs||($b->version??null)!==$docs['version']||($b->revision??null)!==$docs['revision']))throw new DomainException('Документ изменился или пока недоступен. Обнови настройки.');
    transaction($db,function()use($db,$u,$owner,$grant,$docs){
        // Keep the existing photo writer lock order; do not let an admin grant on behalf of an athlete.
        photoPolicy($db,$owner,false,true);
        $a=query($db,'SELECT active,admin,temporary,generation FROM accounts WHERE login=? FOR UPDATE',$owner)->fetch();
        if(!$a||!$a['active']||$a['admin']||$a['temporary']||(int)$a['generation']!==(int)($u['generation']??-1))throw new DomainException('Войди в личный аккаунт повторно.');
        $state=photoConsentState($db,$owner);
        if($grant){
            if($state['status']==='granted')return;
            photoConsentAppend($db,$owner,'grant','settings',$docs);
        }else{
            if($state['status']==='withdrawn')return;
            photoConsentAppend($db,$owner,'withdraw','settings');
            // Explicit withdrawal removes active server copies only, not measurements or draft measurements.
            query($db,'UPDATE body_measurements m SET revision=revision+1 WHERE owner=? AND EXISTS (SELECT 1 FROM body_photos p WHERE p.owner=m.owner AND p.day=m.day)',$owner);
            query($db,'DELETE FROM body_photos WHERE owner=?',$owner);
            query($db,'UPDATE body_drafts SET photo_data=NULL,photo_epoch=NULL,revision=revision+1 WHERE owner=? AND photo_data IS NOT NULL',$owner);
        }
        // Never change ACL mode or restore trainer permission.
        query($db,'UPDATE body_photo_access SET share_coach=0,epoch=epoch+1 WHERE owner=?',$owner);
    });
}
