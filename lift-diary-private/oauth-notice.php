<?php
declare(strict_types=1);
// No external request before the operator approves the actual notice file.
// Acknowledgement is not a substitute for any legally required consent.
function externalOAuthNotice(array $config,?string $webRoot=null): ?array {
    if(($config['external_oauth_notice_enabled']??false)!==true)return null;
    $version=$config['external_oauth_notice_version']??null;
    $hash=$config['external_oauth_notice_hash']??null;
    if(!is_string($version)||!preg_match('/^[a-zA-Z0-9._-]{1,48}$/D',$version)
        ||!is_string($hash)||!preg_match('/^[a-f0-9]{64}$/D',$hash))return null;
    $file=($webRoot??dirname(__DIR__).'/www/mysportdairy.ru').'/legal/oauth.html';
    if(!is_file($file)||!is_readable($file)||filesize($file)===0)return null;
    $actual=hash_file('sha256',$file);
    if(!is_string($actual)||!hash_equals($hash,$actual))return null;
    return ['version'=>$version,'revision'=>hash('sha256',$version.':'.$actual),'path'=>'/legal/oauth.html'];
}
function externalOAuthModeAllowed(array $config,string $mode,?string $owner,bool $pilot=false): bool {
    if(!in_array($mode,['login','link'],true))return false;
    if($pilot)return ($config['test_registration_enabled']??false)===true&&$mode==='login'&&$owner===null;
    if(($config['external_login_public_enabled']??false)===true)
        return $mode==='login'?$owner===null:$owner!==null;
    // Closed pilot: only pre-authorized existing athletes can link.
    $allow=$config['external_login_pilot_owners']??null;
    return $mode==='link'&&$owner!==null&&is_array($allow)&&in_array($owner,$allow,true);
}
function externalOAuthStartProof(array $body,?array $notice): bool {
    $keys=array_keys($body);sort($keys);
    return $notice!==null&&$keys===['mode','noticeAccepted','noticeRevision']
        &&($body['noticeAccepted']??null)===true
        &&($body['noticeRevision']??null)===$notice['revision'];
}
function externalOAuthAttemptAllowed(array $config,array $attempt,?array $notice): bool {
    return $notice!==null&&($attempt['noticeRevision']??null)===$notice['revision']
        &&is_string($attempt['mode']??null)
        &&externalOAuthModeAllowed($config,$attempt['mode'],is_string($attempt['owner']??null)?$attempt['owner']:null,($attempt['pilot']??false)===true);
}
