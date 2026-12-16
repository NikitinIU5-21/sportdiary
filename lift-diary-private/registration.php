<?php
declare(strict_types=1);
// First-stage pilot, disabled unless the operator explicitly enables it.
require_once __DIR__.'/storage.php';
require_once __DIR__.'/body-photos.php';
require_once __DIR__.'/onboarding.php';
require_once __DIR__.'/account-profile.php';
require_once __DIR__.'/external-registration.php';

function registrationEnabled(array $config,bool $pilot=false): bool {
    // The pilot is an independent, intentionally unlisted entry point, not an invite system.
    $flag=$pilot?'test_registration_enabled':'self_registration_enabled';
    return ($config[$flag] ?? false) === true;
}

function registrationBucket(string $ip): string {
    $packed = inet_pton($ip);
    if ($packed === false) $packed = 'unknown';
    elseif (strlen($packed) === 16) {
        if (substr($packed,0,12) === str_repeat("\0",10)."\xff\xff") $packed=substr($packed,12);
        else $packed=substr($packed,0,8); // IPv6 /64, not a client-provided forwarding header.
    }
    return 'reg:' . hash('sha256',$packed);
}

function registrationRateLimited(PDO $db,string $ip): bool {
    $now=nowMs();
    return transaction($db,function() use($db,$ip,$now) {
        $sql='INSERT INTO login_attempts (bucket,expires,attempts) VALUES (?,?,1)
            ON DUPLICATE KEY UPDATE attempts=IF(expires<=?,1,attempts+1),
                expires=IF(expires<=?,?,expires)';
        $key=registrationBucket($ip);
        $until=$now+900000;
        query($db,$sql,$key,$until,$now,$now,$until);
        if ((int)query($db,'SELECT attempts FROM login_attempts WHERE bucket=?',$key)->fetchColumn()>5) return true;
        // Bound total registrations during the pilot, even with distributed clients.
        $global='reg:global';$until=$now+3600000;
        query($db,$sql,$global,$until,$now,$now,$until);
        return (int)query($db,'SELECT attempts FROM login_attempts WHERE bucket=?',$global)->fetchColumn()>100;
    });
}

// The same approved documents gate both local and external public signup.
function publicRegistrationDocuments(array $config,?string $webRoot=null,bool $pilot=false): ?array {
    return registrationEnabled($config,$pilot)?externalRegistrationDocuments($config,$webRoot):null;
}
function registerPublicAthlete(PDO $db,stdClass $body,string $ip,array $config,?string $webRoot=null,bool $pilot=false): array {
    $docs=publicRegistrationDocuments($config,$webRoot,$pilot);
    if($docs===null)return ['status'=>403,'error'=>'Самостоятельная регистрация пока недоступна.'];
    $fields=get_object_vars($body);
    // Optional QR analytics fields are not part of mandatory document acceptance.
    $proofFields=$fields;unset($proofFields['qrToken'],$proofFields['qrAnalyticsConsent']);
    try{$proof=externalRegistrationProof($proofFields,$docs);}
    catch(DomainException $e){return ['status'=>400,'error'=>'Прочитай действующие документы и подтверди каждый пункт.'];}
    $base=(object)array_intersect_key($fields,array_flip(['login','password','confirm','firstName']));
    return registerAthlete($db,$base,$ip,$proof);
}

function registerAthlete(PDO $db,stdClass $body,string $ip,?array $proof=null): array {
    if(registrationRateLimited($db,$ip)) return ['status'=>429,'error'=>'Слишком много попыток регистрации. Попробуй позже.'];
    $display=displayLogin($body->login??null);
    $key=loginName($display);
    $password=$body->password??null;
    $name=normalizeNickname(property_exists($body,'firstName')?$body->firstName:'');
    if($name===null) return ['status'=>400,'error'=>'Никнейм — до 40 символов. Можно оставить пустым.'];
    if(array_diff(array_keys(get_object_vars($body)),['login','password','confirm','firstName'])
        || !validLogin($display) || $key==='admin' || !validPassword($password)
        || $password!==($body->confirm??null)) {
        return ['status'=>400,'error'=>'Проверь логин и пароль. Логин — 3–48 букв, цифр, точек, дефисов или подчёркиваний; пароль — 8–128 символов. Пароли должны совпадать.'];
    }
    $taken=['status'=>409,'error'=>'Этот логин недоступен. Выбери другой.'];
    $hash=makePasswordHash($password);
    try {
        return transaction($db,function() use($db,$display,$key,$hash,$taken,$name,$proof) {
            // Preserve legacy ASCII accounts, including disabled accounts.
            if(query($db,'SELECT 1 FROM accounts WHERE login_key=? LIMIT 1',$key)->fetchColumn()) return $taken;
            if(preg_match('/^[a-z0-9._-]+$/D',$key)
                &&query($db,'SELECT 1 FROM accounts WHERE login_key IS NULL AND LOWER(login)=? LIMIT 1',$key)->fetchColumn()) return $taken;
            $id='~'.bin2hex(random_bytes(20));
            query($db,'INSERT INTO accounts (login,hash,display_login,login_key,admin,active,temporary,generation,onboarding_data)
                VALUES (?,?,?,?,0,1,0,0,?)',$id,$hash,$display,$key,encodeJson(onboardingDefaults(true)));
            photoInitializeNewAthlete($db,$id,$proof);
            saveAccountFirstName($db,$id,$name);
            if($proof!==null)query($db,'INSERT INTO external_registration_consents(owner,provider,documents) VALUES (?,?,?)',$id,'local',encodeJson($proof));
            return ['status'=>201,'user'=>['login'=>$id,'display_login'=>$display,'admin'=>0,'active'=>1,'temporary'=>0,'generation'=>0]];
        });
    } catch(PDOException $e) {
        if((int)($e->errorInfo[1]??0)===1062) return $taken;
        throw $e;
    }
}
