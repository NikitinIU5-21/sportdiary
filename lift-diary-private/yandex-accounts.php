<?php
declare(strict_types=1);
require_once __DIR__.'/storage.php';
require_once __DIR__.'/onboarding.php';
require_once __DIR__.'/account-profile.php';

// Call only with identity from the verified server-to-server exchange.
// Never accept an external subject or owner from an unauthenticated form.
function yandexSubject(array $identity): string {
    $subject=$identity['subject']??null;
    if(($identity['provider']??null)!=='yandex'||!is_string($subject)||!preg_match('/^[0-9]{1,64}$/D',$subject))
        throw new InvalidArgumentException('Invalid external identity');
    return $subject;
}

function externalSubject(array $identity): string {
    $provider=$identity['provider']??null;
    if($provider==='yandex')return yandexSubject($identity);
    $subject=$identity['subject']??null;
    if($provider!=='vk'||!is_string($subject)||!preg_match('/^[1-9][0-9]{0,63}$/D',$subject))
        throw new InvalidArgumentException('Invalid external identity');
    return $subject;
}

function yandexAccountAllowed(array $account): bool {
    return (bool)($account['active']??false)&&!(bool)($account['admin']??true)&&!(bool)($account['temporary']??true);
}

function externalAccount(PDO $db,array $identity): ?array {
    $subject=externalSubject($identity);$provider=$identity['provider'];
    $account=query($db,'SELECT a.* FROM external_identities i JOIN accounts a ON a.login=i.owner WHERE i.provider=? AND i.subject=?',$provider,$subject)->fetch();
    if(!$account)return null;
    if(!yandexAccountAllowed($account))throw new DomainException('External login unavailable');
    return $account;
}

// Linking requires the currently authenticated owner's own password, not email.
// Generation binds the operation to the session that requested it.
function externalLinkAccount(PDO $db,array $identity,string $owner,int $generation,string $password): void {
    $subject=externalSubject($identity);$provider=$identity['provider'];
    if(strlen($password)>1024||$password==='')throw new DomainException('Confirmation required');
    try{
        transaction($db,function()use($db,$provider,$subject,$owner,$generation,$password){
            $account=query($db,'SELECT * FROM accounts WHERE login=? FOR UPDATE',$owner)->fetch();
            if(!$account||!yandexAccountAllowed($account)||(int)$account['generation']!==$generation
                ||!password_verify(passwordInput($password),$account['hash']))
                throw new DomainException('Confirmation failed');
            $existing=query($db,'SELECT subject FROM external_identities WHERE owner=? AND provider=?',$owner,$provider)->fetchColumn();
            if($existing!==false){
                if($existing===$subject)return;
                throw new DomainException('External identity already linked');
            }
            query($db,'INSERT INTO external_identities(provider,subject,owner) VALUES (?,?,?)',$provider,$subject,$owner);
        });
    }catch(PDOException $e){
        if((int)($e->errorInfo[1]??0)===1062)throw new DomainException('External identity already linked');
        throw $e;
    }
}

// For a new athlete, use the app's normal independent login/password.
// A verified OAuth identity alone must not silently create an account.
// Call after explicit registration confirmation and legal consent handling.
function externalCreateAthlete(PDO $db,array $identity,string $login,string $password,string $firstName,?array $consents=null): array {
    $subject=externalSubject($identity);$provider=$identity['provider'];
    $name=normalizeNickname($firstName);
    $display=displayLogin($login);
    $key=loginName($display);
    if($name===null||!validLogin($display)||$key==='admin'||!validPassword($password))
        throw new DomainException('Invalid athlete registration');
    $hash=makePasswordHash($password);
    try{
        return transaction($db,function()use($db,$provider,$subject,$name,$display,$key,$hash,$consents){
            if(query($db,'SELECT 1 FROM external_identities WHERE provider=? AND subject=?',$provider,$subject)->fetchColumn())
                throw new DomainException('External identity already linked');
            if(query($db,'SELECT 1 FROM accounts WHERE login_key=? LIMIT 1',$key)->fetchColumn()
                ||(preg_match('/^[a-z0-9._-]+$/D',$key)&&query($db,'SELECT 1 FROM accounts WHERE login_key IS NULL AND LOWER(login)=? LIMIT 1',$key)->fetchColumn()))
                throw new DomainException('Login unavailable');
            $owner='~'.bin2hex(random_bytes(20));
            query($db,'INSERT INTO accounts(login,hash,display_login,login_key,admin,active,temporary,generation,onboarding_data) VALUES (?,?,?,?,0,1,0,0,?)',
                $owner,$hash,$display,$key,encodeJson(onboardingDefaults(true)));
            query($db,"INSERT INTO body_photo_access(owner,mode,share_coach) VALUES(?,'full',0)",$owner);
            saveAccountFirstName($db,$owner,$name);
            query($db,'INSERT INTO external_identities(provider,subject,owner) VALUES (?,?,?)',$provider,$subject,$owner);
            if($consents!==null)query($db,'INSERT INTO external_registration_consents(owner,provider,documents) VALUES (?,?,?)',$owner,$provider,encodeJson($consents));
            return ['login'=>$owner,'display_login'=>$display,'admin'=>0,'active'=>1,'temporary'=>0,'generation'=>0];
        });
    }catch(PDOException $e){
        if((int)($e->errorInfo[1]??0)===1062)throw new DomainException('Identity or login unavailable');
        throw $e;
    }
}

function yandexAccount(PDO $db,array $identity): ?array {
    yandexSubject($identity);return externalAccount($db,$identity);
}
function yandexLinkAccount(PDO $db,array $identity,string $owner,int $generation,string $password): void {
    yandexSubject($identity);externalLinkAccount($db,$identity,$owner,$generation,$password);
}
function yandexCreateAthlete(PDO $db,array $identity,string $login,string $password,string $firstName): array {
    yandexSubject($identity);return externalCreateAthlete($db,$identity,$login,$password,$firstName);
}
