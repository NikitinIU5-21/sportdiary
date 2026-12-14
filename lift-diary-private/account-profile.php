<?php
declare(strict_types=1);
require_once __DIR__.'/storage.php';

// Display name is never used as a login, owner ID or role.
function normalizeFirstName(mixed $value): ?string {
    if(!is_string($value)||strlen($value)>240||!mb_check_encoding($value,'UTF-8')) return null;
    $name=preg_replace('/ +/u',' ',trim($value));
    if(!is_string($name)||mb_strlen($name,'UTF-8')>40||
        !preg_match("/^\p{L}[\p{L}\p{M}]*(?:[ '’-]\p{L}[\p{L}\p{M}]*)*$/uD",$name)) return null;
    return $name;
}
// Optional display nickname; empty is valid, never a proof of identity.
function normalizeNickname(mixed $value): ?string {
    if(!is_string($value)||strlen($value)>240||!mb_check_encoding($value,'UTF-8'))return null;
    $name=preg_replace('/ +/u',' ',trim($value));
    if(!is_string($name)||mb_strlen($name,'UTF-8')>40)return null;
    if($name==='')return '';
    if(!preg_match("/^[\\p{L}\\p{N}][\\p{L}\\p{M}\\p{N} ._'’\\-]*$/uD",$name))return null;
    return $name;
}
function accountFirstName(PDO $db,string $owner): string {
    $raw=query($db,'SELECT data FROM body_profiles WHERE owner=?',$owner)->fetchColumn();
    $profile=is_string($raw)?json_decode($raw,true):null;
    return normalizeNickname($profile['firstName']??null)??'';
}
function saveAccountFirstName(PDO $db,string $owner,string $name): void {
    // Legacy storage key firstName now means an optional chosen nickname, not a legal name.
    if($name===''){query($db,"UPDATE body_profiles SET data=JSON_REMOVE(data,'$.firstName') WHERE owner=?",$owner);return;}
    // Merge one key, retaining body settings and future profile fields.
    query($db,'INSERT INTO body_profiles(owner,data) VALUES (?,?) ON DUPLICATE KEY UPDATE data=JSON_SET(data,?,CAST(? AS JSON))',
        $owner,encodeJson(['firstName'=>$name]),'$.firstName',encodeJson($name));
}
function updateAccountFirstName(PDO $db,array $user,stdClass $body): void {
    $name=normalizeNickname($body->firstName??null);
    if($name===null||array_keys(get_object_vars($body))!==['firstName']){fail('Никнейм — до 40 символов: буквы, цифры, пробелы, точка, дефис или подчёркивание.');return;}
    saveAccountFirstName($db,$user['login'],$name);
    respond(['firstName'=>$name]);
}
