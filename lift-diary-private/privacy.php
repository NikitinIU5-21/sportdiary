<?php
declare(strict_types=1);
require_once __DIR__.'/account-deletion.php';
require_once __DIR__.'/privacy-export.php';

// All owners are derived from the authenticated account, never the request.
function privacyIdentityTable(PDO $db): bool {
    return (bool)query($db,"SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='external_identities' AND TABLE_TYPE='BASE TABLE'")->fetchColumn();
}

function privacyState(PDO $db,array $u): array {
    $owner=$u['login'];
    $coaches=query($db,'SELECT COUNT(*) AS total,COALESCE(SUM(body_consent),0) AS body_shared FROM coach_links WHERE athlete=?',$owner)->fetch();
    $share=(bool)query($db,'SELECT share_coach FROM body_photo_access WHERE owner=?',$owner)->fetchColumn();
    $providers=privacyIdentityTable($db)?query($db,"SELECT provider FROM external_identities WHERE owner=? AND provider IN ('vk','yandex') ORDER BY provider",$owner)->fetchAll(PDO::FETCH_COLUMN):[];
    return ['coachCount'=>(int)$coaches['total'],'bodyShareCount'=>(int)$coaches['body_shared'],'photoShare'=>$share,
        'providers'=>$providers,'canUnlink'=>!(bool)$u['admin']];
}

function privacyRevokeBodySharing(PDO $db,array $u): void {
    transaction($db,function()use($db,$u){
        // Use the existing photo policy lock order. No photo content is read or removed.
        photoPolicy($db,$u['login'],false,true);
        query($db,'UPDATE body_photo_access SET share_coach=0 WHERE owner=?',$u['login']);
        query($db,'UPDATE coach_links SET body_consent=0 WHERE athlete=?',$u['login']);
    });
}

// A confirmed password remains an independent sign-in path. Invalidate all
// existing sessions and pending linking attempts when removing a provider.
function privacyUnlink(PDO $db,array $u,string $provider,string $password): array {
    if(!in_array($provider,['vk','yandex'],true)||!privacyIdentityTable($db)||!textWithin($password,128)||$password==='')
        throw new DomainException('Не удалось подтвердить отключение.');
    return transaction($db,function()use($db,$u,$provider,$password){
        $fresh=query($db,'SELECT * FROM accounts WHERE login=? FOR UPDATE',$u['login'])->fetch();
        if(!$fresh||!(bool)$fresh['active']||(bool)$fresh['temporary']||(bool)$fresh['admin']
            ||(int)$fresh['generation']!==(int)$u['generation']||!password_verify(passwordInput($password),$fresh['hash']))
            throw new DomainException('Не удалось подтвердить текущий пароль или сессию.');
        if(query($db,'DELETE FROM external_identities WHERE owner=? AND provider=?',$fresh['login'],$provider)->rowCount()!==1)
            throw new DomainException('Этот способ входа уже отключён.');
        query($db,'UPDATE accounts SET generation=generation+1 WHERE login=?',$fresh['login']);
        query($db,'DELETE FROM sessions WHERE login=?',$fresh['login']);
        $fresh['generation']=(int)$fresh['generation']+1;
        return $fresh;
    });
}

function privacyEndpoint(PDO $db,array $u,bool $post,stdClass $body,array $config=[],string $sessionToken=''): void {
    header('Cache-Control: private, no-store, max-age=0');
    if(!$post){respond(privacyState($db,$u)+['canRequestDeletion'=>accountDeletionEnabled($db,$config,$u),'photoConsent'=>photoConsentSettingsState($db,$u,$config)]);return;}
    $b=get_object_vars($body);$keys=array_keys($b);sort($keys);
    if($keys===['action','password']&&$b['action']==='export'&&is_string($b['password'])){
        if(rateLimited($db,'privacy-export:'.$u['login'],$_SERVER['REMOTE_ADDR']??'unknown')){
            fail('Слишком много попыток. Попробуй позже.',429);return;
        }
        try{respond(['export'=>privacyExport($db,$u,$sessionToken,$b['password'])]);}
        catch(DomainException $e){fail($e->getMessage(),409);}
        return;
    }
    if($keys===['action','confirm','password']&&$b['action']==='request-deletion'&&$b['confirm']==='УДАЛИТЬ'&&is_string($b['password'])){
        if(!accountDeletionEnabled($db,$config,$u)){fail('Удаление аккаунта пока недоступно.',403);return;}
        if(rateLimited($db,'privacy-delete:'.$u['login'],$_SERVER['REMOTE_ADDR']??'unknown')){
            fail('Слишком много попыток. Попробуй позже.',429);return;
        }
        try{accountRequestDeletion($db,$u,$sessionToken,$b['password']);setSessionCookie('',-3600);respond(['deletionRequested'=>true],202);}
        catch(DomainException $e){fail($e->getMessage(),409);}
        return;
    }
    if(in_array($b['action']??null,['grant-photo-consent','withdraw-photo-consent'],true)){
        try{photoConsentSettingsChange($db,$u,$body,$config);respond(['photoConsent'=>photoConsentSettingsState($db,$u,$config)]);}
        catch(DomainException $e){fail($e->getMessage(),409);}
        return;
    }
    if($b===['action'=>'revoke-body-sharing']){
        privacyRevokeBodySharing($db,$u);respond(privacyState($db,$u));return;
    }
    if($keys===['action','password','provider']&&$b['action']==='unlink'
        &&is_string($b['provider'])&&is_string($b['password'])){
        if(rateLimited($db,'privacy:'.$u['login'],$_SERVER['REMOTE_ADDR']??'unknown')){
            fail('Слишком много попыток. Попробуй позже.',429);return;
        }
        try{$fresh=privacyUnlink($db,$u,$b['provider'],$b['password']);issueSession($db,$fresh);}
        catch(DomainException $e){fail($e->getMessage(),409);}
        return;
    }
    fail('Некорректное действие.');
}
